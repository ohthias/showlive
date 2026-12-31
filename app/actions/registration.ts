"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { MAX_TEAMS } from "@/lib/competition/team-list";
import { parseStartsAt } from "@/lib/events/input";
import { nudge } from "@/lib/live/live-hub";
import { sanitizeForm, type FormConfig } from "@/lib/registration/form";
import { readRegistration, readRulesUrl, type RegistrationSettings } from "@/lib/registration/registration";
import {
  approveRegistration,
  decideRegistration,
  eraseRegistrations,
  isUnique,
  publicRegistration,
  register,
  registrationByToken,
  saveRegistration,
  withdrawRegistration,
} from "@/lib/registration/store";

/* ------------------------------------------------ página pública */

/** Freio por IP, em memória e por instância. Escola inteira sai pelo mesmo IP: por isso é folgado. */
const WINDOW = 60 * 60_000;
const MAX_PER_IP = 30;
const g = globalThis as unknown as { __slRegistrations?: Map<string, { n: number; until: number }> };
const buckets = (g.__slRegistrations ??= new Map());
async function tooMany() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.until <= now) buckets.delete(k);
  const b = buckets.get(ip);
  if (!b || b.until <= now) buckets.set(ip, { n: 1, until: now + WINDOW });
  else b.n++;
  return (buckets.get(ip)?.n ?? 0) > MAX_PER_IP;
}

export async function submitRegistration(slug: string, raw: Record<string, unknown>) {
  return run(async () => {
    const db = await getDb();
    const page = await publicRegistration(db, String(slug));
    if (!page) throw new UserError("Esta página de inscrição não existe mais.");
    // Campo escondido que só robôs preenchem.
    if (raw?.site) throw new UserError("Não foi possível enviar. Recarregue a página e tente de novo.");
    const { data, problems } = readRegistration(raw ?? {}, page.form, page.conduct?.version ?? null);
    const first = Object.values(problems)[0];
    if (first) throw new UserError(first);
    if (await tooMany()) throw new UserError("Muitas inscrições seguidas desta rede. Tente de novo em uma hora ou fale com a organização.");
    const r = await register(db, page.eventId, data);
    if (!r.ok)
      throw new UserError(
        {
          closed: "As inscrições acabaram de ser encerradas.",
          duplicate: "Já existe uma equipe com esse nome neste evento. Se é a sua, fale com a organização.",
          full: "Este evento não aceita mais inscrições.",
        }[r.reason],
      );
    if (r.status === "approved") nudge(page.eventId);
    revalidatePath(`/hub/${page.eventId}`, "layout");
    return { token: r.token };
  });
}

export async function withdrawByToken(slug: string, token: string) {
  return run(async () => {
    const db = await getDb();
    const reg = await registrationByToken(db, String(slug), String(token));
    if (!reg || !(await withdrawRegistration(db, reg.id))) throw new UserError("Esta inscrição não pode mais ser cancelada por aqui. Fale com a organização.");
    revalidatePath(`/inscricao/${slug}/${token}`);
    return null;
  });
}

/* ---------------------------------------------------------- Hub */

export async function saveRegistrationSettings(eventId: string, input: RegistrationSettings) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    let closesAt: Date | null, rulesUrl: string | null;
    try {
      closesAt = parseStartsAt(input.closesAt);
      rulesUrl = readRulesUrl(input.rulesUrl);
    } catch (err) {
      const m = (err as Error).message;
      throw new UserError(m.startsWith("Data") ? "Prazo de inscrição inválido." : m);
    }
    const max = input.maxTeams === null ? null : Math.round(Number(input.maxTeams));
    if (max !== null && (!Number.isFinite(max) || max < 1 || max > MAX_TEAMS)) throw new UserError(`Vagas: de 1 a ${MAX_TEAMS}, ou deixe em branco.`);
    if (input.open && closesAt && closesAt.getTime() <= Date.now()) throw new UserError("O prazo já passou. Mude a data ou deixe em branco para abrir.");
    await saveRegistration(await getDb(), eventId, {
      open: input.open === true,
      autoApprove: input.autoApprove === true,
      maxTeams: max,
      closesAt,
      rulesUrl,
      // Aqui as quebras de linha ficam: é o texto da página.
      info: String(input.info ?? "")
        .replace(/\r\n/g, "\n")
        .trim()
        .slice(0, 1500),
      contact: cleanText(input.contact, 120),
    });
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}

/** Só o formulário: quem já se inscreveu continua com as respostas que deu. */
export async function saveRegistrationForm(eventId: string, input: FormConfig) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    let form: FormConfig;
    try {
      form = sanitizeForm(input);
    } catch (err) {
      throw new UserError((err as Error).message);
    }
    await saveRegistration(await getDb(), eventId, { form });
    revalidatePath(`/hub/${eventId}/inscricoes`);
    return null;
  });
}

const uuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v));

export async function approveRegistrations(eventId: string, ids: string[]) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const by = (await getIdentity())?.name ?? "Organização";
    const db = await getDb();
    let approved = 0;
    let taken = 0;
    for (const id of (Array.isArray(ids) ? ids : []).filter(uuid).slice(0, MAX_TEAMS)) {
      try {
        if (await approveRegistration(db, eventId, id, by)) approved++;
      } catch (err) {
        if (!isUnique(err)) throw err;
        taken++;
      }
    }
    nudge(eventId);
    revalidatePath(`/hub/${eventId}`, "layout");
    if (!approved)
      throw new UserError(
        taken ? "Já existe uma equipe com esse nome no evento." : `Nada foi confirmado. O pedido mudou ou o evento chegou a ${MAX_TEAMS} equipes.`,
      );
    return { approved, taken };
  });
}

export async function declineRegistration(eventId: string, id: string, status: "rejected" | "waitlist") {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const by = (await getIdentity())?.name ?? "Organização";
    if (!uuid(id) || !(await decideRegistration(await getDb(), eventId, id, status === "waitlist" ? "waitlist" : "rejected", by)))
      throw new UserError("Este pedido já mudou de situação. Atualize a página.");
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}

/** Apaga nomes e contatos dos responsáveis. As equipes confirmadas continuam no evento. */
export async function eraseContacts(eventId: string) {
  return run(async () => {
    await requireEventRole(eventId, "owner");
    const db = await getDb();
    await eraseRegistrations(db, eventId);
    await saveRegistration(db, eventId, { open: false });
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}
