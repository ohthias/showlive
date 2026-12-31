import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { rubricEvaluations, type EventRow } from "@/db/schema";
import { judgingSettings, loadRubrics } from "@/lib/judging/judging";
import { buildSnapshot } from "@/lib/live/snapshot";
import { prizeSources } from "@/lib/prizes/prizes";
import { loadPrizes } from "@/lib/prizes/store";
import { loadAwards } from "./store";
import { awardSources } from "./suggest";

/** Tudo o que o editor e o apresentador precisam (só admins). */
export async function loadCeremony(event: EventRow) {
  const db = await getDb();
  const [awards, snapshot, rubricRows, evals, judging, prizes] = await Promise.all([
    loadAwards(event.id),
    buildSnapshot(event, "staff"),
    loadRubrics(event.id),
    db
      .select({ teamId: rubricEvaluations.teamId, rubricId: rubricEvaluations.rubricId, total: rubricEvaluations.total, max: rubricEvaluations.maxTotal, status: rubricEvaluations.status })
      .from(rubricEvaluations)
      .where(eq(rubricEvaluations.eventId, event.id)),
    judgingSettings(event.id),
    loadPrizes(db, event.id),
  ]);
  const evaluations = evals.map((e) => ({ ...e, percent: e.max > 0 ? Math.round((e.total / e.max) * 10000) / 100 : 0 }));
  return {
    ...awards,
    teams: snapshot.teams,
    theme: snapshot.event.theme,
    showDetails: snapshot.settings.showTeamDetails,
    // Os prêmios já decididos em Prêmios vêm primeiro: são a decisão, não o cálculo.
    sources: [...prizeSources(prizes), ...awardSources(snapshot, rubricRows.map((r) => ({ id: r.id, name: r.name, weight: r.weight })), evaluations, judging)],
  };
}
