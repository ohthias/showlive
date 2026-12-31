import { breakAffects, byTime, range, timed } from "./schedule";
import { hhmm } from "./time";
import type { Entry, Issue, IssueRule, ScheduleConfig, Severity } from "./types";

/**
 * Conferência da programação. "block" impede salvar sem justificativa;
 * "warn" e "info" só avisam. A chave do conflito não tem o horário: a mesma
 * dupla continua justificada se as duas forem empurradas juntas.
 */

export interface IssueContext {
  config: ScheduleConfig;
  venueNames: Map<string, string>;
  teamNames: Map<string, string>;
}

const list = (names: string[]) => (names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} e mais ${names.length - 2}`);
type Timed = Entry & { dayId: string; start: number; end: number };

/** Pares que se sobrepõem numa lista ordenada por início. */
function* overlaps(sorted: Timed[]): Generator<[Timed, Timed]> {
  const open: Timed[] = [];
  for (const e of sorted) {
    for (let i = open.length - 1; i >= 0; i--) if (open[i].end <= e.start) open.splice(i, 1);
    for (const o of open) yield [o, e];
    open.push(e);
  }
}

export function findIssues(entries: Entry[], ctx: IssueContext): Issue[] {
  const { config, venueNames, teamNames } = ctx;
  const out: Issue[] = [];
  const add = (rule: IssueRule, severity: Severity, ids: string[], dayId: string | null, message: string) => {
    const key = `${rule}:${[...ids].sort().join("+")}`;
    out.push({ key, rule, severity, message, ids, dayId, excused: config.exceptions[key] });
  };

  const active = entries.filter((e) => e.status !== "cancelled");
  const byId = new Map(active.map((e) => [e.id, e]));
  const days = new Map(config.days.map((d) => [d.id, d]));

  /* ---- uma linha por vez ---- */
  for (const e of active) {
    if (!timed(e)) {
      if (e.type === "block" && e.dayId) continue; // bloco sem horário só agrupa
      if (e.source !== "item" && e.start !== null) add("outside_days", "warn", [e.id], null, `“${e.title}” está marcada numa data que não é um dia do evento.`);
      else add("no_time", "warn", [e.id], e.dayId, `“${e.title}” está sem ${e.dayId ? "horário" : "dia"}.`);
      continue;
    }
    const missing = e.venues.filter((v) => !venueNames.has(v));
    if (missing.length) add("unknown_venue", "warn", [e.id], e.dayId, `“${e.title}” usa um local que não existe mais.`);
    if (e.type === "activity" && !e.venues.length) add("no_venue", "info", [e.id], e.dayId, `“${e.title}” está sem local.`);

    const day = days.get(e.dayId);
    if (day) {
      if (e.end > day.close) add("outside_hours", "block", [e.id], e.dayId, `“${e.title}” termina às ${hhmm(e.end)}, depois do encerramento (${hhmm(day.close)}).`);
      else if (e.start < day.open) add("outside_hours", "block", [e.id], e.dayId, `“${e.title}” começa às ${hhmm(e.start)}, antes da abertura (${hhmm(day.open)}).`);
      else if (e.type === "activity" && e.kind !== "checkin" && e.kind !== "setup" && e.start < day.start)
        add("before_start", "info", [e.id], e.dayId, `“${e.title}” começa antes do início das atividades (${hhmm(day.start)}).`);
    }
    const parent = e.parentId ? byId.get(e.parentId) : null;
    if (parent && (parent.dayId !== e.dayId || (timed(parent) && (e.start < parent.start || e.end > parent.end))))
      add("outside_block", "warn", [e.id, parent.id], e.dayId, `“${e.title}” (${range(e)}) está fora do bloco “${parent.title}” (${range(parent)}).`);
  }

  /* ---- comparações dentro de cada dia ---- */
  const perDay = new Map<string, Timed[]>();
  for (const e of active) if (timed(e) && e.type !== "block") perDay.set(e.dayId, [...(perDay.get(e.dayId) ?? []), e]);

  for (const [dayId, all] of perDay) {
    all.sort(byTime);
    const breaks = all.filter((e) => e.type === "break");
    const acts = all.filter((e) => e.type === "activity");

    for (const b of breaks)
      for (const a of acts) {
        if (a.start >= b.end) break;
        if (a.end > b.start && breakAffects(b, a))
          add("break_overlap", "block", [a.id, b.id], dayId, `“${a.title}” (${range(a)}) acontece durante “${b.title}” (${range(b)}).`);
      }

    const group = (keys: (e: Timed) => string[], src: Timed[]) => {
      const m = new Map<string, Timed[]>();
      for (const e of src) for (const k of new Set(keys(e))) m.set(k, [...(m.get(k) ?? []), e]);
      return m;
    };
    /** Junta tudo o que a mesma dupla tem em comum num aviso só. */
    const collect = (groups: Map<string, Timed[]>, pairs: (l: Timed[]) => Iterable<[Timed, Timed]>) => {
      const m = new Map<string, { a: Timed; b: Timed; shared: string[] }>();
      for (const [k, l] of groups)
        for (const [a, b] of pairs(l)) {
          const key = `${a.id}+${b.id}`;
          const hit = m.get(key);
          if (hit) hit.shared.push(k);
          else m.set(key, { a, b, shared: [k] });
        }
      return m.values();
    };

    for (const { a, b, shared } of collect(group((e) => e.venues, all), overlaps)) {
      // Pausa × atividade no mesmo local já aparece como "durante uma pausa".
      const pause = a.type === "break" ? a : b.type === "break" ? b : null;
      if (pause && a.type !== b.type && breakAffects(pause, pause === a ? b : a)) continue;
      const names = list(shared.map((v) => venueNames.get(v) ?? "Local removido"));
      add("venue_overlap", "block", [a.id, b.id], dayId, `${names}: “${a.title}” (${range(a)}) e “${b.title}” (${range(b)}) ao mesmo tempo.`);
    }

    const byTeam = group((e) => e.teamIds.filter((t) => teamNames.has(t)), acts);
    for (const { a, b, shared } of collect(byTeam, overlaps))
      add("team_overlap", "block", [a.id, b.id], dayId, `${list(shared.map((t) => teamNames.get(t)!))} em “${a.title}” (${range(a)}) e “${b.title}” (${range(b)}).`);

    if (config.minGap > 0) {
      const tight = function* (l: Timed[]): Generator<[Timed, Timed]> {
        for (let i = 1; i < l.length; i++) {
          const gap = l[i].start - l[i - 1].end;
          if (gap >= 0 && gap < config.minGap) yield [l[i - 1], l[i]];
        }
      };
      for (const { a, b, shared } of collect(byTeam, tight))
        add("short_gap", "warn", [a.id, b.id], dayId, `${list(shared.map((t) => teamNames.get(t)!))}: só ${b.start - a.end} min entre “${a.title}” e “${b.title}”.`);
    }

    const personName = new Map<string, string>();
    const byPerson = group(
      (e) =>
        e.people.map((p) => {
          const k = p.id ?? p.name.trim().toLowerCase();
          personName.set(k, p.name);
          return k;
        }),
      all,
    );
    for (const { a, b, shared } of collect(byPerson, overlaps))
      add("person_overlap", "warn", [a.id, b.id], dayId, `${list(shared.map((p) => personName.get(p)!))} responde por “${a.title}” e “${b.title}” no mesmo horário.`);
  }

  const order: Record<Severity, number> = { block: 0, warn: 1, info: 2 };
  return out.sort((x, y) => order[x.severity] - order[y.severity]);
}

export const isOpenBlock = (i: Issue) => i.severity === "block" && !i.excused;
