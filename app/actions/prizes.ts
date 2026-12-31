"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { EventRow } from "@/db/schema";
import { getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { MAX_SLIDES } from "@/lib/awards/awards";
import { loadAwards } from "@/lib/awards/store";
import { awardFromSource } from "@/lib/awards/suggest";
import { loadPrizeRoom } from "@/lib/prizes/data";
import { candidates, checkWinners, objections, prizeSources, sanitizePrize, type Prize, type PrizeConfig, type PrizeWinner } from "@/lib/prizes/prizes";
import { addPrizes, decidePrize, loadPrizes, orderPrizes, removePrize, reopenPrize, savePrize } from "@/lib/prizes/store";
import { saveAwards } from "./awards";

const STALE = "Outra pessoa mudou este prêmio. A página foi atualizada: confira e tente de novo.";
const refresh = (event: EventRow) => revalidatePath(`/hub/${event.id}/premiacao`, "layout");

async function find(eventId: string, id: string) {
  const { event } = await requireEventRole(eventId, "admin");
  const room = await loadPrizeRoom(event);
  const prize = room.list.find((p) => p.id === id);
  if (!prize) throw new UserError("Este prêmio não existe mais. Atualize a página.");
  return { event, room, prize, teams: new Set(room.facts.teams.map((t) => t.id)) };
}
function clean(raw: unknown, teams: Set<string>) {
  try {
    return sanitizePrize(raw, teams);
  } catch (err) {
    throw new UserError((err as Error).message);
  }
}

export async function createPrizes(eventId: string, configs: PrizeConfig[]) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const ids = await addPrizes(
      await getDb(),
      eventId,
      configs.slice(0, 40).map((c) => clean(c, new Set())),
    );
    if (!ids) throw new UserError("O limite é de 40 prêmios por evento.");
    refresh(event);
    return ids;
  });
}

export async function updatePrize(eventId: string, id: string, version: number, config: PrizeConfig) {
  return run(async () => {
    const { event, prize, teams } = await find(eventId, id);
    const next = clean(config, teams);
    const rule = (c: PrizeConfig) =>
      JSON.stringify([
        c.source,
        c.places,
        c.excluded.map((x) => x.teamId).sort(),
        c.rules.arrived,
        c.rules.minPlayed,
        c.rules.evaluated,
        c.rules.noWarning,
        c.rules.exclusive,
      ]);
    const reopened = prize.decided && rule(next) !== rule(prize.config);
    if (!(await savePrize(await getDb(), eventId, { id, version }, next, reopened))) {
      refresh(event);
      throw new UserError(STALE);
    }
    refresh(event);
    return { reopened };
  });
}

/** Decide. A elegibilidade é conferida aqui de novo, com os dados de agora. */
export async function decide(eventId: string, id: string, version: number, winners: PrizeWinner[], reason: string) {
  return run(async () => {
    const { event, room, prize, teams } = await find(eventId, id);
    const list = checkWinners(winners, prize.config.places, teams);
    if (!list.some((w) => w.place === 1)) throw new UserError("Escolha quem fica em 1º.");
    const why = cleanText(reason, 300);
    const issues = objections(prize, list, candidates(prize, room.list, room.facts));
    if (issues.length && !why) throw new UserError(`Escreva a justificativa. ${issues.join(". ")}.`);
    const by = (await getIdentity())?.name ?? "Organização";
    if (!(await decidePrize(await getDb(), eventId, { id, version }, list, issues.length ? why : "", by))) {
      refresh(event);
      throw new UserError(STALE);
    }
    refresh(event);
    return null;
  });
}

export async function reopen(eventId: string, id: string, version: number) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    if (!(await reopenPrize(await getDb(), eventId, { id, version }))) throw new UserError(STALE);
    refresh(event);
    return null;
  });
}

export async function deletePrize(eventId: string, id: string) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    await removePrize(await getDb(), eventId, id);
    refresh(event);
    return null;
  });
}

export async function sortPrizes(eventId: string, ids: string[]) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    await orderPrizes(
      await getDb(),
      eventId,
      ids
        .map(String)
        .filter((x) => /^[0-9a-f-]{36}$/i.test(x))
        .slice(0, 40),
    );
    refresh(event);
    return null;
  });
}

/**
 * Leva os prêmios decididos para a cerimônia: atualiza o slide que já veio
 * deste prêmio e cria os que faltam antes do encerramento. Nada vai ao telão.
 */
export async function sendToCeremony(eventId: string) {
  const ready = await run(async () => {
    await requireEventRole(eventId, "admin");
    const [list, awards] = await Promise.all([loadPrizes(await getDb(), eventId), loadAwards(eventId)]);
    const decided = list.filter((p: Prize) => p.decided);
    if (!decided.length) throw new UserError("Decida pelo menos um prêmio antes.");
    if (awards.live) throw new UserError("A cerimônia está no telão agora. Tire do ar antes de atualizar os slides.");
    const slides = [...awards.deck.slides];
    let added = 0;
    let updated = 0;
    for (const src of prizeSources(decided)) {
      const fresh = awardFromSource(src, 3);
      const i = slides.findIndex((s) => s.kind === "award" && s.source === src.key);
      if (i >= 0) {
        slides[i] = { ...slides[i], title: src.title, winners: fresh.winners } as (typeof slides)[number];
        updated++;
        continue;
      }
      const end = slides.findIndex((s) => s.kind === "text" && (s.layout === "teams" || s.layout === "end"));
      slides.splice(end < 0 ? slides.length : end, 0, fresh);
      added++;
    }
    if (slides.length > MAX_SLIDES) throw new UserError(`A cerimônia passaria de ${MAX_SLIDES} slides.`);
    return { deck: { ...awards.deck, slides }, version: awards.version, added, updated };
  });
  if (!ready.ok) return ready;
  const saved = await saveAwards(eventId, ready.data.deck, ready.data.version);
  return saved.ok ? { ok: true as const, data: { added: ready.data.added, updated: ready.data.updated } } : saved;
}
