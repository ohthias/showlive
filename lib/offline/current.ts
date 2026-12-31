import { formatScore } from "@/lib/competition/format";
import type { LiveSnapshot } from "@/lib/live/live-types";
import type { OfflinePayload } from "./types";

/** O que está valendo agora para a mesma equipe e rodada (ou partida), em texto. */
export function currentResult(s: LiveSnapshot, p: OfflinePayload): string {
  if (p.kind === "match") {
    const m = s.matches.find((x) => x.id === p.matchId);
    return m?.result ? `${m.result.red.score}${m.result.blue ? ` × ${m.result.blue.score}` : ""}` : "Sem resultado";
  }
  const x = s.scores.find((y) => y.teamId === p.teamId && y.roundId === p.roundId);
  const round = s.rounds.find((r) => r.id === p.roundId);
  return x && x.points !== null ? formatScore(x.points, round?.extra?.scoring ?? s.event.scoring) : "Sem nota";
}
