import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accessCodes, eventSchedule, events, judgingRooms, judgingSessions, matches, scheduleItems, scheduleLog, teams, type EventRow, type EventScheduleRow } from "@/db/schema";
import type { StateDiff } from "./ops";
import { DEFAULT_CONFIG } from "./schedule";
import type { LogEntry, ScheduleConfig, ScheduleItem, ScheduleState, Venue } from "./types";

/**
 * Leitura e gravação do cronograma. Recebe o banco por parâmetro para os
 * testes rodarem no Postgres embutido.
 *
 * O Neon por HTTP não tem transação interativa, então a gravação inteira
 * (configuração, atividades, partidas, sessões e histórico) é UMA instrução
 * SQL. Ela só acontece se `version` ainda for a que foi lida: os conflitos são
 * conferidos sobre um estado que não pode mudar no meio do caminho.
 */

export const withDefaults = (c: Partial<ScheduleConfig> | null | undefined): ScheduleConfig => ({ ...DEFAULT_CONFIG, ...c });

/** Locais que já existem no evento. O id aponta para o registro de origem. */
export function eventVenues(
  event: Pick<EventRow, "format" | "league">,
  rooms: { id: string; name: string }[],
  tables: { id: string; label: string }[],
  fields: string[],
  custom: Venue[],
): Venue[] {
  const out: Venue[] = [];
  const names = new Set(custom.map((v) => v.name.toLowerCase()));
  const push = (v: Venue) => {
    // Nomes repetidos (duas "Mesa 1") ganham um número para não confundir.
    let name = v.name;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${v.name} (${n})`;
    names.add(name.toLowerCase());
    out.push({ ...v, name });
  };
  if (event.format === "obr") for (const a of event.league?.arenas ?? []) push({ id: `arena:${a.id}`, name: a.name, kind: "arena" });
  for (const f of fields) if (!names.has(f.toLowerCase())) push({ id: `field:${f}`, name: f, kind: "arena" });
  for (const t of tables) push({ id: `table:${t.id}`, name: t.label, kind: "table" });
  for (const r of rooms) push({ id: `room:${r.id}`, name: r.name, kind: "room" });
  return out;
}

export async function loadRow(db: Db, eventId: string): Promise<EventScheduleRow | null> {
  const [row] = await db.select().from(eventSchedule).where(eq(eventSchedule.eventId, eventId)).limit(1);
  return row ?? null;
}

/** Partidas, sessões, equipes e locais do evento: as fontes que o cronograma lê. */
export async function loadSources(db: Db, event: EventRow, custom: Venue[]): Promise<Omit<ScheduleState, "config" | "items">> {
  const isAlliance = event.format === "alliance";
  const [matchRows, sessionRows, teamRows, roomRows, codeRows] = await Promise.all([
    isAlliance
      ? db
          .select({ id: matches.id, number: matches.number, field: matches.field, at: matches.scheduledAt, red: matches.red, blue: matches.blue, status: matches.status })
          .from(matches)
          .where(eq(matches.eventId, event.id))
          .orderBy(asc(matches.number))
      : Promise.resolve([]),
    db
      .select({ id: judgingSessions.id, teamId: judgingSessions.teamId, roomId: judgingSessions.roomId, at: judgingSessions.startsAt, min: judgingSessions.durationMin, status: judgingSessions.status, notes: judgingSessions.notes })
      .from(judgingSessions)
      .where(eq(judgingSessions.eventId, event.id))
      .orderBy(asc(judgingSessions.startsAt), asc(judgingSessions.id)),
    db.select({ id: teams.id, name: teams.name, number: teams.number }).from(teams).where(eq(teams.eventId, event.id)).orderBy(asc(teams.name)),
    db.select({ id: judgingRooms.id, name: judgingRooms.name }).from(judgingRooms).where(eq(judgingRooms.eventId, event.id)).orderBy(asc(judgingRooms.createdAt)),
    // Nas alianças quem recebe a partida é o campo; os códigos de mesa são só acessos.
    isAlliance
      ? Promise.resolve([])
      : db.select({ id: accessCodes.id, label: accessCodes.label }).from(accessCodes).where(eq(accessCodes.eventId, event.id)).orderBy(asc(accessCodes.createdAt)),
  ]);
  const fields = [...new Set(matchRows.flatMap((m) => m.field ?? []))].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  return {
    matches: matchRows.map((m) => ({ id: m.id, number: m.number, field: m.field, at: m.at?.getTime() ?? null, teamIds: [...m.red, ...m.blue].map((s) => s.teamId), status: m.status })),
    sessions: sessionRows.map((s) => ({ ...s, at: s.at?.getTime() ?? null })),
    eventVenues: eventVenues(event, roomRows, codeRows, fields, custom),
    teams: teamRows,
  };
}

export async function loadItems(db: Db, eventId: string): Promise<ScheduleItem[]> {
  const rows = await db.select().from(scheduleItems).where(eq(scheduleItems.eventId, eventId)).orderBy(asc(scheduleItems.startMin), asc(scheduleItems.createdAt), asc(scheduleItems.id));
  return rows.map((r) => ({
    id: r.id,
    trackId: r.trackId,
    dayId: r.dayId,
    type: r.type,
    kind: r.kind,
    parentId: r.parentId,
    seriesId: r.seriesId,
    title: r.title,
    description: r.description,
    notes: r.notes,
    start: r.startMin,
    end: r.endMin,
    venues: r.venues,
    category: r.category,
    teamIds: r.teamIds,
    people: r.people,
    scope: r.scope,
    roundId: r.roundId,
    status: r.status,
    statusNote: r.statusNote,
    delay: r.delayMin,
    public: r.public,
    version: r.version,
  }));
}

/**
 * Lê a versão ANTES do resto: se algo mudar durante a leitura, a versão lida
 * fica velha e a gravação é recusada, em vez de validar um estado misturado.
 */
export async function loadState(db: Db, event: EventRow): Promise<{ row: EventScheduleRow; state: ScheduleState } | null> {
  const row = await loadRow(db, event.id);
  if (!row) return null;
  const config = withDefaults(row.config);
  const [items, sources] = await Promise.all([loadItems(db, event.id), loadSources(db, event, config.venues)]);
  return { row, state: { config, items, ...sources } };
}

export async function loadLog(db: Db, eventId: string, limit = 200): Promise<LogEntry[]> {
  const rows = await db.select().from(scheduleLog).where(eq(scheduleLog.eventId, eventId)).orderBy(desc(scheduleLog.id)).limit(limit);
  return rows.map((r) => ({ id: r.id, itemId: r.itemId, action: r.action, title: r.title, changes: r.changes, reason: r.reason, by: r.byLabel, at: r.at.getTime() }));
}

export async function createSchedule(db: Db, eventId: string, slug: string, config: ScheduleConfig) {
  const rows = await db.insert(eventSchedule).values({ eventId, slug, config }).onConflictDoNothing({ target: eventSchedule.eventId }).returning({ id: eventSchedule.eventId });
  return rows.length > 0;
}

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

/**
 * Grava a diferença. Devolve a versão nova, ou null se alguém gravou antes
 * (quem chama relê o estado e aplica a operação de novo).
 */
export async function saveDiff(db: Db, eventId: string, version: number, diff: StateDiff, who: { by: string; label: string; reason: string | null }): Promise<number | null> {
  const items = diff.upserts.map((i) => ({
    id: i.id,
    track_id: i.trackId,
    day_id: i.dayId,
    type: i.type,
    kind: i.kind,
    parent_id: i.parentId,
    series_id: i.seriesId,
    title: i.title,
    description: i.description,
    notes: i.notes,
    start_min: i.start,
    end_min: i.end,
    venues: i.venues,
    category: i.category,
    team_ids: i.teamIds,
    people: i.people,
    scope: i.scope,
    round_id: i.roundId,
    status: i.status,
    status_note: i.statusNote,
    delay_min: i.delay,
    public: i.public,
  }));
  const log = diff.log.map((l) => ({ item_id: l.itemId, action: l.action, title: l.title, changes: l.changes }));
  const matchRows = diff.matches.map((m) => ({ id: m.id, at: iso(m.at), field: m.field }));
  const sessionRows = diff.sessions.map((s) => ({ id: s.id, at: iso(s.at), min: s.min, room_id: s.roomId, status: s.status }));

  const result = (await db.execute(sql`
    WITH guard AS (
      UPDATE event_schedule
      SET version = version + 1, updated_at = now(), config = COALESCE(${diff.config ? JSON.stringify(diff.config) : null}::jsonb, config)
      WHERE event_id = ${eventId}::uuid AND version = ${version}
      RETURNING event_id, version
    ), saved AS (
      INSERT INTO schedule_items (id, event_id, track_id, day_id, type, kind, parent_id, series_id, title, description, notes, start_min, end_min,
        venues, category, team_ids, people, scope, round_id, status, status_note, delay_min, public)
      SELECT r.id, g.event_id, r.track_id, r.day_id, r.type, r.kind, r.parent_id, r.series_id, r.title, r.description, r.notes, r.start_min, r.end_min,
        r.venues, r.category, r.team_ids, r.people, NULLIF(r.scope, 'null'::jsonb), r.round_id, r.status, r.status_note, r.delay_min, r.public
      FROM guard g, jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS r(
        id uuid, track_id text, day_id text, type text, kind text, parent_id uuid, series_id uuid, title text, description text, notes text,
        start_min int, end_min int, venues jsonb, category text, team_ids jsonb, people jsonb, scope jsonb, round_id uuid, status text,
        status_note text, delay_min int, public boolean)
      ON CONFLICT (id) DO UPDATE SET
        track_id = EXCLUDED.track_id, day_id = EXCLUDED.day_id, type = EXCLUDED.type, kind = EXCLUDED.kind, parent_id = EXCLUDED.parent_id,
        series_id = EXCLUDED.series_id, title = EXCLUDED.title, description = EXCLUDED.description, notes = EXCLUDED.notes,
        start_min = EXCLUDED.start_min, end_min = EXCLUDED.end_min, venues = EXCLUDED.venues, category = EXCLUDED.category,
        team_ids = EXCLUDED.team_ids, people = EXCLUDED.people, scope = EXCLUDED.scope, round_id = EXCLUDED.round_id, status = EXCLUDED.status,
        status_note = EXCLUDED.status_note, delay_min = EXCLUDED.delay_min, public = EXCLUDED.public,
        version = schedule_items.version + 1, updated_at = now()
      WHERE schedule_items.event_id = EXCLUDED.event_id
      RETURNING id
    ), removed AS (
      DELETE FROM schedule_items i USING guard g, jsonb_array_elements_text(${JSON.stringify(diff.deletes)}::jsonb) AS d(id)
      WHERE i.event_id = g.event_id AND i.id = d.id::uuid
      RETURNING i.id
    ), moved AS (
      UPDATE matches m SET scheduled_at = r.at, field = r.field, updated_at = now()
      FROM guard g, jsonb_to_recordset(${JSON.stringify(matchRows)}::jsonb) AS r(id uuid, at timestamptz, field text)
      WHERE m.event_id = g.event_id AND m.id = r.id
      RETURNING m.id
    ), rescheduled AS (
      UPDATE judging_sessions s SET starts_at = r.at, duration_min = r.min, room_id = r.room_id, status = r.status::judging_session_status, updated_at = now()
      FROM guard g, jsonb_to_recordset(${JSON.stringify(sessionRows)}::jsonb) AS r(id uuid, at timestamptz, min int, room_id uuid, status text)
      WHERE s.event_id = g.event_id AND s.id = r.id
      RETURNING s.id
    ), logged AS (
      INSERT INTO schedule_log (event_id, item_id, action, title, changes, reason, by, by_label)
      SELECT g.event_id, r.item_id, r.action, r.title, r.changes, ${who.reason}, ${who.by}, ${who.label}
      FROM guard g, jsonb_to_recordset(${JSON.stringify(log)}::jsonb) AS r(item_id text, action text, title text, changes jsonb)
      RETURNING id
    )
    SELECT version FROM guard
  `)) as unknown as { rows: { version: number }[] };
  return result.rows[0] ? Number(result.rows[0].version) : null;
}

/** Tudo o que faz a tela da organização precisar recarregar, numa string. */
export async function stateKey(db: Db, eventId: string): Promise<string> {
  const [row] = await db
    .select({
      revision: events.revision,
      version: eventSchedule.version,
      sessions: sql<string>`(select count(*)::text || '.' || coalesce(extract(epoch from max(${judgingSessions.updatedAt}))::text, '') from ${judgingSessions} where ${judgingSessions.eventId} = ${eventId}::uuid)`,
    })
    .from(events)
    .leftJoin(eventSchedule, eq(eventSchedule.eventId, events.id))
    .where(eq(events.id, eventId))
    .limit(1);
  return row ? `${row.revision}.${row.version ?? 0}.${row.sessions}` : "";
}

export async function updatePublication(db: Db, eventId: string, set: Partial<typeof eventSchedule.$inferInsert>) {
  await db
    .update(eventSchedule)
    .set({ ...set, version: sql`${eventSchedule.version} + 1` })
    .where(and(eq(eventSchedule.eventId, eventId)));
}
