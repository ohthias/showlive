import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventTemplates } from "@/db/schema";
import { formatLabel } from "@/lib/competition/event-format";
import { TemplateError } from "@/lib/judging/rubric-templates";
import type { EventBlueprint } from "./blueprint-types";

/** Eventos salvos na conta como ponto de partida. Toda consulta filtra pelo dono. */
export const MAX_EVENT_TEMPLATES = 30;
const isId = (v: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
type Row = typeof eventTemplates.$inferSelect;

export const loadEventTemplates = (db: Db, ownerId: string) =>
  db.select().from(eventTemplates).where(eq(eventTemplates.ownerId, ownerId)).orderBy(desc(eventTemplates.updatedAt));

export async function loadEventTemplate(db: Db, ownerId: string, id: string): Promise<Row | null> {
  if (!isId(id)) return null;
  const [row] = await db
    .select()
    .from(eventTemplates)
    .where(and(eq(eventTemplates.id, id), eq(eventTemplates.ownerId, ownerId)))
    .limit(1);
  return row ?? null;
}

export async function insertEventTemplate(db: Db, ownerId: string, v: { name: string; description: string | null; blueprint: EventBlueprint }) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(eventTemplates)
    .where(eq(eventTemplates.ownerId, ownerId));
  if (n >= MAX_EVENT_TEMPLATES) throw new TemplateError(`Limite de ${MAX_EVENT_TEMPLATES} templates de evento por conta.`);
  const [row] = await db
    .insert(eventTemplates)
    .values({ ...v, ownerId })
    .returning({ id: eventTemplates.id });
  return row.id;
}

/** Troca nome, descrição ou a configuração inteira. */
export async function updateEventTemplate(db: Db, ownerId: string, id: string, v: { name?: string; description?: string | null; blueprint?: EventBlueprint }) {
  const [row] = isId(id)
    ? await db
        .update(eventTemplates)
        .set({ ...v, updatedAt: new Date() })
        .where(and(eq(eventTemplates.id, id), eq(eventTemplates.ownerId, ownerId)))
        .returning({ id: eventTemplates.id })
    : [];
  if (!row) throw new TemplateError("Template não encontrado.");
  return row.id;
}

export async function removeEventTemplate(db: Db, ownerId: string, id: string) {
  if (isId(id)) await db.delete(eventTemplates).where(and(eq(eventTemplates.id, id), eq(eventTemplates.ownerId, ownerId)));
}

/** O que a tela precisa para mostrar um template: a configuração inteira fica no servidor. */
export function summarizeTemplate({ id, name, description, blueprint: b, updatedAt }: Pick<Row, "id" | "name" | "description" | "blueprint" | "updatedAt">) {
  const label = formatLabel({ format: b.format, season: b.season, challenge: b.challenge });
  return {
    id,
    name,
    description,
    updatedAt: updatedAt.toISOString(),
    format: b.format,
    formatLabel: label.kind,
    detail: label.name,
    location: b.location,
    maxTeams: b.registration?.maxTeams ?? null,
    colors: b.theme.colors,
    rounds: b.rounds.filter((r) => r.kind === "qualifying").length,
    extras: b.rounds.filter((r) => r.kind === "extra").length,
    playoffs: b.settings.enablePlayoffs ? (b.settings.playoffFormat as "final" | "semifinal") : null,
    mesas: b.mesas.length,
    rubrics: b.rubrics.map((r) => r.name),
    rooms: b.rooms.length,
    requireApproval: b.settings.requireApproval === true,
    /** Outras partes que vão junto. */
    parts: [b.registration && "formulário de inscrição", b.conduct && "código de conduta", b.page && "página do evento", b.map && "planta", b.prizes.length > 0 && "prêmios"].filter((p): p is string => !!p),
  };
}
export type EventTemplateSummary = ReturnType<typeof summarizeTemplate>;
