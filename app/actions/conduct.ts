"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { cleanConduct } from "@/lib/conduct/conduct";
import { addReport, deleteReport, saveConduct } from "@/lib/conduct/store";

const uuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export async function saveConductCode(eventId: string, input: { enabled: boolean; body: string; contact: string }) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const body = cleanConduct(input.body);
    if (input.enabled && body.length < 40) throw new UserError("Escreva o código de conduta antes de ligar.");
    await saveConduct(await getDb(), eventId, { enabled: input.enabled === true, body, contact: cleanText(input.contact, 120) });
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}

export async function reportConduct(eventId: string, input: { teamId: string | null; kind: string; action: string; note: string }) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const note = cleanConduct(input.note).slice(0, 1000);
    if (note.length < 5) throw new UserError("Descreva o que aconteceu.");
    if (input.teamId && !uuid(input.teamId)) throw new UserError("Equipe não encontrada.");
    const by = (await getIdentity())?.name ?? "Organização";
    if (!(await addReport(await getDb(), eventId, { teamId: input.teamId || null, kind: String(input.kind), action: String(input.action), note }, by)))
      throw new UserError("Equipe não encontrada.");
    revalidatePath(`/hub/${eventId}/conduta`);
    return null;
  });
}

export async function removeConductReport(eventId: string, id: string) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    if (!uuid(id)) throw new UserError("Registro não encontrado.");
    await deleteReport(await getDb(), eventId, id);
    revalidatePath(`/hub/${eventId}/conduta`);
    return null;
  });
}
