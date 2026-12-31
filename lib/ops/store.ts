import { and, asc, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { stationPresence, teamCalls, teams, venueStatus } from "@/db/schema";
import type { CallStatus, TeamCall, VenueState } from "./types";

/** Chamadas, situação dos locais e presença. Recebe o banco para os testes rodarem no Postgres embutido. */

export async function loadCalls(db: Db, eventId: string): Promise<TeamCall[]> {
  const rows = await db
    .select()
    .from(teamCalls)
    .where(and(eq(teamCalls.eventId, eventId), gte(teamCalls.updatedAt, new Date(Date.now() - 24 * 3_600_000))));
  return rows.map((r) => ({ entryId: r.entryId, teamId: r.teamId, status: r.status, times: r.times, calledAt: r.calledAt.getTime(), by: r.byLabel }));
}

export interface CallInput {
  entryId: string;
  title: string;
  place: string;
}

/**
 * Chama (ou chama de novo) as equipes. Quem já foi marcada como presente não
 * volta para "chamada" quando outra pessoa toca no botão ao mesmo tempo.
 */
export async function callTeams(db: Db, eventId: string, e: CallInput, teamIds: string[], by: string): Promise<number> {
  const r = (await db.execute(sql`
    INSERT INTO team_calls AS c (event_id, entry_id, team_id, status, title, place, by_label)
    SELECT t.event_id, ${e.entryId}, t.id, 'called', ${e.title}, ${e.place}, ${by}
    FROM teams t WHERE t.event_id = ${eventId}::uuid AND t.id IN (SELECT jsonb_array_elements_text(${JSON.stringify(teamIds)}::jsonb)::uuid)
    ON CONFLICT (event_id, entry_id, team_id) DO UPDATE SET
      status = 'called', title = EXCLUDED.title, place = EXCLUDED.place, by_label = EXCLUDED.by_label,
      -- Dois toques seguidos contam como uma chamada só.
      times = c.times + (c.called_at < now() - interval '30 seconds')::int, called_at = now(), updated_at = now()
    WHERE c.status <> 'here'
    RETURNING team_id`)) as unknown as { rows: unknown[] };
  return r.rows.length;
}

/** null desfaz a marcação. Devolve false se a equipe não é deste evento. */
export async function markTeam(db: Db, eventId: string, e: CallInput, teamId: string, status: CallStatus | null, by: string): Promise<boolean> {
  const [t] = await db
    .select({ id: teams.id })
    .from(teams)
    .where(and(eq(teams.id, teamId), eq(teams.eventId, eventId)))
    .limit(1);
  if (!t) return false;
  if (!status) {
    await db.delete(teamCalls).where(and(eq(teamCalls.eventId, eventId), eq(teamCalls.entryId, e.entryId), eq(teamCalls.teamId, teamId)));
    return true;
  }
  await db
    .insert(teamCalls)
    .values({ eventId, entryId: e.entryId, teamId, status, title: e.title, place: e.place, byLabel: by })
    .onConflictDoUpdate({ target: [teamCalls.eventId, teamCalls.entryId, teamCalls.teamId], set: { status, byLabel: by, updatedAt: new Date() } });
  return true;
}

/** Chamadas que o público pode ver: só as recentes e ainda sem resposta. */
export async function publicCalls(db: Db, eventId: string) {
  const rows = await db
    .select({ teamId: teamCalls.teamId, team: teams.name, title: teamCalls.title, place: teamCalls.place, at: teamCalls.calledAt })
    .from(teamCalls)
    .innerJoin(teams, eq(teams.id, teamCalls.teamId))
    .where(and(eq(teamCalls.eventId, eventId), eq(teamCalls.status, "called"), gte(teamCalls.calledAt, new Date(Date.now() - 20 * 60_000))))
    .orderBy(asc(teamCalls.calledAt))
    .limit(30);
  return rows.map((r) => ({ ...r, at: r.at.getTime() }));
}

export const loadVenueStatus = (db: Db, eventId: string) => db.select().from(venueStatus).where(eq(venueStatus.eventId, eventId));

export async function saveVenueStatus(db: Db, eventId: string, venueId: string, status: VenueState | null, note: string, by: string) {
  if (!status) {
    await db.delete(venueStatus).where(and(eq(venueStatus.eventId, eventId), eq(venueStatus.venueId, venueId)));
    return;
  }
  const set = { status, note, byLabel: by, updatedAt: new Date() };
  await db
    .insert(venueStatus)
    .values({ eventId, venueId, ...set })
    .onConflictDoUpdate({ target: [venueStatus.eventId, venueStatus.venueId], set });
}

export const loadPresence = (db: Db, eventId: string) => db.select().from(stationPresence).where(eq(stationPresence.eventId, eventId));

export async function beat(
  db: Db,
  eventId: string,
  who: { id: string; label: string },
  kind: "mesa" | "banca",
  v: { busy: boolean; detail: string; queued: number },
) {
  const set = { label: who.label, kind, ...v, seenAt: new Date() };
  await db
    .insert(stationPresence)
    .values({ eventId, whoId: who.id, ...set })
    .onConflictDoUpdate({ target: [stationPresence.eventId, stationPresence.whoId], set });
}

/** Saiu da mesa: deixa de contar como árbitro disponível na hora. */
export const leave = (db: Db, eventId: string, whoId: string) =>
  db.delete(stationPresence).where(and(eq(stationPresence.eventId, eventId), eq(stationPresence.whoId, whoId)));
