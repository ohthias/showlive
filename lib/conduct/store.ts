import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { conductReports, eventConduct, teams } from "@/db/schema";
import { CONDUCT_ACTIONS, CONDUCT_KINDS, CONDUCT_TEMPLATE, type ConductAction, type ConductKind } from "./conduct";

export async function loadConduct(db: Db, eventId: string) {
  const [row] = await db.select().from(eventConduct).where(eq(eventConduct.eventId, eventId)).limit(1);
  return row ?? { eventId, enabled: false, body: CONDUCT_TEMPLATE, contact: "", version: 0 };
}

/** O que as equipes leem, ou null se o evento não usa código de conduta. */
export async function publicConduct(db: Db, eventId: string) {
  const c = await loadConduct(db, eventId);
  return c.enabled ? { body: c.body, contact: c.contact, version: c.version } : null;
}
export type PublicConduct = NonNullable<Awaited<ReturnType<typeof publicConduct>>>;

/** Só o texto muda a versão: ligar, desligar ou trocar o contato não invalida aceites. */
export async function saveConduct(db: Db, eventId: string, v: { enabled: boolean; body: string; contact: string }) {
  await db
    .insert(eventConduct)
    .values({ eventId, ...v })
    .onConflictDoUpdate({ target: eventConduct.eventId, set: { ...v, version: sql`${eventConduct.version} + (${eventConduct.body} <> excluded.body)::int` } });
}

export const listReports = (db: Db, eventId: string) =>
  db.select().from(conductReports).where(eq(conductReports.eventId, eventId)).orderBy(desc(conductReports.createdAt));

/** Devolve false se a equipe não é deste evento. */
export async function addReport(
  db: Db,
  eventId: string,
  r: { teamId: string | null; kind: string; action: string; note: string },
  by: string,
): Promise<boolean> {
  let about = "Público ou outra pessoa";
  if (r.teamId) {
    const [t] = await db
      .select({ name: teams.name })
      .from(teams)
      .where(and(eq(teams.id, r.teamId), eq(teams.eventId, eventId)))
      .limit(1);
    if (!t) return false;
    about = t.name;
  }
  await db.insert(conductReports).values({
    eventId,
    teamId: r.teamId,
    about,
    kind: Object.hasOwn(CONDUCT_KINDS, r.kind) ? (r.kind as ConductKind) : "other",
    action: Object.hasOwn(CONDUCT_ACTIONS, r.action) ? (r.action as ConductAction) : "guidance",
    note: r.note,
    byLabel: by,
  });
  return true;
}

export const deleteReport = (db: Db, eventId: string, id: string) =>
  db.delete(conductReports).where(and(eq(conductReports.id, id), eq(conductReports.eventId, eventId)));
