"use server";

import { and, count, eq, inArray, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { eventSpeechSettings, speeches } from "@/db/schema";
import { requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { speechSlug } from "@/lib/speeches/slug";
import { sanitizePrint, sanitizeSpeech, SPEECH_LIMITS, type SpeechInput, type SpeechPrint } from "@/lib/speeches/speech";

/** Discursos: só admins, porque os de prêmio guardam a vencedora. */

const refresh = (eventId: string) => revalidatePath(`/hub/${eventId}/discursos`, "layout");

export async function createSpeeches(eventId: string, inputs: Partial<SpeechInput>[]) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const list = (Array.isArray(inputs) ? inputs : []).slice(0, SPEECH_LIMITS.perEvent).map(sanitizeSpeech);
    if (!list.length) throw new UserError("Escolha pelo menos um modelo.");
    if (list.some((s) => !s.title)) throw new UserError("Dê um título ao discurso.");
    const db = await getDb();
    const [{ n, top }] = await db.select({ n: count(), top: max(speeches.position) }).from(speeches).where(eq(speeches.eventId, eventId));
    if (n + list.length > SPEECH_LIMITS.perEvent) throw new UserError(`Limite de ${SPEECH_LIMITS.perEvent} discursos por evento.`);
    const rows = await db
      .insert(speeches)
      .values(list.map((s, i) => ({ ...s, eventId, position: (top ?? 0) + i + 1, slug: speechSlug() })))
      .returning({ id: speeches.id });
    refresh(eventId);
    return { id: rows[0].id, created: rows.length };
  });
}

export async function saveSpeech(eventId: string, id: string, version: number, input: SpeechInput) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const values = sanitizeSpeech(input);
    if (!values.title) throw new UserError("Dê um título ao discurso.");
    const db = await getDb();
    const [row] = await db
      .update(speeches)
      .set({ ...values, version: sql`${speeches.version} + 1`, updatedAt: new Date() })
      .where(and(eq(speeches.id, id), eq(speeches.eventId, eventId), eq(speeches.version, version)))
      .returning({ version: speeches.version });
    if (!row) throw new UserError("Outra pessoa alterou ou excluiu este discurso. Copie o seu texto e atualize a página.");
    refresh(eventId);
    return { version: row.version, saved: values };
  });
}

export async function deleteSpeech(eventId: string, id: string) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    await db.delete(speeches).where(and(eq(speeches.id, id), eq(speeches.eventId, eventId)));
    refresh(eventId);
    return null;
  });
}

/** Grava a ordem inteira numa instrução; ids de fora do evento são ignorados. */
export async function orderSpeeches(eventId: string, ids: string[]) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    if (!Array.isArray(ids) || ids.length > SPEECH_LIMITS.perEvent || !ids.every((i) => /^[0-9a-f-]{36}$/i.test(i))) throw new UserError("Ordem inválida.");
    const db = await getDb();
    await db.execute(sql`
      UPDATE speeches s SET position = o.n
      FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) WITH ORDINALITY AS o(id, n)
      WHERE s.id = o.id::uuid AND s.event_id = ${eventId}::uuid`);
    refresh(eventId);
    return null;
  });
}

/** Libera ou recolhe a leitura por link. Recolher troca o endereço: o antigo não volta a valer. */
export async function shareSpeeches(eventId: string, ids: string[], shared: boolean) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    if (shared) await db.update(speeches).set({ shared: true }).where(and(eq(speeches.eventId, eventId), inArray(speeches.id, ids.slice(0, SPEECH_LIMITS.perEvent))));
    else for (const id of ids.slice(0, SPEECH_LIMITS.perEvent)) await db.update(speeches).set({ shared: false, slug: speechSlug() }).where(and(eq(speeches.id, id), eq(speeches.eventId, eventId)));
    refresh(eventId);
    return null;
  });
}

export async function saveSpeechSettings(eventId: string, patch: { print?: Partial<SpeechPrint>; shared?: boolean }) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const set: Partial<typeof eventSpeechSettings.$inferInsert> = { updatedAt: new Date() };
    if (patch.print) {
      set.print = sanitizePrint(patch.print);
      if (patch.print.art === "image" && !set.print.image) throw new UserError("Cole um link https:// da imagem.");
    }
    if (patch.shared !== undefined) {
      set.shared = !!patch.shared;
      if (!patch.shared) set.slug = speechSlug();
    }
    const db = await getDb();
    await db
      .insert(eventSpeechSettings)
      .values({ slug: speechSlug(), ...set, eventId })
      .onConflictDoUpdate({ target: eventSpeechSettings.eventId, set });
    refresh(eventId);
    return null;
  });
}
