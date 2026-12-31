import "server-only";
import { getDb } from "@/db/client";
import type { EventRow } from "@/db/schema";
import { computeAllianceRanking } from "../competition/alliance";
import { scoringOf } from "../competition/event-format";
import { formatScore } from "../competition/format";
import { computePlayoffs, computeRanking } from "../competition/ranking";
import { buildSnapshot } from "../live/snapshot";
import { buildRecap } from "./recap";
import { collect, loadNotes } from "./store";

export async function loadRecap(event: EventRow) {
  const db = await getDb();
  const [snap, data, notes] = await Promise.all([buildSnapshot(event, "staff"), collect(db, event), loadNotes(db, event.id)]);
  const format = scoringOf(event);
  let podium: { name: string; value: string }[];
  if (snap.alliance) {
    const cfg = snap.alliance.config;
    podium = computeAllianceRanking(snap.teams, snap.matches.map((m) => ({ ...m, final: m.status === "final" })), cfg)
      .filter((r) => r.played)
      .map((r) => ({ name: r.team.name, value: cfg.rankBy === "score_avg" ? formatScore(r.score, format) : `${r.score.toLocaleString("pt-BR")} RP` }));
  } else {
    const ranking = computeRanking(snap.teams, snap.rounds, snap.scores, snap.settings).filter((r) => r.evaluated);
    podium = ranking.map((r) => ({ name: r.team.name, value: formatScore(r.score, format) }));
    // Com mata-mata, o 1º lugar é de quem venceu a final.
    const po = computePlayoffs(snap.teams, snap.rounds, snap.scores, snap.settings);
    if (po.champion) {
      const lower = format.direction === "lower";
      const final = [...po.final].sort((a, b) => ((b.points ?? 0) - (a.points ?? 0)) * (lower ? -1 : 1) || a.seed - b.seed);
      const top = final.map((s) => ({ name: s.team.name, value: formatScore(s.points ?? 0, format) }));
      podium = [...top, ...podium.filter((p) => !top.some((t) => t.name === p.name))];
    }
  }
  podium = podium.slice(0, 3);
  const rounds = snap.rounds.filter((r) => r.kind !== "extra").map((r) => ({ id: r.id, name: r.name, qualifying: r.kind === "qualifying" }));
  const recap = buildRecap({ ...data, format, teams: snap.teams.map((t) => ({ id: t.id, name: t.name })), rounds });
  return { recap, notes, podium, teams: snap.teams.length };
}
