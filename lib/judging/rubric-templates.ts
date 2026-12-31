import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rubrics, rubricTemplates } from "@/db/schema";
import type { RubricDefinition } from "./rubric-types";

/**
 * Rubricas salvas na conta. Toda consulta filtra pelo dono, e cada evento
 * guarda a própria cópia: mudar ou apagar o template não mexe em evento.
 */
export const MAX_RUBRIC_TEMPLATES = 50;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

/** Motivo que pode ir para a tela. */
export class TemplateError extends Error {}

export interface RubricTemplateInput {
  name: string;
  description: string | null;
  weight: number;
  definition: RubricDefinition;
}

export const loadRubricTemplates = (db: Db, ownerId: string) =>
  db.select().from(rubricTemplates).where(eq(rubricTemplates.ownerId, ownerId)).orderBy(desc(rubricTemplates.updatedAt));

/** Na ordem pedida; ids de outra conta ou malformados ficam de fora. */
export async function loadRubricTemplatesById(db: Db, ownerId: string, ids: unknown[]) {
  const valid = ids.filter(isId);
  if (!valid.length) return [];
  const rows = await db.select().from(rubricTemplates).where(and(eq(rubricTemplates.ownerId, ownerId), inArray(rubricTemplates.id, valid)));
  return valid.map((id) => rows.find((r) => r.id === id)).filter((r) => !!r);
}

export async function writeRubricTemplate(db: Db, ownerId: string, id: string | null, v: RubricTemplateInput): Promise<string> {
  if (id) {
    const [row] = isId(id)
      ? await db
          .update(rubricTemplates)
          .set({ ...v, updatedAt: new Date() })
          .where(and(eq(rubricTemplates.id, id), eq(rubricTemplates.ownerId, ownerId)))
          .returning({ id: rubricTemplates.id })
      : [];
    if (!row) throw new TemplateError("Template não encontrado.");
    return row.id;
  }
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(rubricTemplates)
    .where(eq(rubricTemplates.ownerId, ownerId));
  if (n >= MAX_RUBRIC_TEMPLATES) throw new TemplateError(`Limite de ${MAX_RUBRIC_TEMPLATES} templates de rubrica por conta.`);
  const [row] = await db
    .insert(rubricTemplates)
    .values({ ...v, ownerId })
    .returning({ id: rubricTemplates.id });
  return row.id;
}

export async function removeRubricTemplate(db: Db, ownerId: string, id: string) {
  if (isId(id)) await db.delete(rubricTemplates).where(and(eq(rubricTemplates.id, id), eq(rubricTemplates.ownerId, ownerId)));
}

/** Guarda na conta uma cópia da rubrica de um evento. */
export async function rubricToTemplate(db: Db, ownerId: string, eventId: string, rubricId: string) {
  const [r] = isId(rubricId)
    ? await db
        .select()
        .from(rubrics)
        .where(and(eq(rubrics.id, rubricId), eq(rubrics.eventId, eventId)))
        .limit(1)
    : [];
  if (!r) throw new TemplateError("Rubrica não encontrada.");
  return writeRubricTemplate(db, ownerId, null, { name: r.name, description: r.description, weight: r.weight, definition: r.definition });
}
