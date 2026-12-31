import { computeAllianceRanking } from "@/lib/competition/alliance";
import { formatScore } from "@/lib/competition/format";
import { computeExtraRanking, computePlayoffs, computeRanking } from "@/lib/competition/ranking";
import { rankOverall, rankRubric, type ResultsEvaluation, type ResultsRubric } from "@/lib/judging/rubric";
import type { LiveSnapshot } from "@/lib/live/live-types";
import { newAward, newText, newWinner, type AwardSlide, type AwardsDeck, type AwardWinner, type Place } from "./awards";
import { seasonDeck, type SeasonModel } from "./seasons";

/**
 * Prêmios que o evento já sabe calcular, do menos ao mais importante: uma
 * categoria por rubrica, desafios extras, partida e classificação geral. É só
 * um ponto de partida: a organização troca vencedoras e ordem no editor.
 */
export interface AwardSource {
  key: string;
  title: string;
  description: string;
  /** Até 3 colocações (empates repetem a colocação). */
  winners: { place: Place; teamId: string; note: string }[];
}

/** Item da montagem: um resultado do evento ou um prêmio oficial da FIRST. */
export interface BuilderItem extends AwardSource {
  notes?: string;
  optional?: boolean;
  /** Resultado que preenche o prêmio; ausente = a própria chave. */
  source?: string | null;
}

export type Ranked = { teamId: string; rank: number | null; note: string };
const top = (rows: Ranked[]): AwardSource["winners"] => rows.flatMap((r) => (r.rank !== null && r.rank <= 3 ? [{ place: r.rank as Place, teamId: r.teamId, note: r.note }] : [])).slice(0, 9);
const percent = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export const awardSources = (...args: Parameters<typeof rankedSources>): AwardSource[] => rankedSources(...args).map(({ ranking, ...src }) => ({ ...src, winners: top(ranking) }));

/** O mesmo, com a classificação inteira: a gestão de prêmios precisa saber quem vem depois da inelegível. */
export interface RankedSource extends Omit<AwardSource, "winners"> {
  ranking: Ranked[];
}
export function rankedSources(
  s: LiveSnapshot,
  rubrics: ResultsRubric[],
  evaluations: ResultsEvaluation[],
  judging: { includeRobotGame: boolean; robotGameWeight: number },
): RankedSource[] {
  const out: RankedSource[] = [];
  for (const r of rubrics)
    out.push({
      key: `rubric:${r.id}`,
      title: r.name,
      description: "",
      ranking: rankRubric(s.teams, r.id, evaluations).map((x) => ({ teamId: x.team.id, rank: x.percent === null ? null : x.rank, note: "" })),
    });

  for (const round of s.rounds) {
    if (round.kind !== "extra" || !round.extra) continue;
    const f = round.extra.scoring;
    // computeExtraRanking numera em sequência; aqui, valores iguais dividem a colocação.
    const rows = computeExtraRanking(s.teams, round, s.scores).filter((r) => r.value !== null);
    out.push({
      key: `extra:${round.id}`,
      title: round.extra.name,
      description: "Desafio extra",
      ranking: rows.map((r) => ({ teamId: r.team.id, rank: rows.findIndex((x) => x.value === r.value) + 1, note: formatScore(r.value as number, f) })),
    });
  }

  let robot: Record<string, number | null>;
  let robotRows: Ranked[];
  if (s.alliance) {
    const rows = computeAllianceRanking(s.teams, s.matches.map((m) => ({ ...m, final: m.status === "final" })), s.alliance.config);
    robot = Object.fromEntries(rows.map((r) => [r.team.id, r.played ? r.score : null]));
    robotRows = rows.map((r) => ({ teamId: r.team.id, rank: r.played ? r.rank : null, note: "" }));
  } else {
    const rows = computeRanking(s.teams, s.rounds, s.scores, s.settings);
    robot = Object.fromEntries(rows.map((r) => [r.team.id, r.evaluated ? r.score : null]));
    robotRows = rows.map((r) => ({ teamId: r.team.id, rank: r.evaluated ? r.rank : null, note: formatScore(r.score, s.event.scoring) }));
    // Com playoffs encerrados, quem ganhou a final é a campeã; a outra finalista fica em 2º.
    const p = computePlayoffs(s.teams, s.rounds, s.scores, s.settings);
    if (p.phase === "done" && p.champion) {
      const champion = p.champion.id;
      const second = p.final.find((x) => x.team.id !== champion)?.team.id;
      const rest = robotRows.filter((r) => r.rank !== null && r.teamId !== champion && r.teamId !== second);
      robotRows = [{ teamId: champion, rank: 1, note: "" }, ...(second ? [{ teamId: second, rank: 2, note: "" }] : []), ...rest.map((r, i) => ({ ...r, rank: i + 3, note: "" }))];
    }
  }
  const robotTitle = s.event.format === "fll" || s.event.format === "fll_fe" ? "Desempenho do Robô" : (s.event.challenge?.name ?? "Classificação da competição");
  out.push({ key: "robot", title: robotTitle, description: "", ranking: robotRows });

  if (rubrics.length) {
    const sent = new Set(evaluations.filter((e) => e.status === "submitted").map((e) => e.teamId));
    const overall = rankOverall(s.teams, rubrics, evaluations, judging.includeRobotGame ? { weight: judging.robotGameWeight, scores: robot, direction: s.settings.direction } : undefined);
    out.push({
      key: "overall",
      title: "Campeã do torneio",
      description: "A melhor equipe no conjunto da avaliação",
      ranking: overall.map((r) => ({ teamId: r.team.id, rank: sent.has(r.team.id) ? r.rank : null, note: percent(r.overall) })),
    });
  }
  return out;
}

export const sourceWinners = (src: AwardSource, places: 1 | 3): AwardWinner[] =>
  src.winners.filter((w) => w.place <= places).map((w) => newWinner(w.place, { teamId: w.teamId, note: w.note }));

export const awardFromSource = (src: BuilderItem, places: 1 | 3): AwardSlide =>
  newAward({ title: src.title, description: src.description, notes: src.notes ?? "", source: src.source === undefined ? src.key : src.source, winners: sourceWinners(src, places) });

/** As vencedoras do slide ainda batem com o resultado de agora? */
export function sourceChanged(slide: AwardSlide, src: AwardSource | undefined): boolean {
  if (!src) return false;
  const deepest = Math.max(0, ...slide.winners.map((w) => w.place));
  const sig = (l: { place: number; teamId: string | null }[]) => l.map((w) => `${w.place}:${w.teamId}`).sort().join(",");
  return sig(slide.winners) !== sig(src.winners.filter((w) => w.place <= (deepest || 1)));
}

export type CeremonyTemplate = "full" | "sections" | "awards";
export const CEREMONIES: Record<CeremonyTemplate, { label: string; hint: string }> = {
  full: { label: "Completa", hint: "Contagem, capa, abertura, prêmios, mural das equipes e encerramento" },
  sections: { label: "Com passagem", hint: "Um slide de passagem antes de cada prêmio" },
  awards: { label: "Só os prêmios", hint: "Direto ao ponto" },
};

export function buildCeremony(deck: AwardsDeck, template: CeremonyTemplate, sources: BuilderItem[], places: 1 | 3, season: SeasonModel | null = null): AwardsDeck {
  const t = season?.texts;
  const awards = sources.map((s) => awardFromSource(s, places));
  const open = [newText("cover", { kicker: "Cerimônia de premiação", title: "{evento}", body: t?.cover ?? "" })];
  const close = [newText("teams", t && { title: t.teams }), newText("end", t && { title: t.end })];
  const slides =
    template === "awards"
      ? awards
      : template === "sections"
        ? [...open, ...awards.flatMap((a) => [newText("section", { kicker: t?.section ?? "Próximo prêmio", title: a.title }), a]), ...close]
        : [newText("countdown", t && { title: t.countdown }), ...open, newText("statement", t && { title: t.open }), ...awards.slice(0, -1), ...(awards.length > 1 ? [newText("statement", { title: t?.main ?? "E agora, o prêmio principal" })] : []), ...awards.slice(-1), ...close];
  return { ...(season ? seasonDeck(deck, season) : deck), slides };
}
