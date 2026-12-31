"use server";

import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { rubrics } from "@/db/schema";
import { requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError, type ActionResult } from "@/lib/auth/action";
import { snapshotEvent } from "@/lib/events/blueprint";
import { blueprintFromInput, CreateEventError, prefsOf } from "@/lib/events/create";
import type { CreateEventInput } from "@/lib/events/input";
import { isReadyId, loadReadyTemplate } from "@/lib/events/ready-templates";
import { insertEventTemplate, loadEventTemplate, removeEventTemplate, updateEventTemplate } from "@/lib/events/templates";
import { LIMITS, sanitizeRubric } from "@/lib/judging/rubric";
import { loadRubricTemplatesById, removeRubricTemplate, rubricToTemplate, TemplateError, writeRubricTemplate } from "@/lib/judging/rubric-templates";
import type { RubricInput } from "./judging";

/** Templates de rubrica e de evento. São da conta: só o dono lê, usa e muda. */

async function me() {
  const { userId } = await auth();
  if (!userId) throw new UserError("Entre com sua conta RoboStage.");
  return userId;
}

/** Recusas das regras viram mensagem na tela; o resto segue como falha inesperada. */
const act = <T>(fn: () => Promise<T>): Promise<ActionResult<T>> =>
  run(async () => {
    try {
      const out = await fn();
      revalidatePath("/hub", "layout");
      return out;
    } catch (err) {
      if (err instanceof TemplateError || err instanceof CreateEventError) throw new UserError(err.message);
      throw err;
    }
  });

/* ----------------------------------------------------------- rubricas */

export async function saveRubricTemplate(id: string | null, input: RubricInput) {
  return act(async () => {
    const userId = await me();
    const name = cleanText(input.name, 60);
    if (name.length < 2) throw new UserError("Dê um nome à rubrica.");
    const weight = Number(input.weight);
    if (!Number.isFinite(weight) || weight < 0 || weight > 10) throw new UserError("Peso entre 0 e 10.");
    let definition;
    try {
      definition = sanitizeRubric(input.definition);
    } catch (err) {
      throw new UserError((err as Error).message);
    }
    return { id: await writeRubricTemplate(await getDb(), userId, id, { name, description: cleanText(input.description, 240) || null, weight, definition }) };
  });
}

export async function duplicateRubricTemplate(id: string) {
  return act(async () => {
    const userId = await me();
    const db = await getDb();
    const [t] = await loadRubricTemplatesById(db, userId, [id]);
    if (!t) throw new UserError("Template não encontrado.");
    return { id: await writeRubricTemplate(db, userId, null, { name: `${t.name.slice(0, 52)} (cópia)`, description: t.description, weight: t.weight, definition: t.definition }) };
  });
}

export async function deleteRubricTemplate(id: string) {
  return act(async () => {
    await removeRubricTemplate(await getDb(), await me(), id);
    return null;
  });
}

/** Guarda na conta uma cópia da rubrica do evento. */
export async function saveRubricAsTemplate(eventId: string, rubricId: string) {
  return act(async () => {
    const { userId } = await requireEventRole(eventId, "admin");
    return { id: await rubricToTemplate(await getDb(), userId, eventId, rubricId) };
  });
}

/** Copia um template da conta para o evento. */
export async function addRubricTemplate(eventId: string, templateId: string) {
  return act(async () => {
    const { userId } = await requireEventRole(eventId, "admin");
    const db = await getDb();
    const [t] = await loadRubricTemplatesById(db, userId, [templateId]);
    if (!t) throw new UserError("Template não encontrado.");
    const existing = await db.select({ name: rubrics.name, position: rubrics.position }).from(rubrics).where(eq(rubrics.eventId, eventId));
    if (existing.some((r) => r.name.toLowerCase() === t.name.toLowerCase())) throw new UserError("Já existe uma rubrica com esse nome no evento.");
    if (existing.length >= LIMITS.rubricsPerEvent) throw new UserError(`Limite de ${LIMITS.rubricsPerEvent} rubricas por evento.`);
    await db.insert(rubrics).values({
      eventId,
      name: t.name,
      description: t.description,
      weight: t.weight,
      definition: sanitizeRubric(t.definition),
      position: Math.max(0, ...existing.map((r) => r.position)) + 1,
    });
    revalidatePath("/banca", "layout");
    return null;
  });
}

/* ------------------------------------------------------------ eventos */

const basics = (input: { name: string; description?: string | null }) => {
  const name = cleanText(input.name, 80);
  if (name.length < 3) throw new UserError("Dê um nome com pelo menos 3 letras.");
  return { name, description: cleanText(input.description, 240) || null };
};

/** Guarda a configuração do evento num template novo ou por cima de um que já existe. */
export async function saveEventAsTemplate(eventId: string, input: { name: string; description?: string | null; replaceId?: string | null }) {
  return act(async () => {
    const { event, userId } = await requireEventRole(eventId, "admin");
    const db = await getDb();
    const blueprint = await snapshotEvent(db, event);
    if (event.ownerId !== userId) blueprint.challengeTemplateId = null;
    if (input.replaceId) return { id: await updateEventTemplate(db, userId, input.replaceId, { blueprint }) };
    return { id: await insertEventTemplate(db, userId, { ...basics(input), blueprint }) };
  });
}

/** Template montado do zero, sem criar evento. Data, equipes e inscrições são de cada evento. */
export async function createEventTemplate(input: CreateEventInput) {
  return act(async () => {
    const userId = await me();
    const v = basics({ name: input.name });
    const db = await getDb();
    return { id: await insertEventTemplate(db, userId, { ...v, blueprint: await blueprintFromInput(db, userId, v.name, input, await prefsOf(db, userId)) }) };
  });
}

export async function renameEventTemplate(id: string, input: { name: string; description?: string | null }) {
  return act(async () => ({ id: await updateEventTemplate(await getDb(), await me(), id, basics(input)) }));
}

export async function duplicateEventTemplate(id: string) {
  return act(async () => {
    const userId = await me();
    const db = await getDb();
    const ready = isReadyId(id);
    const t = ready ? await loadReadyTemplate(db, id, await prefsOf(db, userId)) : await loadEventTemplate(db, userId, id);
    if (!t) throw new UserError("Template não encontrado.");
    return { id: await insertEventTemplate(db, userId, { name: ready ? t.name : `${t.name.slice(0, 72)} (cópia)`, description: t.description, blueprint: t.blueprint }) };
  });
}

export async function deleteEventTemplate(id: string) {
  return act(async () => {
    await removeEventTemplate(await getDb(), await me(), id);
    return null;
  });
}
