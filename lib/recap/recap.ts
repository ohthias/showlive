import { formatScore, type ScoreFormat } from "../competition/format";

/**
 * Resumo pós-evento: funções puras que transformam o que ficou registrado em
 * pontos altos e baixos por quesito. Só entra o que foi medido; quesito sem
 * registro aparece como "sem dados", nunca como nota baixa.
 */

export const AREAS = {
  arena: { label: "Desempenho na arena", empty: "Nenhum resultado lançado." },
  ritmo: { label: "Ritmo da competição", empty: "Poucos lançamentos para medir o ritmo." },
  arbitragem: { label: "Arbitragem", empty: "Nenhum resultado lançado." },
  avaliacao: { label: "Avaliação por rubricas", empty: "Nenhuma ficha enviada." },
  cronograma: { label: "Cronograma", empty: "O cronograma não foi usado." },
  chegada: { label: "Credenciamento", empty: "O credenciamento não foi usado." },
  chamados: { label: "Chamados das mesas e salas", empty: "Nenhum chamado registrado." },
  geral: { label: "Estrutura e público", empty: "Só anotações da organização." },
} as const;
export type Area = keyof typeof AREAS;
export const AREA_IDS = Object.keys(AREAS) as Area[];
export const isArea = (v: unknown): v is Area => typeof v === "string" && Object.hasOwn(AREAS, v);

export type NoteKind = "high" | "low" | "next";
export const NOTE_KINDS: Record<NoteKind, string> = { high: "Ponto alto", low: "Ponto baixo", next: "Para o próximo evento" };
export const NOTE_MAX = 400;
export const NOTES_PER_EVENT = 200;

export interface RecapNote {
  id: string;
  area: Area;
  kind: NoteKind;
  text: string;
  by: string;
}

export interface Finding {
  tone: "high" | "low";
  title: string;
  value: string;
  detail?: string;
}
export interface Bar {
  label: string;
  /** 0–100 */
  percent: number;
  detail: string;
}
export interface AreaRecap {
  area: Area;
  hasData: boolean;
  stats: { label: string; value: string }[];
  /** Na ordem de importância: o primeiro de cada tom vai para o quadro geral. */
  findings: Finding[];
  bars?: { title: string; items: Bar[] }[];
}

/* ------------------------------------------------------------ entradas */

export interface RecapInput {
  timezone: string;
  format: ScoreFormat;
  teams: { id: string; name: string }[];
  /** Rodadas da classificação e do mata-mata (desafios extras têm outra unidade e ficam de fora). */
  rounds: { id: string; name: string; qualifying: boolean }[];
  scores: { teamId: string; roundId: string; points: number; at: number; by: string; confirmed: boolean; pending: boolean }[];
  /** Aproveitamento por missão ou item da súmula, já calculado. */
  missions: Bar[];
  matches: RecapMatch[] | null;
  activity: { kind: string; at: number; team?: string; round?: string; points?: number; previous?: number; by?: string; message?: string }[];
  rubrics: { id: string; name: string; criteria: { id: string; label: string }[]; max: number }[];
  sheets: { teamId: string; rubricId: string; percent: number; scores: Record<string, number>; submitted: boolean }[];
  absentSessions: string[];
  schedule: { title: string; status: string; delay: number; note: string | null; isBreak: boolean; from: number | null; to: number | null }[];
  checkins: { name: string; arrivedAt: number | null; people: number | null; pending: string[] }[] | null;
  calls: { caller: string; kind: string; note: string; status: string; createdAt: number; takenAt: number | null }[];
}
export interface RecapMatch {
  number: number;
  at: number | null;
  /** Hora do primeiro lançamento do resultado. */
  doneAt: number | null;
  final: boolean;
  confirmed: boolean;
  by: string;
  red: { teams: string[]; score: number; penalty: number } | null;
  blue: { teams: string[]; score: number; penalty: number } | null;
  noshow: string[];
  dq: string[];
}

export interface TimelineDay {
  label: string;
  buckets: { from: string; count: number }[];
}
export interface Recap {
  areas: AreaRecap[];
  timeline: TimelineDay[];
  /** Duração entre o primeiro e o último resultado, dia a dia. */
  period: string | null;
}

/* ------------------------------------------------------------- ajudas */

const MIN = 60_000;
const BUCKET = 30;
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const pct = (v: number) => `${n1(v)}%`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const span = (min: number) => {
  const m = Math.round(min);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;
};
/** "Alfa, Beta e mais 3" */
export const names = (list: string[], max = 4) => {
  const l = [...new Set(list)];
  if (l.length > max) return `${l.slice(0, max).join(", ")} e mais ${l.length - max}`;
  return l.length < 2 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`;
};

/** Extremo de uma lista já ordenada; empates aparecem juntos em vez de sortear um. */
function edge(items: Bar[], which: "top" | "bottom", many: string, tiedDetail?: (percent: number) => string): { value: string; detail: string } {
  const ref = which === "top" ? items[0] : items.at(-1)!;
  const tied = items.filter((x) => Math.abs(x.percent - ref.percent) < 0.005);
  return tied.length === 1 ? { value: ref.label, detail: ref.detail } : { value: `${tied.length} ${many} empatados`.replace("missões empatados", "missões empatadas"), detail: `${names(tied.map((t) => t.label))}. ${tiedDetail ? tiedDetail(ref.percent) : ref.detail}` };
}

export function clock(tz: string) {
  const time = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const day = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit" });
  const hm = (ms: number) => time.format(ms);
  const minutes = (ms: number) => {
    const [h, m] = hm(ms).split(":").map(Number);
    return h * 60 + m;
  };
  return { hm, day: (ms: number) => day.format(ms), minutes };
}
type Clock = ReturnType<typeof clock>;
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Lançamentos a cada meia hora, um grupo por dia, com os intervalos vazios no meio. */
export function buckets(times: number[], c: Clock): TimelineDay[] {
  const days = new Map<string, Map<number, number>>();
  for (const t of [...times].sort((a, b) => a - b)) {
    const d = days.get(c.day(t)) ?? new Map<number, number>();
    const b = Math.floor(c.minutes(t) / BUCKET) * BUCKET;
    days.set(c.day(t), d.set(b, (d.get(b) ?? 0) + 1));
  }
  return [...days].map(([label, d]) => {
    const from = Math.min(...d.keys());
    const to = Math.max(...d.keys());
    return { label, buckets: Array.from({ length: (to - from) / BUCKET + 1 }, (_, i) => ({ from: hhmm(from + i * BUCKET), count: d.get(from + i * BUCKET) ?? 0 })) };
  });
}

const endOf = (from: string) => {
  const [h, m] = from.split(":").map(Number);
  return hhmm(h * 60 + m + BUCKET);
};

/** Maior espera entre dois lançamentos do mesmo dia, já sem as pausas programadas. */
export function longestGap(times: number[], breaks: { from: number; to: number }[], c: Clock) {
  const s = [...times].sort((a, b) => a - b);
  // Pausas que se sobrepõem contam uma vez só.
  const merged: { from: number; to: number }[] = [];
  for (const b of [...breaks].sort((x, y) => x.from - y.from)) {
    const last = merged.at(-1);
    if (last && b.from <= last.to) last.to = Math.max(last.to, b.to);
    else merged.push({ ...b });
  }
  let best: { from: number; to: number; min: number; paused: boolean } | null = null;
  for (let i = 1; i < s.length; i++) {
    const [from, to] = [s[i - 1], s[i]];
    if (c.day(from) !== c.day(to)) continue;
    const off = merged.reduce((a, b) => a + Math.max(0, Math.min(to, b.to) - Math.max(from, b.from)), 0);
    const min = (to - from - off) / MIN;
    if (!best || min > best.min) best = { from, to, min, paused: off > 0 };
  }
  return best;
}

/* ------------------------------------------------------------ quesitos */

function arena(i: RecapInput): AreaRecap {
  const out: AreaRecap = { area: "arena", hasData: false, stats: [], findings: [] };
  const high = (title: string, value: string, detail?: string) => out.findings.push({ tone: "high", title, value, detail });
  const low = (title: string, value: string, detail?: string) => out.findings.push({ tone: "low", title, value, detail });
  const fmt = (v: number) => formatScore(Math.round(v * 100) / 100, i.format);
  const teamName = new Map(i.teams.map((t) => [t.id, t.name]));

  if (i.matches) {
    const done = i.matches.filter((m) => m.final && m.red);
    out.hasData = done.length > 0;
    if (!done.length) return out;
    const sides = done.flatMap((m) => [m.red!, ...(m.blue ? [m.blue] : [])].map((s) => ({ ...s, q: `Q${m.number}` })));
    const sorted = [...sides].sort((a, b) => b.score - a.score);
    out.stats.push({ label: "Partidas com resultado", value: `${done.length}/${i.matches.length}` }, { label: "Média por aliança", value: fmt(avg(sides.map((s) => s.score))) });
    high("Maior placar", fmt(sorted[0].score), `${names(sorted[0].teams)}, na ${sorted[0].q}`);
    const versus = done.filter((m) => m.blue).map((m) => ({ q: `Q${m.number}`, gap: Math.abs(m.red!.score - m.blue!.score), m }));
    if (versus.length > 1) {
      const close = [...versus].sort((a, b) => a.gap - b.gap)[0];
      high("Partida mais disputada", close.gap ? `${fmt(close.gap)} de diferença` : "Empate", `${close.q}: ${fmt(close.m.red!.score)} a ${fmt(close.m.blue!.score)}`);
      const wide = [...versus].sort((a, b) => b.gap - a.gap)[0];
      if (wide.gap > close.gap) low("Partida mais desequilibrada", `${fmt(wide.gap)} de diferença`, `${wide.q}: ${fmt(wide.m.red!.score)} a ${fmt(wide.m.blue!.score)}`);
    }
    const out_ = done.flatMap((m) => m.noshow);
    if (out_.length) out.findings.unshift({ tone: "low", title: "Equipes que não apareceram na partida", value: plural(out_.length, "ausência", "ausências"), detail: names(out_) });
    const dq = done.flatMap((m) => m.dq);
    if (dq.length) low("Desclassificações em partidas", String(dq.length), names(dq));
    const pen = [...sides].sort((a, b) => b.penalty - a.penalty)[0];
    if (pen.penalty > 0) low("Aliança mais penalizada", fmt(pen.penalty), `${names(pen.teams)}, na ${pen.q}`);
    const worst = sorted.at(-1)!;
    if (worst.score < sorted[0].score) low("Menor placar", fmt(worst.score), `${names(worst.teams)}, na ${worst.q}`);
    const left = i.matches.length - done.length;
    if (left) low("Partidas sem resultado final", String(left));
  } else {
    const roundName = new Map(i.rounds.map((r) => [r.id, r.name]));
    const list = i.scores.filter((s) => !s.pending && roundName.has(s.roundId) && teamName.has(s.teamId));
    out.hasData = list.length > 0;
    if (!list.length) return out;
    const sign = i.format.direction === "lower" ? -1 : 1;
    const sorted = [...list].sort((a, b) => (b.points - a.points) * sign);
    const who = (s: (typeof list)[number]) => `${teamName.get(s.teamId)}, em ${roundName.get(s.roundId)}`;
    const quals = i.rounds.filter((r) => r.qualifying);
    out.stats.push({ label: "Notas lançadas", value: String(list.length) }, { label: "Média geral", value: fmt(avg(list.map((s) => s.points))) });
    high(sign > 0 ? "Maior nota" : "Melhor resultado", fmt(sorted[0].points), who(sorted[0]));

    // Evolução: da primeira para a última rodada classificatória de cada equipe.
    const evo = i.teams.flatMap((t) => {
      const mine = quals.map((r) => list.find((s) => s.teamId === t.id && s.roundId === r.id)).filter((s) => s !== undefined);
      return mine.length > 1 ? [{ name: t.name, delta: (mine.at(-1)!.points - mine[0].points) * sign, from: mine[0].points, to: mine.at(-1)!.points }] : [];
    });
    const up = [...evo].sort((a, b) => b.delta - a.delta)[0];
    if (up?.delta > 0) high("Maior evolução", up.name, `De ${fmt(up.from)} para ${fmt(up.to)}, da primeira para a última rodada`);
    const grew = evo.filter((e) => e.delta > 0).length;
    if (evo.length > 2) (grew * 2 >= evo.length ? high : low)("Equipes que melhoraram ao longo das rodadas", `${grew} de ${evo.length}`);

    const perRound = i.rounds.map((r) => ({ r, pts: list.filter((s) => s.roundId === r.id).map((s) => s.points) })).filter((x) => x.pts.length > 1);
    const byAvg = perRound.filter((x) => x.r.qualifying).map((x) => ({ name: x.r.name, avg: avg(x.pts), n: x.pts.length })).sort((a, b) => (b.avg - a.avg) * sign);
    const missing = quals.length * i.teams.length - list.filter((s) => quals.some((r) => r.id === s.roundId)).length;
    if (missing > 0) low("Notas da classificação que faltaram", `${missing} de ${quals.length * i.teams.length}`, names(i.teams.filter((t) => quals.some((r) => !list.some((s) => s.teamId === t.id && s.roundId === r.id))).map((t) => t.name)));
    if (byAvg.length > 1 && byAvg[0].avg !== byAvg.at(-1)!.avg) {
      high("Rodada com a melhor média", byAvg[0].name, `Média de ${fmt(byAvg[0].avg)} em ${plural(byAvg[0].n, "nota", "notas")}`);
      const b = byAvg.at(-1)!;
      low("Rodada com a pior média", b.name, `Média de ${fmt(b.avg)} em ${plural(b.n, "nota", "notas")}`);
    }
    const zeros = sign > 0 ? list.filter((s) => s.points <= 0) : [];
    if (zeros.length) low("Rodadas zeradas", String(zeros.length), names(zeros.map((s) => teamName.get(s.teamId)!)));
    const down = [...evo].sort((a, b) => a.delta - b.delta)[0];
    if (down?.delta < 0) low("Maior queda", down.name, `De ${fmt(down.from)} para ${fmt(down.to)}, da primeira para a última rodada`);
    const last = sorted.at(-1)!;
    if (last.points !== sorted[0].points) low(sign > 0 ? "Menor nota" : "Pior resultado", fmt(last.points), who(last));
  }

  if (i.missions.length > 1) {
    const m = [...i.missions].sort((a, b) => b.percent - a.percent);
    if (m[0].percent > m.at(-1)!.percent) {
      const [t, b] = [edge(m, "top", "missões"), edge(m, "bottom", "missões")];
      high("Missão mais cumprida", t.value, t.detail);
      low("Missão que mais travou as equipes", b.value, b.detail);
    }
    out.bars = [{ title: "Quantas vezes cada missão pontuou", items: m }];
  }
  return out;
}

function submissions(i: RecapInput) {
  return i.matches ? i.matches.flatMap((m) => m.doneAt ?? []) : i.scores.map((s) => s.at);
}

function rhythm(i: RecapInput, c: Clock, days: TimelineDay[]): AreaRecap {
  const times = submissions(i);
  // Tudo lançado de uma vez (nota passada a limpo depois) não mede ritmo.
  const wide = times.length > 2 && Math.max(...times) - Math.min(...times) >= BUCKET * MIN;
  const out: AreaRecap = { area: "ritmo", hasData: wide, stats: [], findings: [] };
  if (!out.hasData) return out;
  const many = days.length > 1;
  const when = (d: string, h: string) => (many ? `${d}, ${h}` : h);
  const all = days.flatMap((d) => d.buckets.map((b) => ({ ...b, day: d.label })));
  const peak = [...all].sort((a, b) => b.count - a.count)[0];
  out.stats.push({ label: "Resultados por hora, em média", value: n1(times.length / (all.filter((b) => b.count).length / 2)) });
  const tops = all.filter((b) => b.count === peak.count);
  out.findings.push({
    tone: "high",
    title: tops.length > 1 ? "Horários de pico" : "Horário de pico",
    value: tops.length > 1 ? names(tops.map((b) => when(b.day, b.from)), 3) : when(peak.day, `${peak.from} às ${endOf(peak.from)}`),
    detail: `${plural(peak.count, "resultado lançado", "resultados lançados")} em ${tops.length > 1 ? "cada meia hora" : "meia hora"}`,
  });

  const gap = longestGap(times, i.schedule.flatMap((s) => (s.isBreak && s.from !== null && s.to !== null && s.status !== "cancelled" ? [{ from: s.from, to: s.to }] : [])), c);
  if (gap && gap.min >= 30)
    out.findings.push({ tone: "low", title: "Maior tempo parado", value: span(gap.min), detail: `Sem resultados entre ${when(c.day(gap.from), c.hm(gap.from))} e ${c.hm(gap.to)}${gap.paused ? ", já sem contar as pausas programadas" : ""}` });
  else if (gap) out.findings.push({ tone: "high", title: "Competição sem grandes paradas", value: `No máximo ${span(gap.min)}`, detail: "Maior espera entre dois resultados" });

  const late = (i.matches ?? []).filter((m) => m.at !== null && m.doneAt !== null).map((m) => ({ q: `Q${m.number}`, min: (m.doneAt! - m.at!) / MIN }));
  if (late.length) {
    const mean = avg(late.map((l) => Math.max(0, l.min)));
    out.stats.push({ label: "Do horário marcado ao resultado", value: span(mean) });
    const worst = [...late].sort((a, b) => b.min - a.min)[0];
    if (mean <= 15) out.findings.push({ tone: "high", title: "Partidas perto do horário", value: span(mean), detail: "Média entre o horário marcado e o resultado lançado" });
    if (worst.min > 15) out.findings.push({ tone: "low", title: "Partida mais atrasada", value: worst.q, detail: `Resultado saiu ${span(worst.min)} depois do horário marcado` });
  }
  return out;
}

function refereeing(i: RecapInput): AreaRecap {
  const total = i.matches ? i.matches.filter((m) => m.red).length : i.scores.length;
  const out: AreaRecap = { area: "arbitragem", hasData: total > 0, stats: [], findings: [] };
  if (!total) return out;
  const fmt = (v: number) => formatScore(v, i.format);
  const edits = i.activity.filter((a) => a.kind === "score_edit" || (a.kind === "match" && a.message?.startsWith("Resultado revisado")));
  const voids = i.activity.filter((a) => a.kind === "score_void" || (a.kind === "message" && /será repetida$/.test(a.message ?? "")));
  const rejected = i.activity.filter((a) => a.kind === "score_rejected");
  const fixes = edits.length + voids.length + rejected.length;
  const share = (fixes / (total + voids.length + rejected.length)) * 100;
  out.stats.push({ label: "Resultados corrigidos", value: String(edits.length) }, { label: "Anulados ou recusados", value: String(voids.length + rejected.length) });
  if (total >= 10 && share <= 3) out.findings.push({ tone: "high", title: fixes ? "Pouquíssimas correções" : "Nenhuma correção", value: fixes ? pct(share) : `0 em ${total}`, detail: "Resultados corrigidos, anulados ou recusados" });
  else if (fixes) out.findings.push({ tone: "low", title: "Resultados que precisaram de correção", value: `${fixes} (${pct(share)})`, detail: [[edits.length, "corrigido", "corrigidos"], [voids.length, "anulado", "anulados"], [rejected.length, "recusado", "recusados"]].filter(([n]) => n).map(([n, one, many]) => plural(n as number, one as string, many as string)).join(", ") });
  const big = edits.filter((e) => e.points !== undefined && e.previous !== undefined && e.points !== e.previous).sort((a, b) => Math.abs(b.points! - b.previous!) - Math.abs(a.points! - a.previous!))[0];
  if (big) out.findings.push({ tone: "low", title: "Maior correção de nota", value: `${fmt(big.previous!)} → ${fmt(big.points!)}`, detail: [big.team, big.round].filter(Boolean).join(", ") });

  const rows = i.matches ? i.matches.filter((m) => m.red) : i.scores;
  const confirmed = (rows.filter((r) => r.confirmed).length / rows.length) * 100;
  if (confirmed > 0) {
    out.stats.push({ label: "Súmulas conferidas pela equipe", value: pct(confirmed) });
    if (confirmed >= 90) out.findings.push({ tone: "high", title: "Equipes conferiram as súmulas", value: pct(confirmed) });
    else if (confirmed < 70) out.findings.push({ tone: "low", title: "Súmulas sem conferência da equipe", value: pct(100 - confirmed) });
  }
  const waiting = i.matches ? i.matches.filter((m) => m.red && !m.final).length : i.scores.filter((s) => s.pending).length;
  if (waiting) out.findings.unshift({ tone: "low", title: "Resultados sem aprovação", value: String(waiting), detail: "Não entraram na classificação" });

  const tables = new Map<string, number>();
  for (const r of rows) {
    const t = r.by.split(" · ")[0] || "Organização";
    tables.set(t, (tables.get(t) ?? 0) + 1);
  }
  const t = [...tables].sort((a, b) => b[1] - a[1]);
  if (t.length > 1) {
    out.findings.push({ tone: "high", title: "Mesa com mais lançamentos", value: t[0][0], detail: `${t[0][1]} de ${rows.length} resultados` });
    out.bars = [{ title: "Resultados por mesa", items: t.map(([label, n]) => ({ label, percent: (n / rows.length) * 100, detail: plural(n, "resultado", "resultados") })) }];
  }
  return out;
}

function judging(i: RecapInput): AreaRecap {
  const sent = i.sheets.filter((s) => s.submitted);
  const out: AreaRecap = { area: "avaliacao", hasData: sent.length > 0, stats: [], findings: [] };
  if (!sent.length) return out;
  const team = new Map(i.teams.map((t) => [t.id, t.name]));
  const rubric = new Map(i.rubrics.map((r) => [r.id, r]));
  const done = new Set(sent.map((s) => `${s.teamId}|${s.rubricId}`));
  const expected = i.teams.length * i.rubrics.length;
  out.stats.push({ label: "Fichas recebidas", value: `${done.size}/${expected}` }, { label: "Média geral", value: pct(avg(sent.map((s) => s.percent))) });

  const best = [...sent].sort((a, b) => b.percent - a.percent)[0];
  out.findings.push({ tone: "high", title: "Melhor ficha", value: pct(best.percent), detail: `${team.get(best.teamId) ?? "Equipe"}, em ${rubric.get(best.rubricId)?.name ?? "rubrica"}` });
  if (done.size >= expected && expected) out.findings.push({ tone: "high", title: "Todas as equipes avaliadas em todas as rubricas", value: `${done.size} fichas` });

  const crit = i.rubrics
    .flatMap((r) => {
      const mine = sent.filter((s) => s.rubricId === r.id);
      return r.criteria.flatMap((c) => {
        const v = mine.map((s) => s.scores[c.id]).filter((x): x is number => typeof x === "number");
        return v.length && r.max > 0 ? [{ label: c.label, percent: (avg(v) / r.max) * 100, detail: `Média ${n1(avg(v))} de ${r.max}, em ${r.name}` }] : [];
      });
    })
    .sort((a, b) => b.percent - a.percent);
  // Critérios de rubricas diferentes podem ter escalas diferentes.
  const ofMax = (p: number) => `Média de ${pct(p)} do nível máximo`;
  const missing = expected - done.size;
  if (missing > 0) {
    const who = i.teams.filter((t) => i.rubrics.some((r) => !done.has(`${t.id}|${r.id}`))).map((t) => t.name);
    out.findings.push({ tone: "low", title: "Fichas que faltaram", value: `${missing} de ${expected}`, detail: names(who) });
  }
  if (i.absentSessions.length) out.findings.push({ tone: "low", title: "Ausentes na avaliação", value: plural(i.absentSessions.length, "equipe", "equipes"), detail: names(i.absentSessions) });
  if (crit.length > 1 && crit[0].percent > crit.at(-1)!.percent) {
    out.findings.push({ tone: "high", title: "Critério mais forte", ...edge(crit, "top", "critérios", ofMax) });
    out.findings.push({ tone: "low", title: "Critério mais fraco", ...edge(crit, "bottom", "critérios", ofMax) });
    out.bars = [{ title: "Média por critério", items: crit }];
  }
  return out;
}

function schedule(i: RecapInput): AreaRecap {
  const list = i.schedule;
  const out: AreaRecap = { area: "cronograma", hasData: list.length > 0, stats: [], findings: [] };
  if (!list.length) return out;
  const late = list.filter((s) => s.delay > 0).sort((a, b) => b.delay - a.delay);
  const dropped = list.filter((s) => s.status === "cancelled" || s.status === "suspended");
  const onTime = ((list.length - new Set([...late, ...dropped]).size) / list.length) * 100;
  out.stats.push({ label: "Atividades e pausas", value: String(list.length) }, { label: "Sem atraso nem cancelamento", value: pct(onTime) });
  if (!late.length && !dropped.length) out.findings.push({ tone: "high", title: "Nenhum atraso ou cancelamento registrado", value: plural(list.length, "atividade", "atividades") });
  else if (onTime >= 80) out.findings.push({ tone: "high", title: "Programação mantida", value: pct(onTime), detail: "Atividades sem atraso nem cancelamento registrado" });
  if (late.length) {
    out.findings.push({ tone: "low", title: "Maior atraso", value: span(late[0].delay), detail: [late[0].title, late[0].note].filter(Boolean).join(": ") });
    if (late.length > 1) out.findings.push({ tone: "low", title: "Atividades atrasadas", value: String(late.length), detail: names(late.map((l) => l.title)) });
  }
  if (dropped.length) out.findings.push({ tone: "low", title: "Canceladas ou suspensas", value: String(dropped.length), detail: names(dropped.map((d) => (d.note ? `${d.title} (${d.note})` : d.title))) });
  return out;
}

function arrival(i: RecapInput, c: Clock): AreaRecap {
  const list = i.checkins ?? [];
  const came = list.filter((t) => t.arrivedAt !== null).sort((a, b) => a.arrivedAt! - b.arrivedAt!);
  const out: AreaRecap = { area: "chegada", hasData: came.length > 0, stats: [], findings: [] };
  if (!came.length) return out;
  const people = came.reduce((a, t) => a + (t.people ?? 0), 0);
  out.stats.push({ label: "Equipes presentes", value: `${came.length}/${list.length}` });
  if (people) out.stats.push({ label: "Pessoas registradas", value: people.toLocaleString("pt-BR") });
  const missing = list.filter((t) => t.arrivedAt === null);
  if (!missing.length) out.findings.push({ tone: "high", title: "Todas as equipes compareceram", value: `${came.length} de ${list.length}` });
  else {
    const share = (came.length / list.length) * 100;
    if (share >= 90) out.findings.push({ tone: "high", title: "Presença das equipes", value: pct(share) });
    out.findings.push({ tone: "low", title: "Equipes que não chegaram", value: `${missing.length} de ${list.length}`, detail: names(missing.map((t) => t.name)) });
  }
  if (came.length > 3) {
    const peak = buckets(came.map((t) => t.arrivedAt!), c).flatMap((d) => d.buckets).sort((a, b) => b.count - a.count)[0];
    out.findings.push({ tone: "high", title: "Pico de chegada", value: `${peak.from} às ${endOf(peak.from)}`, detail: plural(peak.count, "equipe", "equipes") });
    out.stats.push({ label: "Última chegada", value: c.hm(came.at(-1)!.arrivedAt!) });
  }
  const open = came.filter((t) => t.pending.length);
  if (open.length) out.findings.push({ tone: "low", title: "Chegaram e ficaram com pendência", value: plural(open.length, "equipe", "equipes"), detail: names(open.map((t) => `${t.name} (${t.pending.join(", ").toLowerCase()})`), 3) });
  else out.findings.push({ tone: "high", title: "Nenhuma pendência na chegada", value: plural(came.length, "equipe conferida", "equipes conferidas") });
  return out;
}

function help(i: RecapInput, c: Clock): AreaRecap {
  const list = i.calls.filter((x) => x.status !== "cancelled");
  const out: AreaRecap = { area: "chamados", hasData: list.length > 0, stats: [], findings: [] };
  if (!list.length) return out;
  const waits = list.filter((x) => x.takenAt !== null).map((x) => ({ x, min: (x.takenAt! - x.createdAt) / MIN })).sort((a, b) => b.min - a.min);
  out.stats.push({ label: "Chamados", value: String(list.length) });
  const about = (x: (typeof list)[number]) => [`${x.caller}, às ${c.hm(x.createdAt)}`, x.note || x.kind].join(": ");
  const wait = (min: number) => (min < 1 ? "menos de 1 min" : span(min));
  const open = list.filter((x) => x.status === "open");
  if (open.length) out.findings.push({ tone: "low", title: "Chamados sem atendimento", value: String(open.length), detail: names(open.map(about), 2) });
  if (waits.length) {
    const mean = avg(waits.map((w) => w.min));
    out.stats.push({ label: "Espera média", value: wait(mean) });
    if (mean <= 5) out.findings.push({ tone: "high", title: "Atendimento rápido", value: wait(mean), detail: "Espera média até alguém assumir o chamado" });
    else out.findings.push({ tone: "low", title: "Atendimento demorado", value: wait(mean), detail: "Espera média até alguém assumir o chamado" });
    if (waits[0].min > 5) out.findings.push({ tone: "low", title: "Maior espera", value: wait(waits[0].min), detail: about(waits[0].x) });
  }
  const top = (key: (x: (typeof list)[number]) => string) => {
    const m = new Map<string, number>();
    for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const kinds = top((x) => x.kind);
  if (kinds[0][1] > 1) out.findings.push({ tone: "low", title: "Motivo mais frequente", value: kinds[0][0], detail: `${kinds[0][1]} de ${list.length} chamados` });
  const callers = top((x) => x.caller.split(" · ")[0]);
  if (callers.length > 1 && callers[0][1] > 2) out.findings.push({ tone: "low", title: "Quem mais precisou de ajuda", value: callers[0][0], detail: plural(callers[0][1], "chamado", "chamados") });
  if (kinds.length > 1) out.bars = [{ title: "Motivos dos chamados", items: kinds.map(([label, n]) => ({ label, percent: (n / list.length) * 100, detail: plural(n, "chamado", "chamados") })) }];
  return out;
}

export function buildRecap(i: RecapInput): Recap {
  const c = clock(i.timezone);
  const times = submissions(i).sort((a, b) => a - b);
  const timeline = buckets(times, c);
  return {
    areas: [arena(i), rhythm(i, c, timeline), refereeing(i), judging(i), schedule(i), arrival(i, c), help(i, c), { area: "geral", hasData: false, stats: [], findings: [] }],
    timeline,
    period: times.length ? (timeline.length > 1 ? `${timeline[0].label} a ${timeline.at(-1)!.label}` : `${timeline[0].label}, das ${c.hm(times[0])} às ${c.hm(times.at(-1)!)}`) : null,
  };
}

/** Texto simples, para colar em e-mail ou mensagem. */
export function recapText(title: string, recap: Recap, notes: RecapNote[]) {
  const line = (f: Finding) => `- ${f.title}: ${f.value}${f.detail ? ` (${f.detail})` : ""}`;
  const parts = [title, ...(recap.period ? [recap.period] : [])];
  for (const a of recap.areas) {
    const mine = notes.filter((n) => n.area === a.area);
    const of = (tone: "high" | "low") => [...a.findings.filter((f) => f.tone === tone).map(line), ...mine.filter((n) => n.kind === tone).map((n) => `- ${n.text}`)];
    const [h, l] = [of("high"), of("low")];
    if (!h.length && !l.length) continue;
    parts.push("", AREAS[a.area].label.toUpperCase());
    if (h.length) parts.push("Pontos altos", ...h);
    if (l.length) parts.push("Pontos baixos", ...l);
  }
  const next = notes.filter((n) => n.kind === "next");
  if (next.length) parts.push("", "PARA O PRÓXIMO EVENTO", ...next.map((n) => `- ${n.text}`));
  return parts.join("\n");
}
