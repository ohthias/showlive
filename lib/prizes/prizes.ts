import type { AwardSource, Ranked } from "@/lib/awards/suggest";

/**
 * Gestão de prêmios (puro): critério, elegibilidade e decisão. O sistema
 * aponta quem cumpre as regras; quem escolhe a vencedora é a organização.
 */
export interface PrizeRules {
  /** Chegou ao evento (credenciamento). */
  arrived: boolean;
  /** Mínimo de rodadas com nota, ou partidas jogadas. 0 = não exige. */
  minPlayed: number;
  /** Tem ficha de avaliação enviada. */
  evaluated: boolean;
  /** Sem advertência registrada em Conduta. */
  noWarning: boolean;
  /** Não acumula com outro prêmio que também não acumula. */
  exclusive: boolean;
}
export interface PrizeConfig {
  title: string;
  /** Para que é o prêmio. Pode aparecer na página do evento. */
  description: string;
  /** Como o júri decide. Só a organização vê. */
  criteria: string;
  /** Resultado que classifica as equipes; null = o júri decide. */
  source: string | null;
  places: 1 | 3;
  rules: PrizeRules;
  /** Retiradas à mão, com o motivo. */
  excluded: { teamId: string; reason: string }[];
  /** Indicadas pelo júri, com a justificativa. */
  nominees: { teamId: string; note: string }[];
}
export interface PrizeWinner {
  place: 1 | 2 | 3;
  teamId: string;
}
export interface Prize {
  id: string;
  config: PrizeConfig;
  winners: PrizeWinner[];
  decided: boolean;
  reason: string;
  decidedBy: string | null;
  decidedAt: number | null;
  version: number;
}
export const PRIZE_LIMIT = 40;
export const NO_RULES: PrizeRules = { arrived: false, minPlayed: 0, evaluated: false, noWarning: false, exclusive: false };
export const newPrize = (over: Partial<PrizeConfig> = {}): PrizeConfig => ({
  title: "",
  description: "",
  criteria: "",
  source: null,
  places: 1,
  rules: NO_RULES,
  excluded: [],
  nominees: [],
  ...over,
});

const line = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function sanitizePrize(raw: unknown, teams: Set<string>): PrizeConfig {
  const r = (raw ?? {}) as Partial<PrizeConfig>;
  const rows = <T extends { teamId: string }>(v: unknown, map: (x: Record<string, unknown>) => T): T[] => {
    const seen = new Set<string>();
    return (Array.isArray(v) ? v : []).filter((x) => teams.has(String(x?.teamId)) && !seen.has(x.teamId) && !!seen.add(x.teamId)).map(map);
  };
  const title = line(r.title, 80);
  if (!title) throw new Error("Dê um nome ao prêmio.");
  const min = Math.round(Number(r.rules?.minPlayed));
  return {
    title,
    description: line(r.description, 200),
    criteria: String(r.criteria ?? "")
      .trim()
      .slice(0, 1500),
    source: typeof r.source === "string" && /^[a-z]+(:[0-9a-z-]{1,40})?$/i.test(r.source) ? r.source : null,
    places: r.places === 3 ? 3 : 1,
    rules: {
      arrived: !!r.rules?.arrived,
      minPlayed: Number.isFinite(min) ? Math.min(20, Math.max(0, min)) : 0,
      evaluated: !!r.rules?.evaluated,
      noWarning: !!r.rules?.noWarning,
      exclusive: !!r.rules?.exclusive,
    },
    excluded: rows(r.excluded, (x) => ({ teamId: String(x.teamId), reason: line(x.reason, 160) })),
    nominees: rows(r.nominees, (x) => ({ teamId: String(x.teamId), note: line(x.note, 240) })),
  };
}

export interface PrizeFacts {
  teams: { id: string; name: string; number: string | null }[];
  /** null = credenciamento não usado: a regra não reprova ninguém e a tela avisa. */
  arrived: string[] | null;
  played: Record<string, number>;
  evaluated: string[];
  warned: string[];
  rankings: Record<string, Ranked[]>;
}
export interface Candidate {
  teamId: string;
  name: string;
  number: string | null;
  rank: number | null;
  /** Resultado da equipe no critério ("385 pts"). */
  value: string;
  nomination: string | null;
  /** Vazio = elegível. */
  blocks: string[];
  /** Outros prêmios já decididos para ela. */
  already: string[];
}

export function candidates(p: Pick<Prize, "id" | "config">, all: Prize[], f: PrizeFacts): Candidate[] {
  const { rules, source } = p.config;
  const arrived = f.arrived && new Set(f.arrived);
  const evaluated = new Set(f.evaluated);
  const warned = new Set(f.warned);
  const excluded = new Map(p.config.excluded.map((x) => [x.teamId, x.reason]));
  const nominees = new Map(p.config.nominees.map((x) => [x.teamId, x.note]));
  const rank = new Map((source ? (f.rankings[source] ?? []) : []).map((r) => [r.teamId, r]));
  const others = all.filter((x) => x.id !== p.id && x.decided);
  return f.teams
    .map((t): Candidate => {
      const won = others.filter((x) => x.winners.some((w) => w.teamId === t.id));
      const clash = rules.exclusive ? won.filter((x) => x.config.rules.exclusive) : [];
      const played = f.played[t.id] ?? 0;
      const r = rank.get(t.id);
      return {
        teamId: t.id,
        name: t.name,
        number: t.number,
        rank: r?.rank ?? null,
        value: r?.note ?? "",
        nomination: nominees.get(t.id) ?? null,
        already: won.map((x) => x.config.title),
        blocks: [
          ...(excluded.has(t.id) ? [excluded.get(t.id) || "Retirada pela organização"] : []),
          ...(rules.arrived && arrived && !arrived.has(t.id) ? ["Não fez o credenciamento"] : []),
          ...(rules.minPlayed && played < rules.minPlayed
            ? [`Tem ${played} de ${rules.minPlayed} ${rules.minPlayed === 1 ? "participação" : "participações"}`]
            : []),
          ...(rules.evaluated && !evaluated.has(t.id) ? ["Sem ficha de avaliação enviada"] : []),
          ...(rules.noWarning && warned.has(t.id) ? ["Tem advertência em Conduta"] : []),
          ...(clash.length ? [`Já venceu ${clash.map((x) => x.config.title).join(", ")}`] : []),
        ],
      };
    })
    .sort(
      (a, b) =>
        Number(!!a.blocks.length) - Number(!!b.blocks.length) ||
        (a.rank ?? 9999) - (b.rank ?? 9999) ||
        Number(b.nomination !== null) - Number(a.nomination !== null) ||
        a.name.localeCompare(b.name, "pt-BR", { numeric: true }),
    );
}

/** Vencedoras pelo critério, pulando as inelegíveis. Empate no lugar decisivo fica para a organização. */
export function suggest(p: Pick<Prize, "id" | "config">, list: Candidate[]): { winners: PrizeWinner[]; tie: string[] } {
  const ok = list.filter((c) => !c.blocks.length && c.rank !== null);
  const winners: PrizeWinner[] = [];
  for (const c of ok) {
    if (winners.length >= p.config.places) break;
    const same = ok.filter((x) => x.rank === c.rank);
    if (same.length > 1) return { winners, tie: same.map((x) => x.name) };
    winners.push({ place: (winners.length + 1) as 1 | 2 | 3, teamId: c.teamId });
  }
  return { winners, tie: [] };
}

/** O que precisa de justificativa antes de decidir. Vazio = pode decidir direto. */
export function objections(p: Pick<Prize, "id" | "config">, winners: PrizeWinner[], list: Candidate[]): string[] {
  const by = new Map(list.map((c) => [c.teamId, c]));
  const out = winners.flatMap((w) => (by.get(w.teamId)?.blocks ?? []).map((b) => `${by.get(w.teamId)!.name}: ${b.charAt(0).toLowerCase()}${b.slice(1)}`));
  const s = suggest(p, list);
  if (p.config.source && !s.tie.length && s.winners.length && !out.length) {
    const sig = (l: PrizeWinner[]) =>
      l
        .map((w) => `${w.place}${w.teamId}`)
        .sort()
        .join();
    if (sig(winners) !== sig(s.winners.slice(0, winners.length))) out.push("A escolha é diferente da classificação");
  }
  return out;
}

export function checkWinners(raw: unknown, places: 1 | 3, teams: Set<string>): PrizeWinner[] {
  const list = (Array.isArray(raw) ? raw : []) as PrizeWinner[];
  const out: PrizeWinner[] = [];
  for (const w of list) {
    if (![1, 2, 3].includes(w?.place) || w.place > places || !teams.has(w.teamId) || out.some((x) => x.teamId === w.teamId)) continue;
    out.push({ place: w.place, teamId: w.teamId });
  }
  return out.sort((a, b) => a.place - b.place).slice(0, 9);
}

/** Prêmios decididos viram resultado para a cerimônia: mudou aqui, o editor de lá avisa. */
export const prizeSources = (list: Prize[]): AwardSource[] =>
  list
    .filter((p) => p.decided)
    .map((p) => ({ key: `prize:${p.id}`, title: p.config.title, description: p.config.description, winners: p.winners.map((w) => ({ ...w, note: "" })) }));
