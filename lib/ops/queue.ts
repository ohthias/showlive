import type { CallStatus, OpsData, OpsEntry } from "./types";

/**
 * Fila inteligente (pura): quem precisa ser chamado agora, quem falta e quem
 * está em dois lugares. Ela sugere; quem chama e quem marca é a organização.
 */

const MIN = 60_000;
/** Chamou e ninguém respondeu: sugere repetir depois disto. */
export const RECALL_MIN = 5;
/** Passou disto sem resultado, o mais provável é que ninguém registrou: não adianta chamar a equipe. */
export const STALE_MIN = 90;
export const LEAD_OPTIONS = [10, 15, 20, 30] as const;

export type TeamState = "ready" | "called" | "here" | "absent" | "not_arrived" | "busy";
export interface QueueTeam {
  id: string;
  name: string;
  number: string | null;
  state: TeamState;
  call: { status: CallStatus; times: number; at: number; by: string } | null;
  /** Outro compromisso que atrapalha este. */
  clash: { title: string; from: number; to: number; now: boolean; overlap: boolean } | null;
}
export type Advice = "start" | "call" | "recall" | "search" | "waiting" | "later";
export interface QueueRow {
  id: string;
  title: string;
  venues: string[];
  venueDown: string | null;
  from: number | null;
  to: number | null;
  /** Minutos até começar; negativo = já devia ter começado. */
  inMin: number | null;
  running: boolean;
  teams: QueueTeam[];
  advice: Advice;
  /** Equipes que faz sentido chamar com um toque. */
  callIds: string[];
  /** Compromisso do mesmo local que pode ser adiantado no lugar deste. */
  swap: { id: string; title: string; from: number } | null;
}

const open = (e: OpsEntry) => e.status !== "done" && e.status !== "cancelled" && e.status !== "suspended";

export function clashOf(d: Pick<OpsData, "entries" | "now" | "minGap">, e: OpsEntry, teamId: string, at = { from: e.from, to: e.to }): QueueTeam["clash"] {
  if (at.from === null || at.to === null) return null;
  let hit: QueueTeam["clash"] = null;
  for (const o of d.entries) {
    if (o.id === e.id || !open(o) || o.isBreak || o.from === null || o.to === null || !o.teamIds.includes(teamId)) continue;
    const overlap = o.from < at.to && at.from < o.to;
    const tight = o.from < at.to + d.minGap * MIN && at.from < o.to + d.minGap * MIN;
    if (!overlap && !tight) continue;
    const next = { title: o.title, from: o.from, to: o.to, now: o.status === "running", overlap };
    if (!hit || (overlap && !hit.overlap)) hit = next;
  }
  return hit;
}

export const staleEntries = (d: OpsData) =>
  d.entries.filter((e) => open(e) && !e.isBreak && e.status !== "running" && e.to !== null && e.to < d.now - STALE_MIN * MIN && e.to > d.now - 14 * 60 * MIN);

export function buildQueue(d: OpsData, leadMin = 15, horizonMin = 240): QueueRow[] {
  const team = new Map(d.teams.map((t) => [t.id, t]));
  const venue = new Map(d.venues.map((v) => [v.id, v]));
  const arrived = d.arrived ? new Set(d.arrived) : null;
  const calls = new Map(d.calls.map((c) => [`${c.entryId}|${c.teamId}`, c]));
  const stale = new Set(staleEntries(d).map((e) => e.id));
  const list = d.entries
    .filter(
      (e) =>
        !stale.has(e.id) &&
        open(e) &&
        !e.isBreak &&
        e.teamIds.some((t) => team.has(t)) &&
        (e.from === null || (e.from < d.now + horizonMin * MIN && (e.to ?? e.from) > d.now - 14 * 60 * MIN)),
    )
    // Sem horário: mantém a ordem recebida, depois das que têm.
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.from ?? Infinity) - (b.e.from ?? Infinity) || a.i - b.i)
    .map((x) => x.e);

  const rows = list.map((e, i): QueueRow => {
    const inMin = e.from === null ? null : Math.round((e.from - d.now) / MIN);
    // Sem horário, a vez é das primeiras da lista.
    const near = inMin === null ? i < 3 : inMin <= leadMin;
    const teams = e.teamIds.flatMap((id): QueueTeam[] => {
      const t = team.get(id);
      if (!t) return [];
      const c = calls.get(`${e.id}|${id}`);
      const clash = clashOf(d, e, id);
      const state: TeamState =
        c?.status === "here"
          ? "here"
          : c?.status === "absent"
            ? "absent"
            : arrived && !arrived.has(id)
              ? "not_arrived"
              : clash?.now
                ? "busy"
                : c
                  ? "called"
                  : "ready";
      return [{ id, name: t.name, number: t.number, state, call: c ? { status: c.status, times: c.times, at: c.calledAt, by: c.by } : null, clash }];
    });
    const all = (f: (t: QueueTeam) => boolean) => teams.every(f);
    const silent = (t: QueueTeam) => t.state === "called" && d.now - t.call!.at >= RECALL_MIN * MIN;
    const missing = teams.some((t) => t.state === "absent" || t.state === "not_arrived");
    const callIds = near && e.status !== "running" ? teams.filter((t) => (t.call === null && t.state !== "here") || silent(t)).map((t) => t.id) : [];
    const advice: Advice = !near
      ? "later"
      : all((t) => t.state === "here")
        ? "start"
        : missing
          ? "search"
          : teams.some((t) => t.call === null && t.state !== "here")
            ? "call"
            : teams.some(silent)
              ? "recall"
              : "waiting";
    const down = e.venueIds.map((v) => venue.get(v)).find((v) => v?.state === "down");
    return {
      id: e.id,
      title: e.title,
      venues: e.venueIds.flatMap((v) => venue.get(v)?.name ?? []),
      venueDown: down ? down.name : null,
      from: e.from,
      to: e.to,
      inMin,
      running: e.status === "running",
      teams,
      advice,
      callIds,
      swap: null,
    };
  });

  // Quem falta perto da hora pode trocar de lugar com quem já está pronto.
  for (const r of rows) {
    if (r.inMin === null || r.inMin > 10 || r.running || !r.teams.some((t) => t.state === "absent" || t.state === "not_arrived" || t.state === "busy"))
      continue;
    const e = list.find((x) => x.id === r.id)!;
    if (!e.movable) continue;
    const other = list.find((o) => {
      if (o.id === e.id || !o.movable || o.status === "running" || o.from === null || o.to === null || o.from <= e.from! || o.from > e.from! + 90 * MIN)
        return false;
      if (!o.venueIds.some((v) => e.venueIds.includes(v)) || o.kind !== e.kind) return false;
      const at = { from: e.from, to: e.from! + (o.to - o.from) };
      const row = rows.find((x) => x.id === o.id)!;
      return row.teams.every((t) => t.state !== "absent" && t.state !== "not_arrived" && t.state !== "busy" && !clashOf(d, o, t.id, at)?.overlap);
    });
    if (other) r.swap = { id: other.id, title: other.title, from: other.from! };
  }
  return rows;
}

export function queueTotals(rows: QueueRow[]) {
  const teams = rows.flatMap((r) => r.teams.map((t) => ({ t, r })));
  const ids = (f: (x: (typeof teams)[number]) => boolean) => new Set(teams.filter(f).map((x) => x.t.id)).size;
  return {
    toCall: rows.reduce((n, r) => n + r.callIds.length, 0),
    missing: ids(({ t }) => t.state === "absent" || t.state === "not_arrived"),
    clashes: ids(({ t }) => !!t.clash?.overlap),
    soon: rows.filter((r) => !r.running && r.advice !== "later").length,
  };
}
