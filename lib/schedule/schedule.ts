import { hhmm, toInstant, toWall } from "./time";
import type { Entry, EventDay, ItemType, ScheduleConfig, ScheduleItem, ScheduleState, ShownStatus, Track, Venue } from "./types";

/**
 * Regras do cronograma (funções puras). A agenda unificada nasce aqui: as
 * atividades do cronograma mais as partidas e as sessões de avaliação, que
 * continuam nas próprias tabelas e são só projetadas.
 */

export const DEFAULT_CONFIG: ScheduleConfig = {
  timezone: "America/Sao_Paulo",
  minGap: 10,
  matchMin: 5,
  flow: "auto",
  scorersCanUpdate: false,
  days: [],
  tracks: [
    { id: "geral", name: "Programação geral", source: "manual", visibility: "public" },
    { id: "partidas", name: "Partidas", source: "matches", visibility: "public" },
    // As sessões mostram quem é avaliado e quando: só saem do hub se a organização quiser.
    { id: "avaliacao", name: "Avaliações", source: "judging", visibility: "internal" },
  ],
  venues: [],
  exceptions: {},
};

export const byTime = (a: Pick<Entry, "start" | "end" | "type" | "title">, b: Pick<Entry, "start" | "end" | "type" | "title">) =>
  (a.start ?? 9999) - (b.start ?? 9999) ||
  Number(b.type === "block") - Number(a.type === "block") ||
  (b.end ?? 0) - (a.end ?? 0) ||
  a.title.localeCompare(b.title, "pt-BR", { numeric: true });

export const sortDays = (days: EventDay[]) => [...days].sort((a, b) => a.date.localeCompare(b.date));

export function allVenues(state: Pick<ScheduleState, "config" | "eventVenues">): Venue[] {
  return [...state.eventVenues, ...state.config.venues.map((v) => ({ ...v, custom: true }))];
}

export function trackOf(config: ScheduleConfig, source: Track["source"]) {
  return config.tracks.find((t) => t.source === source);
}

const fromSource: Omit<ScheduleItem, "id" | "trackId" | "dayId" | "title" | "kind" | "start" | "end"> = {
  type: "activity",
  parentId: null,
  seriesId: null,
  description: null,
  notes: null,
  venues: [],
  category: null,
  teamIds: [],
  people: [],
  scope: null,
  roundId: null,
  status: "scheduled",
  statusNote: null,
  delay: 0,
  public: true,
  version: 0,
};

/** Agenda unificada, ainda sem ordenação por dia. */
export function project(state: ScheduleState): Entry[] {
  const { config } = state;
  const dayByDate = new Map(config.days.map((d) => [d.date, d.id]));
  const teamName = new Map(state.teams.map((t) => [t.id, t.name]));
  const venues = allVenues(state);
  const venueIds = new Set(venues.map((v) => v.id));
  const venueByName = new Map(venues.map((v) => [v.name.toLowerCase(), v.id]));
  const place = (at: number | null, min: number) => {
    if (at === null) return { dayId: null, start: null, end: null };
    const w = toWall(at, config.timezone);
    return { dayId: dayByDate.get(w.date) ?? null, start: w.min, end: Math.min(1440, w.min + min) };
  };

  const out: Entry[] = state.items.map((i) => ({ ...i, source: "item" as const }));
  const matchTrack = trackOf(config, "matches")?.id ?? "partidas";
  for (const m of state.matches) {
    const venue = m.field ? (venueByName.get(m.field.toLowerCase()) ?? `field:${m.field}`) : null;
    out.push({
      ...fromSource,
      source: "match",
      id: `match:${m.id}`,
      trackId: matchTrack,
      kind: "match",
      title: `Partida Q${m.number}`,
      ...place(m.at, config.matchMin),
      venues: venue ? [venue] : [],
      teamIds: m.teamIds,
      status: m.status === "scheduled" ? "scheduled" : "done",
    });
  }
  const judgingTrack = trackOf(config, "judging")?.id ?? "avaliacao";
  for (const s of state.sessions) {
    const room = s.roomId ? `room:${s.roomId}` : null;
    out.push({
      ...fromSource,
      source: "session",
      id: `session:${s.id}`,
      trackId: judgingTrack,
      kind: "judging",
      title: `Avaliação · ${teamName.get(s.teamId) ?? "Equipe"}`,
      ...place(s.at, s.min),
      venues: room && venueIds.has(room) ? [room] : [],
      teamIds: [s.teamId],
      notes: s.notes,
      status: s.status === "in_progress" ? "running" : s.status === "done" ? "done" : s.status === "absent" ? "cancelled" : "scheduled",
      statusNote: s.status === "absent" ? "Equipe ausente" : null,
    });
  }
  return out;
}

export const timed = <T extends Entry>(e: T): e is T & { dayId: string; start: number; end: number } => e.dayId !== null && e.start !== null && e.end !== null;

/* --------------------------------------------------------- hierarquia */

export const MAX_DEPTH = 3;

/** O bloco `parentId` cabe acima de `id`? Evita ciclos e hierarquias fundas demais. */
export function canNest(items: ScheduleItem[], id: string, type: ItemType, parentId: string): boolean {
  const map = new Map(items.map((i) => [i.id, i]));
  if (map.get(parentId)?.type !== "block") return false;
  let above = 0;
  for (let cur: string | null = parentId; cur; cur = map.get(cur)?.parentId ?? null) {
    if (cur === id || ++above >= MAX_DEPTH + (type === "block" ? 0 : 1)) return false;
  }
  if (type !== "block") return true;
  const below = (pid: string): number => Math.max(0, ...items.filter((i) => i.parentId === pid && i.type === "block").map((i) => 1 + below(i.id)));
  return above + 1 + below(id) <= MAX_DEPTH;
}

export function descendants(items: ScheduleItem[], id: string): ScheduleItem[] {
  const out: ScheduleItem[] = [];
  const queue = [id];
  const seen = new Set(queue);
  while (queue.length) {
    const pid = queue.pop();
    for (const i of items)
      if (i.parentId === pid && !seen.has(i.id)) {
        seen.add(i.id);
        out.push(i);
        queue.push(i.id);
      }
  }
  return out;
}

/** Ordem de leitura: cada bloco seguido do que está dentro dele. */
export function nested(entries: Entry[]): { entry: Entry; depth: number }[] {
  const ids = new Set(entries.map((e) => e.id));
  const kids = new Map<string | null, Entry[]>();
  for (const e of entries) {
    const p = e.parentId && ids.has(e.parentId) ? e.parentId : null;
    kids.set(p, [...(kids.get(p) ?? []), e]);
  }
  const out: { entry: Entry; depth: number }[] = [];
  const walk = (p: string | null, depth: number) => {
    for (const e of (kids.get(p) ?? []).sort(byTime)) {
      out.push({ entry: e, depth });
      if (e.type === "block") walk(e.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/* ------------------------------------------------------ períodos livres */

export interface Slot {
  start: number;
  end: number;
}

/** Horários sem nada marcado entre `from` e `to`, com pelo menos `min` minutos. */
export function freeSlots(busy: Slot[], from: number, to: number, min = 15): Slot[] {
  const out: Slot[] = [];
  let cursor = from;
  for (const b of [...busy].sort((a, c) => a.start - c.start)) {
    if (b.start - cursor >= min) out.push({ start: cursor, end: Math.min(b.start, to) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= to) break;
  }
  if (to - cursor >= min) out.push({ start: cursor, end: to });
  return out.filter((s) => s.end - s.start >= min);
}

export const breakAffects = (b: Pick<Entry, "scope">, target: { venues: string[]; category: string | null }) =>
  !b.scope ||
  b.scope.mode === "all" ||
  b.scope.venues.some((v) => target.venues.includes(v)) ||
  (!!target.category && b.scope.categories.some((c) => c.toLowerCase() === target.category!.toLowerCase()));

/* --------------------------------------------------------- resumo do dia */

export interface DaySummary {
  day: EventDay;
  /** empty = nada marcado · partial = sobra 1 h ou mais livre · full */
  state: "empty" | "partial" | "full";
  first: Entry | null;
  last: Entry | null;
  activities: number;
  breaks: Entry[];
  /** Períodos livres dentro do funcionamento. */
  gaps: Slot[];
}

export const DAY_STATE_LABEL = { empty: "Sem programação", partial: "Programação parcial", full: "Programação completa" } as const;

export function daySummary(day: EventDay, entries: Entry[]): DaySummary {
  const list = entries.filter((e) => e.dayId === day.id && e.status !== "cancelled");
  // Blocos só agrupam: um bloco vazio não conta como programação.
  const real = list.filter((e) => e.type !== "block");
  const at = real.filter(timed).sort(byTime);
  const acts = at.filter((e) => e.type === "activity");
  const gaps = freeSlots(at, day.start, day.close, 15);
  return {
    day,
    state: !real.length ? "empty" : gaps.some((g) => g.end - g.start >= 60) || real.length > at.length ? "partial" : "full",
    first: acts[0] ?? null,
    last: acts.reduce<Entry | null>((m, e) => (!m || e.end > m.end! ? e : m), null),
    activities: real.filter((e) => e.type === "activity").length,
    breaks: at.filter((e) => e.type === "break"),
    gaps,
  };
}

/* ------------------------------------------------------- acompanhamento */

export interface Clocked {
  id: string;
  type: ItemType;
  status: StoredLike;
  delay: number;
  /** Instantes (ms) ou null quando ainda não tem horário. */
  from: number | null;
  to: number | null;
  /** O resultado manda no status: passou da hora sem resultado = atrasada. */
  tracked?: boolean;
}
type StoredLike = ScheduleItem["status"];

/**
 * Status mostrado agora para cada linha. No modo automático o relógio inicia
 * e conclui; no manual, passar da hora sem ninguém iniciar vira "atrasada".
 */
export function shownStatuses(list: Clocked[], now: number, flow: ScheduleConfig["flow"]): Map<string, ShownStatus> {
  const out = new Map<string, ShownStatus>();
  let nextAt = Infinity;
  for (const c of list) {
    let s: ShownStatus = c.status;
    if (c.status === "scheduled" && c.from !== null && c.to !== null) {
      const auto = flow === "auto" || c.type !== "activity";
      if (now < c.from) {
        s = c.delay > 0 ? "late" : "scheduled";
        if (c.type !== "block") nextAt = Math.min(nextAt, c.from);
      } else if (now < c.to) s = auto ? "running" : "late";
      else s = auto && !c.tracked ? "done" : "late";
    }
    out.set(c.id, s);
  }
  for (const c of list) if (c.from === nextAt && c.type !== "block" && out.get(c.id) === "scheduled") out.set(c.id, "next");
  return out;
}

/** Quem começa em seguida, mesmo que já esteja com atraso registrado. */
export function upNext<T extends Clocked>(list: T[], now: number): T[] {
  const waiting = list.filter((c) => c.type !== "block" && c.status === "scheduled" && c.from !== null && c.from > now);
  const at = Math.min(...waiting.map((c) => c.from!));
  return waiting.filter((c) => c.from === at);
}

/** Converte as linhas em instantes, para comparar com o relógio. */
export function clocked(entries: Entry[], config: ScheduleConfig): Clocked[] {
  const dates = new Map(config.days.map((d) => [d.id, d.date]));
  return entries.map((e) => {
    const date = e.dayId ? dates.get(e.dayId) : undefined;
    return {
      id: e.id,
      type: e.type,
      status: e.status,
      delay: e.delay,
      from: date && e.start !== null ? toInstant(date, e.start, config.timezone) : null,
      to: date && e.end !== null ? toInstant(date, e.end, config.timezone) : null,
      tracked: e.source !== "item",
    };
  });
}

export const range = (e: Pick<Entry, "start" | "end">) => (e.start === null ? "Sem horário" : `${hhmm(e.start)}–${hhmm(e.end)}`);
