"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { recapNotes } from "@/db/schema";
import { getIdentity, requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { isArea, NOTE_KINDS, NOTE_MAX, NOTES_PER_EVENT, type NoteKind } from "@/lib/recap/recap";

/** Anotações do resumo pós-evento. Só admins, porque o resumo mostra a avaliação. */

export async function addRecapNote(eventId: string, area: string, kind: NoteKind, raw: string) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const text = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
    if (!isArea(area) || !Object.hasOwn(NOTE_KINDS, kind)) throw new UserError("Escolha o quesito e o tipo da anotação.");
    if (text.length < 3) throw new UserError("Escreva a anotação.");
    const db = await getDb();
    const [{ n }] = await db.select({ n: count() }).from(recapNotes).where(eq(recapNotes.eventId, eventId));
    if (n >= NOTES_PER_EVENT) throw new UserError(`Limite de ${NOTES_PER_EVENT} anotações por evento.`);
    const me = await getIdentity();
    await db.insert(recapNotes).values({ eventId, area, kind, text, byLabel: me?.name ?? "Organização" });
    revalidatePath(`/hub/${eventId}/resumo`);
    return null;
  });
}

export async function deleteRecapNote(eventId: string, id: string) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    await db.delete(recapNotes).where(and(eq(recapNotes.id, id), eq(recapNotes.eventId, eventId)));
    revalidatePath(`/hub/${eventId}/resumo`);
    return null;
  });
}
