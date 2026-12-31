import type { LiveSnapshot } from "@/lib/live/live-types";
import { computeAllianceRanking } from "./alliance";
import { formatScore } from "./format";
import { computePlayoffs, computeRanking } from "./ranking";

export interface PodiumRow {
  name: string;
  value: string;
}

/** Os 3 primeiros de um snapshot. Nota oculta do público não entra. */
export function podiumOf(snap: LiveSnapshot): PodiumRow[] {
  const format = snap.event.scoring;
  if (snap.alliance) {
    const cfg = snap.alliance.config;
    return computeAllianceRanking(
      snap.teams,
      snap.matches.map((m) => ({ ...m, final: m.status === "final" })),
      cfg,
    )
      .filter((r) => r.played)
      .map((r) => ({ name: r.team.name, value: cfg.rankBy === "score_avg" ? formatScore(r.score, format) : `${r.score.toLocaleString("pt-BR")} RP` }))
      .slice(0, 3);
  }
  // `evaluated` conta também nota oculta; sem nenhuma visível a posição não significa nada.
  const seen = new Set(snap.scores.filter((s) => s.points !== null && !s.pending).map((s) => s.teamId));
  let podium = computeRanking(snap.teams, snap.rounds, snap.scores, snap.settings)
    .filter((r) => r.evaluated && seen.has(r.team.id))
    .map((r) => ({ name: r.team.name, value: formatScore(r.score, format) }));
  // Com mata-mata, o 1º lugar é de quem venceu a final.
  const po = computePlayoffs(snap.teams, snap.rounds, snap.scores, snap.settings);
  if (po.champion) {
    const lower = format.direction === "lower";
    const final = [...po.final].sort((a, b) => ((b.points ?? 0) - (a.points ?? 0)) * (lower ? -1 : 1) || a.seed - b.seed);
    const top = final.map((s) => ({ name: s.team.name, value: formatScore(s.points ?? 0, format) }));
    podium = [...top, ...podium.filter((p) => !top.some((t) => t.name === p.name))];
  }
  return podium.slice(0, 3);
}
