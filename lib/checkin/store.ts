import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventCheckin, events, teamCheckins, teams } from "@/db/schema";
import { isLinkSlug } from "@/lib/codes/link-slug";
import { DEFAULT_STEPS, type CheckinData, type CheckinPatch } from "./checkin";

export async function loadSettings(db: Db, eventId: string) {
  const [row] = await db.select().from(eventCheckin).where(eq(eventCheckin.eventId, eventId)).limit(1);
  return { steps: row?.steps ?? DEFAULT_STEPS, slug: row?.slug ?? null, shared: row?.shared ?? false };
}

export async function loadCheckin(db: Db, eventId: string): Promise<CheckinData | null> {
  const [event, settings, rows] = await Promise.all([
    db.select({ name: events.name }).from(events).where(eq(events.id, eventId)).limit(1),
    loadSettings(db, eventId),
    db
      .select({ id: teams.id, name: teams.name, number: teams.number, organization: teams.organization, arrivedAt: teamCheckins.arrivedAt, people: teamCheckins.people, done: teamCheckins.done, note: teamCheckins.note, by: teamCheckins.byLabel })
      .from(teams)
      .leftJoin(teamCheckins, eq(teamCheckins.teamId, teams.id))
      .where(eq(teams.eventId, eventId))
      .orderBy(asc(teams.name)),
  ]);
  if (!event[0]) return null;
  return { event: event[0].name, steps: settings.steps, teams: rows.map((r) => ({ ...r, arrivedAt: r.arrivedAt?.getTime() ?? null, done: r.done ?? {}, note: r.note ?? "", by: r.by ?? "" })) };
}

/** Evento de um link aberto, ou null se ele não vale mais. */
export async function eventOfSlug(db: Db, slug: string): Promise<string | null> {
  if (!isLinkSlug(slug)) return null;
  const [row] = await db.select({ id: eventCheckin.eventId }).from(eventCheckin).where(and(eq(eventCheckin.slug, slug), eq(eventCheckin.shared, true))).limit(1);
  return row?.id ?? null;
}

/**
 * Aplica só o que mudou. Dois voluntários mexendo na mesma equipe não se
 * atropelam: cada item marcado é somado ao que já está no banco.
 * Devolve false se a equipe não é deste evento.
 */
export async function applyCheckin(db: Db, eventId: string, teamId: string, patch: CheckinPatch, by: string, madeAt?: number): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) return false;
  const { steps } = await loadSettings(db, eventId);
  const step = patch.step && steps.some((s) => s.id === patch.step!.id) ? { [patch.step.id]: !!patch.step.on } : {};
  const setPeople = patch.people !== undefined;
  const n = Math.round(Number(patch.people));
  const people = patch.people === null || !Number.isFinite(n) || n < 0 || n > 200 ? null : n;
  const setNote = patch.note !== undefined;
  const note = String(patch.note ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  // Conferir um item de quem ainda não chegou marca a chegada junto.
  const arrive = patch.arrived === true || (patch.arrived === undefined && !!patch.step?.on);
  const leave = patch.arrived === false;
  // Marcada sem internet: vale a hora em que a equipe chegou, não a da sincronização.
  const now = Date.now();
  const at = new Date(madeAt && madeAt > now - 24 * 3_600_000 && madeAt < now ? madeAt : now).toISOString();
  const r = (await db.execute(sql`
    INSERT INTO team_checkins AS c (team_id, event_id, arrived_at, people, done, note, by_label)
    SELECT t.id, t.event_id, CASE WHEN ${arrive} THEN ${at}::timestamptz END, ${people}::int, ${JSON.stringify(step)}::jsonb, ${note}, ${by}
    FROM teams t WHERE t.id = ${teamId}::uuid AND t.event_id = ${eventId}::uuid
    ON CONFLICT (team_id) DO UPDATE SET
      arrived_at = CASE WHEN ${leave} THEN NULL WHEN ${arrive} THEN COALESCE(c.arrived_at, ${at}::timestamptz) ELSE c.arrived_at END,
      people = CASE WHEN ${setPeople} THEN EXCLUDED.people ELSE c.people END,
      done = c.done || EXCLUDED.done,
      note = CASE WHEN ${setNote} THEN EXCLUDED.note ELSE c.note END,
      by_label = EXCLUDED.by_label, updated_at = now()
    RETURNING team_id`)) as unknown as { rows: unknown[] };
  return r.rows.length > 0;
}
