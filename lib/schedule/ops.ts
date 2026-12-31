import { findIssues, isOpenBlock } from "./conflicts";
import { allVenues, breakAffects, canNest, descendants, project, sortDays, timed } from "./schedule";
import { DAY_MIN, isDate, isTimezone, toInstant, toWall } from "./time";
import {
  KINDS,
  kindInfo,
  LIMITS,
  type BreakScope,
  type Entry,
  type EventDay,
  type Issue,
  type ItemType,
  type Kind,
  type LogChanges,
  type Person,
  type ScheduleConfig,
  type ScheduleItem,
  type ScheduleState,
  type StoredStatus,
  type Track,
  type Venue,
  type VenueKind,
} from "./types";

/**
 * Todas as edições do cronograma. `applyOp` recebe o estado e a operação (que
 * vem do navegador, então é conferida campo a campo) e devolve o estado novo.
 * `evaluate` compara os conflitos de antes e depois, e `diffState` diz o que
 * precisa ser gravado. Nada aqui fala com o banco.
 */

/** Erro com mensagem que pode ir para a tela. */
export class ScheduleError extends Error {}

export interface ItemInput {
  trackId: string;
  dayId: string | null;
  type: ItemType;
  kind: Kind;
  parentId?: string | null;
  title: string;
  description?: string | null;
  notes?: string | null;
  start: number | null;
  end: number | null;
  venues?: string[];
  category?: string | null;
  teamIds?: string[];
  people?: Person[];
  scope?: BreakScope | null;
  roundId?: string | null;
  public?: boolean;
}

export interface SequenceInput {
  base: ItemInput;
  /** Minutos entre o fim de um horário e o começo do seguinte. */
  gap: number;
  /** Sem equipes: quantas atividades criar. */
  count: number;
  /** Com equipes: distribui estas, `perSlot` em cada atividade. */
  teamIds: string[];
  perSlot: number;
}

export type BulkAction =
  | { kind: "shift"; min: number }
  | { kind: "day"; dayId: string | null }
  | { kind: "copy"; dayIds: string[] }
  | { kind: "duplicate" }
  | { kind: "venue"; venueId: string | null }
  | { kind: "category"; category: string | null }
  | { kind: "track"; trackId: string }
  | { kind: "public"; value: boolean }
  | { kind: "status"; status: StoredStatus }
  | { kind: "delete" };

/** Troca de faixa: sai de um local ou equipe e entra em outro (null = nenhum). */
export interface Swap {
  from: string | null;
  to: string | null;
}

export type Op =
  | { op: "create"; item: ItemInput; dayIds?: string[] }
  | { op: "update"; id: string; version: number; item: ItemInput; series?: boolean }
  | { op: "move"; id: string; dayId: string; start: number; end: number; venue?: Swap; team?: Swap }
  /** Os dois trocam de horário; cada um mantém a própria duração. */
  | { op: "swap"; a: string; b: string }
  /** Troca só o local, no mesmo horário. */
  | { op: "venue"; id: string; from: string; to: string }
  | { op: "bulk"; ids: string[]; action: BulkAction }
  | { op: "sequence"; input: SequenceInput }
  | { op: "status"; id: string; status: StoredStatus; note?: string | null }
  | { op: "delay"; id: string; min: number; cascade: "one" | "venue" | "day"; keepBreaks?: boolean; extend?: boolean; note?: string | null }
  | { op: "saveDay"; day: Partial<EventDay> & { date: string } }
  | { op: "removeDay"; id: string; moveTo: string | null }
  | { op: "swapDays"; a: string; b: string }
  | { op: "saveTrack"; track: { id?: string; name: string; visibility: Track["visibility"] } }
  | { op: "removeTrack"; id: string; moveTo: string }
  | { op: "saveVenue"; venue: { id?: string; name: string; kind: VenueKind } }
  | { op: "removeVenue"; id: string }
  | { op: "settings"; patch: Partial<Pick<ScheduleConfig, "timezone" | "minGap" | "matchMin" | "flow" | "scorersCanUpdate">> }
  | { op: "exception"; key: string; reason: string | null };

/** Operações que o apurador pode usar quando a organização libera. */
export const isProgressOp = (op: Op) => op.op === "status";

export interface OpContext {
  newId: () => string;
  /** Vínculos do evento e rodadas válidas (para não aceitar ids inventados). */
  memberIds: Set<string>;
  roundIds: Set<string>;
  by: string;
  now: number;
}

/* ----------------------------------------------------------- limpeza */

const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** Mantém as quebras de linha de textos longos. */
const longText = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max) || null;
const minutes = (v: unknown, what: string) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0 || n > DAY_MIN) throw new ScheduleError(`${what} inválido.`);
  return n;
};
const between = (v: unknown, min: number, max: number, what: string) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) throw new ScheduleError(`${what}: de ${min} a ${max}.`);
  return n;
};
const uniq = (v: unknown, max: number) => [...new Set(Array.isArray(v) ? v.map(String) : [])].slice(0, max);
const STATUSES: StoredStatus[] = ["scheduled", "running", "done", "cancelled", "suspended"];

function cleanItem(state: ScheduleState, raw: ItemInput, ctx: OpContext, id: string): Omit<ScheduleItem, "id" | "seriesId" | "status" | "statusNote" | "delay" | "version"> {
  const { config } = state;
  const kind: Kind = Object.hasOwn(KINDS, raw.kind) ? raw.kind : "other";
  const type = KINDS[kind].type;
  const title = text(raw.title, LIMITS.title) || kindInfo(kind).label;
  const track = config.tracks.find((t) => t.id === raw.trackId && t.source === "manual") ?? config.tracks.find((t) => t.source === "manual");
  if (!track) throw new ScheduleError("Crie um cronograma antes de adicionar atividades.");
  if (raw.dayId !== null && !config.days.some((d) => d.id === raw.dayId)) throw new ScheduleError("Esse dia não existe mais. Atualize a página.");
  const start = raw.start === null || raw.start === undefined ? null : minutes(raw.start, "Horário de início");
  const end = start === null || raw.end === null || raw.end === undefined ? null : minutes(raw.end, "Horário de término");
  if (start !== null && end === null) throw new ScheduleError("Informe o horário de término.");
  if (start !== null && end! <= start) throw new ScheduleError("O término precisa ser depois do início.");

  const venueIds = new Set(allVenues(state).map((v) => v.id));
  const kept = new Set(state.items.find((i) => i.id === id)?.venues);
  const teams = new Set(state.teams.map((t) => t.id));
  const parentId = raw.parentId || null;
  if (parentId && !canNest(state.items, id, type, parentId)) throw new ScheduleError("Essa atividade não cabe nesse bloco (até 3 níveis, sem repetir).");

  const people: Person[] = [];
  for (const p of (Array.isArray(raw.people) ? raw.people : []).slice(0, 20)) {
    const name = text(p?.name, 60);
    if (!name) continue;
    const pid = p.id && ctx.memberIds.has(String(p.id)) ? String(p.id) : undefined;
    if (!people.some((x) => (pid ? x.id === pid : !x.id && x.name.toLowerCase() === name.toLowerCase()))) people.push(pid ? { id: pid, name } : { name });
  }
  const scope: BreakScope | null =
    type !== "break"
      ? null
      : raw.scope?.mode === "some"
        ? { mode: "some", venues: uniq(raw.scope.venues, 60).filter((v) => venueIds.has(v)), categories: uniq(raw.scope.categories, 20).map((c) => text(c, 40)).filter(Boolean) }
        : { mode: "all", venues: [], categories: [] };
  if (scope?.mode === "some" && !scope.venues.length && !scope.categories.length) throw new ScheduleError("Escolha os espaços ou as categorias que esta pausa afeta.");

  return {
    trackId: track.id,
    dayId: raw.dayId,
    type,
    kind,
    parentId,
    title,
    description: longText(raw.description, LIMITS.description),
    notes: longText(raw.notes, LIMITS.notes),
    start,
    end,
    venues: uniq(raw.venues, 40).filter((v) => venueIds.has(v) || kept.has(v)),
    category: text(raw.category, 40) || null,
    teamIds: type === "activity" ? uniq(raw.teamIds, 400).filter((t) => teams.has(t)) : [],
    people,
    scope,
    roundId: type === "activity" && raw.roundId && ctx.roundIds.has(raw.roundId) ? raw.roundId : null,
    public: raw.public !== false,
  };
}

export function cleanDay(raw: Partial<EventDay> & { date: string }, id: string): EventDay {
  if (!isDate(raw.date)) throw new ScheduleError("Data inválida.");
  const open = minutes(raw.open ?? 480, "Horário de abertura");
  const close = minutes(raw.close ?? 1080, "Horário de encerramento");
  const start = minutes(raw.start ?? open, "Início das atividades");
  if (close <= open) throw new ScheduleError("O encerramento precisa ser depois da abertura.");
  if (start < open || start >= close) throw new ScheduleError("O início das atividades precisa ficar entre a abertura e o encerramento.");
  return { id, date: raw.date, label: text(raw.label, 40), open, start, close };
}

function withDays(config: ScheduleConfig, days: EventDay[]): ScheduleConfig {
  if (days.length > LIMITS.days) throw new ScheduleError(`Limite de ${LIMITS.days} dias por evento.`);
  if (new Set(days.map((d) => d.date)).size !== days.length) throw new ScheduleError("Já existe um dia do evento nessa data.");
  return { ...config, days: sortDays(days) };
}

/* ---------------------------------------------------------- movimento */

const dayDate = (config: ScheduleConfig, id: string) => {
  const d = config.days.find((x) => x.id === id);
  if (!d) throw new ScheduleError("Esse dia não existe mais. Atualize a página.");
  return d.date;
};

interface Place {
  dayId: string;
  start: number;
  end: number;
  venue?: Swap;
  team?: Swap;
}

const swap = (list: string[], s: Swap) => [...new Set([...list.filter((v) => v !== s.from), ...(s.to ? [s.to] : [])])];

/** Move uma linha. Partidas e sessões são movidas no registro de origem. */
function relocate(state: ScheduleState, entry: Entry, to: Place): ScheduleState {
  if (to.start < 0 || to.end > DAY_MIN) throw new ScheduleError(`“${entry.title}” passaria da meia-noite.`);
  if (to.end <= to.start) throw new ScheduleError("O término precisa ser depois do início.");
  const at = () => toInstant(dayDate(state.config, to.dayId), to.start, state.config.timezone);
  const rawId = entry.id.slice(entry.id.indexOf(":") + 1);
  const moved = to.venue && to.venue.from !== to.venue.to;
  const team = to.team && to.team.from !== to.team.to ? to.team : null;
  if (team) {
    if (entry.source === "match") throw new ScheduleError("As equipes da partida são trocadas em Partidas.");
    if (entry.source === "session") throw new ScheduleError("A equipe da sessão é trocada em Avaliação.");
    if (entry.type !== "activity") throw new ScheduleError("Só atividades têm equipes.");
    if (team.to && !state.teams.some((t) => t.id === team.to)) throw new ScheduleError("Equipe não encontrada.");
  }

  if (entry.source === "match") {
    const field = moved ? (allVenues(state).find((v) => v.id === to.venue!.to)?.name ?? null) : undefined;
    return { ...state, matches: state.matches.map((m) => (m.id === rawId ? { ...m, at: at(), ...(field === undefined ? {} : { field }) } : m)) };
  }
  if (entry.source === "session") {
    if (moved && to.venue!.to && !to.venue!.to.startsWith("room:")) throw new ScheduleError("Sessões de avaliação só podem ir para uma sala de avaliação.");
    const room = moved ? (to.venue!.to?.slice(5) ?? null) : undefined;
    const min = Math.min(240, to.end - to.start);
    return { ...state, sessions: state.sessions.map((s) => (s.id === rawId ? { ...s, at: at(), min, ...(room === undefined ? {} : { roomId: room }) } : s)) };
  }

  dayDate(state.config, to.dayId);
  // Títulos criados pela sequência levam o nome da equipe ("Round 1 · Alfa"): acompanha a troca.
  const nameOf = (id: string | null | undefined) => state.teams.find((t) => t.id === id)?.name;
  const [oldName, newName] = [nameOf(team?.from), nameOf(team?.to)];
  const retitle = (title: string) => (oldName && newName ? title.split(" · ").map((p) => (p === oldName ? newName : p)).join(" · ").slice(0, LIMITS.title) : title);
  const delta = entry.start === null ? 0 : to.start - entry.start;
  // Um bloco leva junto o que está dentro dele.
  const inside = entry.type === "block" ? new Set(descendants(state.items, entry.id).map((i) => i.id)) : new Set<string>();
  return {
    ...state,
    items: state.items.map((i) => {
      if (i.id === entry.id) {
        const venues = moved ? swap(i.venues, to.venue!) : i.venues;
        return { ...i, dayId: to.dayId, start: to.start, end: to.end, delay: to.start === i.start && to.end === i.end && to.dayId === i.dayId ? i.delay : 0, venues, teamIds: team ? swap(i.teamIds, team) : i.teamIds, title: retitle(i.title) };
      }
      if (inside.has(i.id)) {
        if (i.start === null || i.end === null) return { ...i, dayId: to.dayId };
        if (i.start + delta < 0 || i.end + delta > DAY_MIN) throw new ScheduleError(`“${i.title}” passaria da meia-noite.`);
        return { ...i, dayId: to.dayId, start: i.start + delta, end: i.end + delta, delay: 0 };
      }
      return i;
    }),
  };
}

/** Partidas e sessões acompanham o dia quando a data dele muda. */
function followDates(before: ScheduleState, after: ScheduleState): ScheduleState {
  const old = new Map(before.config.days.map((d) => [d.id, d.date]));
  const changed = new Map(after.config.days.filter((d) => old.has(d.id) && old.get(d.id) !== d.date).map((d) => [old.get(d.id)!, d.date]));
  if (!changed.size) return after;
  const tz = after.config.timezone;
  const shift = (at: number | null) => {
    if (at === null) return at;
    const w = toWall(at, tz);
    const to = changed.get(w.date);
    return to ? toInstant(to, w.min, tz) : at;
  };
  return { ...after, matches: after.matches.map((m) => ({ ...m, at: shift(m.at) })), sessions: after.sessions.map((s) => ({ ...s, at: shift(s.at) })) };
}

/* ---------------------------------------------------------- sequência */

/**
 * Distribui atividades em horários seguidos, pulando pausas e locais ocupados.
 * Com equipes, só coloca num horário quem está livre (com o intervalo mínimo),
 * contando partidas e avaliações já marcadas.
 */
function buildSequence(state: ScheduleState, input: SequenceInput, ctx: OpContext): ScheduleItem[] {
  const base = cleanItem(state, input.base, ctx, "");
  if (base.type !== "activity") throw new ScheduleError("Sequências são de atividades. Para repetir uma pausa, escolha os dias dela.");
  if (!base.dayId || base.start === null || base.end === null) throw new ScheduleError("Escolha o dia e o horário da primeira atividade.");
  const day = state.config.days.find((d) => d.id === base.dayId)!;
  const len = base.end - base.start;
  const gap = between(input.gap, 0, 240, "Intervalo (min)");
  const known = new Set(state.teams.map((t) => t.id));
  const waiting = uniq(input.teamIds, 400).filter((t) => known.has(t));
  const perSlot = waiting.length ? between(input.perSlot, 1, 20, "Equipes por atividade") : 1;
  const total = waiting.length ? Math.ceil(waiting.length / perSlot) : between(input.count, 1, 200, "Quantidade");
  const lanes: (string | null)[] = base.venues.length ? base.venues : [null];
  const teamName = new Map(state.teams.map((t) => [t.id, t.name]));
  const venueName = new Map(allVenues(state).map((v) => [v.id, v.name]));

  const busy = project(state).filter((e) => timed(e) && e.dayId === day.id && e.type !== "block" && e.status !== "cancelled") as (Entry & Place)[];
  const out: ScheduleItem[] = [];
  const pattern = /\{n\}|\{equipe\}|\{local\}/.test(base.title) ? base.title : waiting.length && perSlot === 1 ? `${base.title} · {equipe}` : `${base.title} {n}`;

  for (let t = base.start; out.length < total; ) {
    const end = t + len;
    if (end > day.close) {
      const left = total - out.length;
      throw new ScheduleError(`Não coube tudo: ${left} atividade(s) passariam do encerramento (${Math.floor(day.close / 60)}h${String(day.close % 60).padStart(2, "0")}). Reduza a duração, use mais locais ou divida em dois dias.`);
    }
    const now = busy.filter((e) => e.start < end && e.end > t);
    let placed = 0;
    for (const lane of lanes) {
      if (out.length >= total) break;
      const venues = lane ? [lane] : [];
      if (now.some((e) => (e.type === "break" && breakAffects(e, { venues, category: base.category })) || (lane && e.venues.includes(lane)))) continue;
      const team: string[] = [];
      if (waiting.length) {
        const minGap = state.config.minGap;
        const taken = new Set(busy.filter((e) => e.type === "activity" && e.start < end + minGap && e.end + minGap > t).flatMap((e) => e.teamIds));
        const want = Math.min(perSlot, waiting.length);
        for (let i = 0; i < waiting.length && team.length < want; i++) if (!taken.has(waiting[i])) team.push(waiting[i]);
        if (team.length < want) continue;
        for (const id of team) waiting.splice(waiting.indexOf(id), 1);
      }
      const item: ScheduleItem = {
        ...base,
        id: ctx.newId(),
        // Série é só de pausas: aqui cada atividade tem o próprio horário e as próprias equipes.
        seriesId: null,
        title: text(
          pattern
            .replaceAll("{n}", String(out.length + 1))
            .replaceAll("{equipe}", team.map((id) => teamName.get(id)).join(" × ") || String(out.length + 1))
            .replaceAll("{local}", (lane && venueName.get(lane)) || ""),
          LIMITS.title,
        ),
        start: t,
        end,
        venues,
        teamIds: waiting.length || team.length ? team : base.teamIds,
        status: "scheduled",
        statusNote: null,
        delay: 0,
        version: 0,
      };
      out.push(item);
      busy.push({ ...item, source: "item" } as Entry & Place);
      placed++;
    }
    // Horário travado por pausa, local ou equipe: tenta 5 minutos depois.
    t += placed ? len + gap : 5;
  }
  return out;
}

/* ---------------------------------------------------------- operações */

export function applyOp(state: ScheduleState, op: Op, ctx: OpContext): ScheduleState {
  const { config } = state;
  const entryOf = (id: string) => {
    const e = project(state).find((x) => x.id === id);
    if (!e) throw new ScheduleError("Essa atividade não existe mais. Atualize a página.");
    return e;
  };
  const fresh = { seriesId: null, status: "scheduled", statusNote: null, delay: 0, version: 0 } as const;
  const setConfig = (patch: Partial<ScheduleConfig>): ScheduleState => ({ ...state, config: { ...config, ...patch } });

  switch (op.op) {
    case "create": {
      const dayIds = op.dayIds?.length ? uniq(op.dayIds, LIMITS.days) : [op.item.dayId];
      const series = dayIds.length > 1 ? ctx.newId() : null;
      const created = dayIds.map((dayId) => {
        // O bloco pertence a um dia só; nas cópias dos outros dias ele não vale.
        const parentId = dayId === op.item.dayId ? op.item.parentId : null;
        return { ...fresh, ...cleanItem(state, { ...op.item, dayId, parentId }, ctx, ""), id: ctx.newId(), seriesId: series };
      });
      return { ...state, items: [...state.items, ...created] };
    }

    case "update": {
      const cur = state.items.find((i) => i.id === op.id);
      if (!cur) throw new ScheduleError("Essa atividade não existe mais. Atualize a página.");
      if (cur.version !== op.version) throw new ScheduleError("Outra pessoa alterou esta atividade enquanto você editava. Feche, confira a versão nova e tente de novo.");
      const next = cleanItem(state, op.item, ctx, cur.id);
      const retimed = next.start !== cur.start || next.end !== cur.end || next.dayId !== cur.dayId;
      const patch = { ...next, delay: retimed ? 0 : cur.delay };
      const kids = state.items.filter((i) => i.parentId === cur.id);
      if (kids.length && next.type !== "block") throw new ScheduleError("Tire as atividades de dentro do bloco antes de mudar o tipo dele.");
      let out: ScheduleState = state;
      // Bloco que muda de dia ou de início leva o conteúdo; o resto é só gravar por cima.
      if (kids.length && next.dayId && next.start !== null && next.end !== null && cur.start !== null && retimed)
        out = relocate(state, { ...cur, source: "item" }, { dayId: next.dayId, start: next.start, end: next.end });
      return {
        ...out,
        items: out.items.map((i) => {
          if (i.id === cur.id) return { ...i, ...patch };
          // Na série, cada dia mantém a própria data, o próprio bloco e o próprio andamento.
          if (op.series && cur.seriesId && i.seriesId === cur.seriesId) return { ...i, ...patch, dayId: i.dayId, parentId: i.parentId, delay: next.start !== i.start || next.end !== i.end ? 0 : i.delay };
          return i;
        }),
      };
    }

    case "move": {
      const e = entryOf(op.id);
      return relocate(state, e, { dayId: String(op.dayId), start: minutes(op.start, "Horário"), end: minutes(op.end, "Horário"), venue: op.venue, team: op.team });
    }

    case "swap": {
      const a = entryOf(op.a);
      const b = entryOf(op.b);
      if (a.id === b.id || !timed(a) || !timed(b)) throw new ScheduleError("Só dá para trocar duas atividades com horário.");
      if (a.type === "block" || b.type === "block") throw new ScheduleError("Blocos não trocam de lugar.");
      const out = relocate(state, a, { dayId: b.dayId, start: b.start, end: b.start + (a.end - a.start) });
      return relocate(out, b, { dayId: a.dayId, start: a.start, end: a.start + (b.end - b.start) });
    }

    case "venue": {
      const e = entryOf(op.id);
      if (!timed(e)) throw new ScheduleError("Defina o horário antes de trocar o local.");
      if (!e.venues.includes(op.from) || !allVenues(state).some((v) => v.id === op.to)) throw new ScheduleError("O local mudou enquanto você olhava. Atualize a página.");
      return relocate(state, e, { dayId: e.dayId, start: e.start, end: e.end, venue: { from: op.from, to: op.to } });
    }

    case "bulk":
      return bulk(state, op.ids, op.action, ctx);

    case "sequence":
      return { ...state, items: [...state.items, ...buildSequence(state, op.input, ctx)] };

    case "status": {
      if (!STATUSES.includes(op.status)) throw new ScheduleError("Status inválido.");
      const e = entryOf(op.id);
      return setStatus(state, e, op.status, op.note);
    }

    case "delay": {
      const min = between(op.min, -240, 480, "Atraso (min)");
      if (!min) throw new ScheduleError("Informe os minutos de atraso.");
      const e = entryOf(op.id);
      if (!timed(e)) throw new ScheduleError("Defina o horário antes de registrar o atraso.");
      const note = text(op.note, LIMITS.reason) || null;
      // Já começou: só o fim escorrega.
      const running = op.extend ?? e.status === "running";
      const after = project(state).filter(
        (x) =>
          timed(x) &&
          x.id !== e.id &&
          x.dayId === e.dayId &&
          x.type !== "block" &&
          x.status === "scheduled" &&
          x.start! >= (running ? e.end : e.start) &&
          (op.cascade === "day" || (op.cascade === "venue" && x.venues.some((v) => e.venues.includes(v)))) &&
          !(op.keepBreaks && x.type === "break"),
      );
      let out = state;
      const push = (x: Entry, onlyEnd = false) => {
        if (x.source !== "item") {
          out = relocate(out, x, { dayId: x.dayId!, start: x.start! + (onlyEnd ? 0 : min), end: x.end! + min });
          return;
        }
        const start = x.start! + (onlyEnd ? 0 : min);
        const end = x.end! + min;
        if (start < 0 || end > DAY_MIN) throw new ScheduleError(`“${x.title}” passaria da meia-noite.`);
        if (end <= start) throw new ScheduleError("O término precisa ser depois do início.");
        out = { ...out, items: out.items.map((i) => (i.id === x.id ? { ...i, start, end, delay: onlyEnd ? i.delay : Math.max(0, i.delay + min), statusNote: x.id === e.id ? (note ?? i.statusNote) : i.statusNote } : i)) };
      };
      push(e, running);
      if (op.cascade !== "one") for (const x of after) push(x);
      return out;
    }

    case "saveDay": {
      const cur = op.day.id ? config.days.find((d) => d.id === op.day.id) : undefined;
      if (op.day.id && !cur) throw new ScheduleError("Esse dia não existe mais. Atualize a página.");
      const day = cleanDay({ ...cur, ...op.day }, cur?.id ?? ctx.newId().slice(0, 8));
      const days = cur ? config.days.map((d) => (d.id === day.id ? day : d)) : [...config.days, day];
      return followDates(state, setConfig(withDays(config, days)));
    }

    case "removeDay": {
      if (!config.days.some((d) => d.id === op.id)) return state;
      if (op.moveTo !== null && (op.moveTo === op.id || !config.days.some((d) => d.id === op.moveTo))) throw new ScheduleError("Escolha outro dia para receber as atividades.");
      return { ...setConfig({ days: config.days.filter((d) => d.id !== op.id) }), items: state.items.map((i) => (i.dayId === op.id ? { ...i, dayId: op.moveTo } : i)) };
    }

    case "swapDays": {
      const a = config.days.find((d) => d.id === op.a);
      const b = config.days.find((d) => d.id === op.b);
      if (!a || !b) throw new ScheduleError("Esse dia não existe mais. Atualize a página.");
      const days = config.days.map((d) => (d.id === a.id ? { ...d, date: b.date } : d.id === b.id ? { ...d, date: a.date } : d));
      return followDates(state, setConfig(withDays(config, days)));
    }

    case "saveTrack": {
      const name = text(op.track.name, 40);
      if (!name) throw new ScheduleError("Dê um nome ao cronograma.");
      const visibility = op.track.visibility === "internal" ? "internal" : "public";
      if (config.tracks.some((t) => t.id !== op.track.id && t.name.toLowerCase() === name.toLowerCase())) throw new ScheduleError("Já existe um cronograma com esse nome.");
      if (op.track.id) return setConfig({ tracks: config.tracks.map((t) => (t.id === op.track.id ? { ...t, name, visibility } : t)) });
      if (config.tracks.length >= LIMITS.tracks) throw new ScheduleError(`Limite de ${LIMITS.tracks} cronogramas por evento.`);
      return setConfig({ tracks: [...config.tracks, { id: ctx.newId().slice(0, 8), name, visibility, source: "manual" }] });
    }

    case "removeTrack": {
      const t = config.tracks.find((x) => x.id === op.id);
      if (!t) return state;
      if (t.source !== "manual") throw new ScheduleError("Este cronograma vem do evento. Deixe-o interno se não quiser publicá-lo.");
      const to = config.tracks.find((x) => x.id === op.moveTo && x.id !== t.id && x.source === "manual");
      if (!to) throw new ScheduleError("Escolha outro cronograma para receber as atividades.");
      return { ...setConfig({ tracks: config.tracks.filter((x) => x.id !== t.id) }), items: state.items.map((i) => (i.trackId === t.id ? { ...i, trackId: to.id } : i)) };
    }

    case "saveVenue": {
      const name = text(op.venue.name, 40);
      if (!name) throw new ScheduleError("Dê um nome ao local.");
      if (allVenues(state).some((v) => v.id !== op.venue.id && v.name.toLowerCase() === name.toLowerCase())) throw new ScheduleError("Já existe um local com esse nome no evento.");
      const kind = (["arena", "table", "room", "stage", "area"] as const).find((k) => k === op.venue.kind) ?? "area";
      if (op.venue.id) return setConfig({ venues: config.venues.map((v) => (v.id === op.venue.id ? { ...v, name, kind } : v)) });
      if (config.venues.length >= LIMITS.venues) throw new ScheduleError(`Limite de ${LIMITS.venues} locais.`);
      const venue: Venue = { id: `v:${ctx.newId().slice(0, 8)}`, name, kind };
      return setConfig({ venues: [...config.venues, venue] });
    }

    case "removeVenue":
      return {
        ...setConfig({ venues: config.venues.filter((v) => v.id !== op.id) }),
        items: state.items.map((i) =>
          i.venues.includes(op.id) || i.scope?.venues.includes(op.id)
            ? { ...i, venues: i.venues.filter((v) => v !== op.id), scope: i.scope && { ...i.scope, venues: i.scope.venues.filter((v) => v !== op.id) } }
            : i,
        ),
      };

    case "settings": {
      const p = op.patch;
      const patch: Partial<ScheduleConfig> = {};
      if (p.timezone !== undefined) {
        if (!isTimezone(p.timezone)) throw new ScheduleError("Fuso horário inválido.");
        patch.timezone = p.timezone;
      }
      if (p.minGap !== undefined) patch.minGap = between(p.minGap, 0, 120, "Intervalo mínimo (min)");
      if (p.matchMin !== undefined) patch.matchMin = between(p.matchMin, 1, 60, "Duração da partida (min)");
      if (p.flow !== undefined) patch.flow = p.flow === "manual" ? "manual" : "auto";
      if (p.scorersCanUpdate !== undefined) patch.scorersCanUpdate = !!p.scorersCanUpdate;
      return setConfig(patch);
    }

    case "exception": {
      const exceptions = { ...config.exceptions };
      if (op.reason === null) delete exceptions[op.key];
      else exceptions[String(op.key)] = { reason: cleanReason(op.reason), by: ctx.by, at: ctx.now };
      return setConfig({ exceptions });
    }

    default:
      throw new ScheduleError("Operação desconhecida.");
  }
}

export function cleanReason(v: unknown) {
  const r = text(v, LIMITS.reason);
  if (r.length < 3) throw new ScheduleError("Escreva a justificativa da exceção.");
  return r;
}

function setStatus(state: ScheduleState, e: Entry, status: StoredStatus, note?: string | null): ScheduleState {
  if (e.source === "match") throw new ScheduleError("O andamento da partida vem do resultado lançado em Partidas.");
  if (e.source === "session") {
    if (status === "suspended") throw new ScheduleError("Sessões de avaliação não têm o estado “suspensa”. Remarque o horário.");
    const to = { scheduled: "scheduled", running: "in_progress", done: "done", cancelled: "absent" } as const;
    return { ...state, sessions: state.sessions.map((s) => (`session:${s.id}` === e.id ? { ...s, status: to[status] } : s)) };
  }
  return { ...state, items: state.items.map((i) => (i.id === e.id ? { ...i, status, statusNote: note === undefined ? (status === "scheduled" ? null : i.statusNote) : text(note, LIMITS.reason) || null } : i)) };
}

function bulk(state: ScheduleState, rawIds: string[], action: BulkAction, ctx: OpContext): ScheduleState {
  const ids = new Set(uniq(rawIds, LIMITS.perOp));
  const chosen = project(state).filter((e) => ids.has(e.id));
  if (!chosen.length) throw new ScheduleError("Selecione pelo menos uma atividade.");
  const own = new Set(chosen.filter((e) => e.source === "item").map((e) => e.id));
  const needOwn = () => {
    if (own.size !== chosen.length) throw new ScheduleError("Partidas e sessões de avaliação só podem mudar de horário aqui. Tire-as da seleção.");
  };
  const patch = (fn: (i: ScheduleItem) => ScheduleItem): ScheduleState => ({ ...state, items: state.items.map((i) => (own.has(i.id) ? fn(i) : i)) });
  // Bloco e conteúdo selecionados juntos: mover o bloco já move o conteúdo.
  const inside = new Set(chosen.filter((e) => e.type === "block").flatMap((e) => descendants(state.items, e.id).map((i) => i.id)));
  const roots = chosen.filter((e) => !inside.has(e.id));

  switch (action.kind) {
    case "shift": {
      const min = between(action.min, -DAY_MIN, DAY_MIN, "Minutos");
      return roots.reduce((s, e) => (timed(e) ? relocate(s, e, { dayId: e.dayId, start: e.start + min, end: e.end + min }) : s), state);
    }
    case "day": {
      const { dayId } = action;
      if (dayId === null) {
        needOwn();
        return patch((i) => ({ ...i, dayId: null, delay: 0 }));
      }
      dayDate(state.config, dayId);
      return roots.reduce((s, e) => (e.start !== null && e.end !== null ? relocate(s, e, { dayId, start: e.start, end: e.end }) : { ...s, items: s.items.map((i) => (i.id === e.id ? { ...i, dayId } : i)) }), state);
    }
    case "copy": {
      needOwn();
      const days = uniq(action.dayIds, LIMITS.days);
      for (const d of days) dayDate(state.config, d);
      if (!days.length) throw new ScheduleError("Escolha os dias de destino.");
      const series = new Map<string, string>();
      const items = state.items.map((i) => {
        // Pausas copiadas viram uma série: dá para editar todas de uma vez depois.
        if (!own.has(i.id) || i.type !== "break") return i;
        series.set(i.id, i.seriesId ?? ctx.newId());
        return { ...i, seriesId: series.get(i.id)! };
      });
      return { ...state, items: [...items, ...days.flatMap((dayId) => clone(state, own, ctx, (i) => ({ dayId, seriesId: series.get(i.id) ?? null }), dayId))] };
    }
    case "duplicate":
      needOwn();
      return {
        ...state,
        items: [
          ...state.items,
          ...clone(state, own, ctx, (i) => {
            if (i.start === null || i.end === null) return {};
            const len = i.end - i.start;
            return i.end + len <= DAY_MIN ? { start: i.end, end: i.end + len } : {};
          }),
        ],
      };
    case "venue": {
      needOwn();
      const venue = action.venueId;
      if (venue && !allVenues(state).some((v) => v.id === venue)) throw new ScheduleError("Local não encontrado.");
      return patch((i) => ({ ...i, venues: venue ? [venue] : [] }));
    }
    case "category":
      needOwn();
      return patch((i) => ({ ...i, category: text(action.category, 40) || null }));
    case "track": {
      needOwn();
      const t = state.config.tracks.find((x) => x.id === action.trackId && x.source === "manual");
      if (!t) throw new ScheduleError("Cronograma não encontrado.");
      return patch((i) => ({ ...i, trackId: t.id }));
    }
    case "public":
      needOwn();
      return patch((i) => ({ ...i, public: !!action.value }));
    case "status":
      if (!STATUSES.includes(action.status)) throw new ScheduleError("Status inválido.");
      return chosen.reduce((s, e) => setStatus(s, e, action.status), state);
    case "delete":
      needOwn();
      return { ...state, items: state.items.filter((i) => !own.has(i.id)).map((i) => (i.parentId && own.has(i.parentId) ? { ...i, parentId: null } : i)) };
    default:
      throw new ScheduleError("Operação desconhecida.");
  }
}

/** Cópias das escolhidas, mantendo entre si a relação bloco → conteúdo. */
function clone(state: ScheduleState, ids: Set<string>, ctx: OpContext, patch: (i: ScheduleItem) => Partial<ScheduleItem>, dayId?: string): ScheduleItem[] {
  const map = new Map([...ids].map((id) => [id, ctx.newId()]));
  return state.items
    .filter((i) => ids.has(i.id))
    .map((i) => {
      const keep = i.parentId && !map.has(i.parentId) && (dayId === undefined || dayId === i.dayId) ? i.parentId : null;
      return { ...i, seriesId: null, status: "scheduled", statusNote: null, delay: 0, version: 0, ...patch(i), id: map.get(i.id)!, parentId: (i.parentId && map.get(i.parentId)) ?? keep };
    });
}

/* ------------------------------------------------- conflitos e gravação */

export function issuesOf(state: ScheduleState): Issue[] {
  return findIssues(project(state), {
    config: state.config,
    venueNames: new Map(allVenues(state).map((v) => [v.id, v.name])),
    teamNames: new Map(state.teams.map((t) => [t.id, t.name])),
  });
}

/** Conflitos impeditivos que esta mudança criou (os que já existiam não travam). */
export function newBlockers(before: ScheduleState, after: ScheduleState): Issue[] {
  const known = new Set(issuesOf(before).map((i) => i.key));
  return issuesOf(after).filter((i) => isOpenBlock(i) && !known.has(i.key));
}

/** Aceita os conflitos com a justificativa e esquece as exceções já resolvidas. */
export function settleExceptions(state: ScheduleState, accept: Issue[], reason: string | null, ctx: Pick<OpContext, "by" | "now">): ScheduleState {
  const exceptions = { ...state.config.exceptions };
  if (reason) for (const i of accept) exceptions[i.key] = { reason, by: ctx.by, at: ctx.now };
  const live = new Set(issuesOf(state).map((i) => i.key));
  for (const k of Object.keys(exceptions)) if (!live.has(k)) delete exceptions[k];
  return { ...state, config: { ...state.config, exceptions } };
}

export interface LogDraft {
  itemId: string | null;
  action: string;
  title: string;
  changes: LogChanges;
}

export interface StateDiff {
  config: ScheduleConfig | null;
  upserts: ScheduleItem[];
  deletes: string[];
  matches: { id: string; at: number | null; field: string | null }[];
  sessions: { id: string; at: number | null; min: number; roomId: string | null; status: string }[];
  log: LogDraft[];
}

const LOGGED: (keyof ScheduleItem)[] = ["title", "dayId", "start", "end", "venues", "category", "teamIds", "people", "status", "statusNote", "public", "trackId", "parentId", "kind", "description", "notes", "scope", "roundId"];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** O que mudou entre dois estados: linhas a gravar e entradas do histórico. */
export function diffState(before: ScheduleState, after: ScheduleState): StateDiff {
  const old = new Map(before.items.map((i) => [i.id, i]));
  const now = new Set(after.items.map((i) => i.id));
  const upserts = after.items.filter((i) => !same(old.get(i.id), i));
  const deletes = before.items.filter((i) => !now.has(i.id)).map((i) => i.id);
  if (after.items.length > LIMITS.items && after.items.length > before.items.length) throw new ScheduleError(`Limite de ${LIMITS.items} atividades por evento.`);
  const oldM = new Map(before.matches.map((m) => [m.id, m]));
  const oldS = new Map(before.sessions.map((s) => [s.id, s]));

  const log: LogDraft[] = [];
  // Textos longos ficam fora do histórico: registra só que mudaram.
  const brief = (k: keyof ScheduleItem, v: unknown) => (k === "description" || k === "notes" ? (v ? "…" : null) : v);
  for (const i of upserts) {
    const o = old.get(i.id);
    if (!o) {
      log.push({ itemId: i.id, action: "create", title: i.title, changes: { dayId: [null, i.dayId], start: [null, i.start], end: [null, i.end] } });
      continue;
    }
    const changes: LogChanges = {};
    for (const k of LOGGED) if (!same(o[k], i[k])) changes[k] = [brief(k, o[k]), brief(k, i[k])];
    const keys = Object.keys(changes);
    if (keys.length) log.push({ itemId: i.id, action: "status" in changes ? "status" : i.delay > o.delay ? "delay" : "start" in changes || "end" in changes || "dayId" in changes ? "move" : "update", title: i.title, changes });
  }
  for (const id of deletes) {
    const o = old.get(id)!;
    log.push({ itemId: id, action: "delete", title: o.title, changes: { dayId: [o.dayId, null], start: [o.start, null], end: [o.end, null] } });
  }

  const oldEntries = new Map(project(before).filter((e) => e.source !== "item").map((e) => [e.id, e]));
  for (const e of project(after)) {
    const o = e.source === "item" ? null : oldEntries.get(e.id);
    if (!o) continue;
    const changes: LogChanges = {};
    for (const k of ["dayId", "start", "end", "venues", "status"] as const) if (!same(o[k], e[k])) changes[k] = [o[k], e[k]];
    if (Object.keys(changes).length) log.push({ itemId: e.id, action: "status" in changes ? "status" : "move", title: e.title, changes });
  }

  const configChanged = !same(before.config, after.config);
  if (configChanged) {
    const strip = ({ exceptions: _, ...c }: ScheduleConfig) => c;
    if (!same(strip(before.config), strip(after.config))) {
      const changes: LogChanges = {};
      for (const k of ["days", "tracks", "venues", "timezone", "minGap", "matchMin", "flow", "scorersCanUpdate"] as const) if (!same(before.config[k], after.config[k])) changes[k] = [null, null];
      log.push({ itemId: null, action: "config", title: "Configuração do cronograma", changes });
    }
    for (const k of Object.keys(after.config.exceptions))
      if (!before.config.exceptions[k]) log.push({ itemId: null, action: "exception", title: after.config.exceptions[k].reason, changes: { key: [null, k] } });
  }

  return {
    config: configChanged ? after.config : null,
    upserts,
    deletes,
    matches: after.matches.filter((m) => !same(oldM.get(m.id), m)).map((m) => ({ id: m.id, at: m.at, field: m.field })),
    sessions: after.sessions.filter((s) => !same(oldS.get(s.id), s)).map((s) => ({ id: s.id, at: s.at, min: s.min, roomId: s.roomId, status: s.status })),
    log,
  };
}

/* -------------------------------------------------- primeira montagem */

/** Dias sugeridos a partir das partidas e sessões que já têm horário. */
export function suggestDays(sources: { at: number | null; min: number }[], tz: string): { date: string; open: number; close: number }[] {
  const days = new Map<string, { open: number; close: number }>();
  for (const s of sources) {
    if (s.at === null) continue;
    const w = toWall(s.at, tz);
    const d = days.get(w.date) ?? { open: 480, close: 1080 };
    d.open = Math.min(d.open, Math.floor(w.min / 30) * 30);
    d.close = Math.max(d.close, Math.min(DAY_MIN, Math.ceil((w.min + s.min) / 30) * 30));
    days.set(w.date, d);
  }
  return [...days].map(([date, d]) => ({ date, ...d })).sort((a, b) => a.date.localeCompare(b.date));
}
