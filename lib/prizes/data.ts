import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { conductReports, rubricEvaluations, type EventRow } from "@/db/schema";
import { rankedSources } from "@/lib/awards/suggest";
import { loadCheckin } from "@/lib/checkin/store";
import { judgingSettings, loadRubrics } from "@/lib/judging/judging";
import { buildSnapshot } from "@/lib/live/snapshot";
import type { PrizeFacts } from "./prizes";
import { loadPrizes } from "./store";

/** Só admins: tem classificação, fichas e as decisões. */
export async function loadPrizeRoom(event: EventRow) {
  const db = await getDb();
  const [list, snap, rubrics, evals, judging, checkin, warned] = await Promise.all([
    loadPrizes(db, event.id),
    buildSnapshot(event, "staff"),
    loadRubrics(event.id),
    db
      .select({
        teamId: rubricEvaluations.teamId,
        rubricId: rubricEvaluations.rubricId,
        total: rubricEvaluations.total,
        max: rubricEvaluations.maxTotal,
        status: rubricEvaluations.status,
      })
      .from(rubricEvaluations)
      .where(eq(rubricEvaluations.eventId, event.id)),
    judgingSettings(event.id),
    loadCheckin(db, event.id),
    db
      .select({ teamId: conductReports.teamId })
      .from(conductReports)
      .where(and(eq(conductReports.eventId, event.id), eq(conductReports.action, "warning"))),
  ]);
  const sources = rankedSources(
    snap,
    rubrics.map((r) => ({ id: r.id, name: r.name, weight: r.weight })),
    evals.map((e) => ({ ...e, percent: e.max > 0 ? Math.round((e.total / e.max) * 10000) / 100 : 0 })),
    judging,
  );
  const played: Record<string, number> = {};
  const count = (id: string) => (played[id] = (played[id] ?? 0) + 1);
  if (snap.alliance) {
    for (const m of snap.matches) if (m.status === "final") for (const s of [...m.red, ...m.blue]) if (!m.result?.flags[s.teamId]) count(s.teamId);
  } else for (const s of snap.scores) if (!s.pending) count(s.teamId);
  const facts: PrizeFacts = {
    teams: snap.teams.map((t) => ({ id: t.id, name: t.name, number: t.number })),
    arrived: checkin?.teams.some((t) => t.arrivedAt !== null) ? checkin.teams.filter((t) => t.arrivedAt !== null).map((t) => t.id) : null,
    played,
    evaluated: [...new Set(evals.filter((e) => e.status === "submitted").map((e) => e.teamId))],
    warned: [...new Set(warned.flatMap((w) => w.teamId ?? []))],
    rankings: Object.fromEntries(sources.map((s) => [s.key, s.ranking])),
  };
  return { list, facts, sources: sources.map((s) => ({ key: s.key, title: s.title, ranked: s.ranking.filter((r) => r.rank !== null).length })) };
}
export type PrizeRoom = Awaited<ReturnType<typeof loadPrizeRoom>>;
