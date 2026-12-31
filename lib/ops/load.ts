import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db/client";
import { accessCodes, activity, conductReports, helpCalls, judgingRooms, offlineOps, type EventRow } from "@/db/schema";
import { loadCheckin } from "@/lib/checkin/store";
import { currentRound, roundProgress } from "@/lib/competition/ranking";
import { CONDUCT_ACTIONS, CONDUCT_KINDS } from "@/lib/conduct/conduct";
import { HELP_KINDS } from "@/lib/help/help";
import { buildSnapshot } from "@/lib/live/snapshot";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { currentResult } from "@/lib/offline/current";
import { suggestDays } from "@/lib/schedule/ops";
import { allVenues, clocked, DEFAULT_CONFIG, project, shownStatuses } from "@/lib/schedule/schedule";
import { loadSources, loadState } from "@/lib/schedule/store";
import { toInstant } from "@/lib/schedule/time";
import type { ScheduleState } from "@/lib/schedule/types";
import { loadCalls, loadPresence, loadVenueStatus } from "./store";
import type { OpsData, OpsEntry } from "./types";

/** Sem cronograma montado, partidas e sessões com horário ainda formam uma agenda. */
async function stateOf(db: Db, event: EventRow): Promise<{ state: ScheduleState; hasSchedule: boolean }> {
  const loaded = await loadState(db, event);
  if (loaded) return { state: loaded.state, hasSchedule: true };
  const src = await loadSources(db, event, []);
  const days = suggestDays([...src.matches.map((m) => ({ at: m.at, min: DEFAULT_CONFIG.matchMin })), ...src.sessions], DEFAULT_CONFIG.timezone).map((x) => ({
    id: x.date,
    label: "",
    start: x.open,
    ...x,
  }));
  return { state: { config: { ...DEFAULT_CONFIG, days }, items: [], ...src }, hasSchedule: false };
}

function entriesOf(state: ScheduleState, snap: LiveSnapshot, matchDone: Map<string, number>, now: number, movable: boolean): OpsEntry[] {
  const { config } = state;
  const list = project(state).filter((e) => e.type !== "block");
  const scoreAt = new Map(snap.scores.map((s) => [`${s.teamId}:${s.roundId}`, s.created ?? s.at]));
  const matchById = new Map(snap.matches.map((m) => [m.id, m]));
  const results = new Map<string, number | null>();
  for (const e of list) {
    if (e.source === "match") {
      const m = matchById.get(e.id.slice(6));
      if (m && m.status !== "scheduled") results.set(e.id, matchDone.get(`Q${m.number}`) ?? m.updated);
    } else if (e.source === "item" && e.roundId && e.teamIds.length) {
      // Atividade ligada a uma rodada: quem diz que acabou são as notas, não o relógio.
      const at = e.teamIds.map((t) => scoreAt.get(`${t}:${e.roundId}`));
      results.set(e.id, at.every((x) => x !== undefined) ? Math.max(...(at as number[])) : null);
    }
  }
  const at = clocked(list, config).map((c) =>
    results.has(c.id) ? { ...c, tracked: true, status: results.get(c.id) && c.status !== "cancelled" ? ("done" as const) : c.status } : c,
  );
  const shown = shownStatuses(at, now, config.flow);
  const time = new Map(at.map((c) => [c.id, c]));
  // Adiada pela organização e ainda não chegou a hora: para a operação, ela está em dia com o novo horário.
  for (const c of at) if (shown.get(c.id) === "late" && c.from !== null && c.from > now) shown.set(c.id, "scheduled");
  return list.map((e) => ({
    id: e.id,
    title: e.title,
    kind: e.kind,
    isBreak: e.type === "break",
    venueIds: e.venues,
    teamIds: e.teamIds,
    from: time.get(e.id)!.from,
    to: time.get(e.id)!.to,
    status: shown.get(e.id)!,
    doneAt: results.get(e.id) ?? null,
    movable,
  }));
}

/** Sem horário nenhum, a fila é quem ainda falta na rodada atual. */
function roundEntries(snap: LiveSnapshot): OpsEntry[] {
  const round = snap.alliance ? null : currentRound(snap.teams, snap.rounds, snap.scores);
  if (!round) return [];
  const has = new Set(snap.scores.filter((s) => s.roundId === round.id).map((s) => s.teamId));
  return snap.teams
    .filter((t) => !has.has(t.id))
    .map((t) => ({
      id: `round:${round.id}:${t.id}`,
      title: round.name,
      kind: "match",
      isBreak: false,
      venueIds: [],
      teamIds: [t.id],
      from: null,
      to: null,
      status: "scheduled",
      doneAt: null,
      movable: false,
    }));
}

export async function loadOps(event: EventRow, isAdmin: boolean): Promise<OpsData> {
  const db = await getDb();
  const id = event.id;
  const now = Date.now();
  const [{ state, hasSchedule }, snap, checkin, calls, status, presence, help, codes, rooms, acts, conflicts, conduct] = await Promise.all([
    stateOf(db, event),
    buildSnapshot(event, "staff"),
    loadCheckin(db, id),
    loadCalls(db, id),
    loadVenueStatus(db, id),
    loadPresence(db, id),
    db
      .select()
      .from(helpCalls)
      .where(and(eq(helpCalls.eventId, id), inArray(helpCalls.status, ["open", "taken", "done"])))
      .orderBy(asc(helpCalls.createdAt)),
    db
      .select({ id: accessCodes.id, label: accessCodes.label })
      .from(accessCodes)
      .where(and(eq(accessCodes.eventId, id), eq(accessCodes.active, true)))
      .orderBy(asc(accessCodes.createdAt)),
    db
      .select({ id: judgingRooms.id, name: judgingRooms.name })
      .from(judgingRooms)
      .where(and(eq(judgingRooms.eventId, id), eq(judgingRooms.active, true)))
      .orderBy(asc(judgingRooms.createdAt)),
    event.format === "alliance"
      ? db
          .select({ round: sql<string>`${activity.payload}->>'round'`, at: activity.createdAt })
          .from(activity)
          .where(and(eq(activity.eventId, id), inArray(activity.kind, ["match", "match_pending"])))
          .orderBy(asc(activity.id))
      : [],
    db
      .select()
      .from(offlineOps)
      .where(and(eq(offlineOps.eventId, id), eq(offlineOps.outcome, "conflict")))
      .orderBy(asc(offlineOps.createdAt))
      .limit(50),
    isAdmin ? db.select().from(conductReports).where(eq(conductReports.eventId, id)).orderBy(desc(conductReports.createdAt)).limit(200) : null,
  ]);

  const doneAt = new Map<string, number>();
  for (const a of acts) if (a.round) doneAt.set(a.round, a.at.getTime());
  let entries = entriesOf(state, snap, doneAt, now, hasSchedule);
  // Só entra a fila da rodada quando a agenda não diz quem joga.
  if (!entries.some((e) => e.kind === "match" && e.teamIds.length)) entries = [...entries, ...roundEntries(snap)];

  const st = new Map(status.map((s) => [s.venueId, s]));
  const seen = new Map(presence.map((p) => [p.whoId, p]));
  const expected = [
    ...codes.map((c) => ({ whoId: `code:${c.id}`, label: c.label, kind: "mesa" as const })),
    ...rooms.map((r) => ({ whoId: `room:${r.id}`, label: r.name, kind: "banca" as const })),
  ];
  const extra = presence.filter((p) => !expected.some((x) => x.whoId === p.whoId) && now - p.seenAt.getTime() < 12 * 3_600_000);
  const stations = [...expected, ...extra].map((x) => {
    const p = seen.get(x.whoId);
    return {
      whoId: x.whoId,
      label: p?.label ?? x.label,
      kind: x.kind,
      seenAt: p?.seenAt.getTime() ?? null,
      busy: p?.busy ?? false,
      detail: p?.detail ?? "",
      queued: p?.queued ?? 0,
    };
  });

  const pendingAt = snap.alliance
    ? snap.matches.filter((m) => m.status === "pending").map((m) => m.updated)
    : snap.scores.filter((s) => s.pending).map((s) => s.created ?? s.at);
  const progress = roundProgress(snap.teams, snap.rounds, snap.scores);
  const wallDay = state.config.days.find((x) => now >= toInstant(x.date, 0, state.config.timezone) && now < toInstant(x.date, 1440, state.config.timezone));
  return {
    event: { id, name: event.name, status: event.status, code: event.code },
    now,
    timezone: state.config.timezone,
    hasSchedule,
    minGap: state.config.minGap,
    entries,
    closesAt: hasSchedule && wallDay ? toInstant(wallDay.date, wallDay.close, state.config.timezone) : null,
    teams: snap.teams.map((t) => ({ id: t.id, name: t.name, number: t.number })),
    arrived: checkin?.teams.some((t) => t.arrivedAt !== null) ? checkin.teams.filter((t) => t.arrivedAt !== null).map((t) => t.id) : null,
    calls,
    venues: allVenues(state).map((v) => {
      const s = st.get(v.id);
      return {
        id: v.id,
        name: v.name,
        kind: v.kind,
        state: s?.status ?? null,
        note: s?.note ?? "",
        by: s?.byLabel ?? "",
        since: s?.updatedAt.getTime() ?? null,
      };
    }),
    stations,
    help: help
      .filter((c) => c.status !== "done")
      .map((c) => ({
        id: c.id,
        caller: c.callerLabel,
        callerId: c.callerId,
        kind: c.kind,
        kindLabel: HELP_KINDS[c.kind]?.label ?? "Chamado",
        note: c.note,
        taken: c.takenByLabel,
        at: c.createdAt.getTime(),
      })),
    helpClosed: help
      .filter((c) => c.status === "done")
      .map((c) => ({
        caller: c.callerLabel,
        kindLabel: HELP_KINDS[c.kind]?.label ?? "Chamado",
        minutes: c.takenAt ? Math.round((c.takenAt.getTime() - c.createdAt.getTime()) / 60_000) : null,
      })),
    pending: { count: pendingAt.length, oldest: pendingAt.length ? Math.min(...pendingAt) : null },
    conflicts: conflicts.map((c) => ({
      id: c.id,
      title: c.title,
      sent: c.sent,
      current: currentResult(snap, c.payload),
      reason: c.reason,
      by: c.byLabel,
      madeAt: c.madeAt.getTime(),
    })),
    conduct:
      conduct?.map((c) => ({ about: c.about, kind: CONDUCT_KINDS[c.kind] ?? "Outro", action: CONDUCT_ACTIONS[c.action] ?? "", at: c.createdAt.getTime() })) ??
      null,
    progress: snap.alliance
      ? { label: "Partidas com resultado", done: snap.matches.filter((m) => m.status !== "scheduled").length, total: snap.matches.length }
      : { label: "Notas lançadas", done: progress.reduce((n, p) => n + p.done, 0), total: progress.reduce((n, p) => n + p.total, 0) },
  };
}
