import { eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { rubricEvaluations, rubricLinks } from "@/db/schema";
import { RubricManager } from "@/components/judging/RubricManager";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadRubrics } from "@/lib/judging/judging";
import { allCriteria } from "@/lib/judging/rubric";
import { loadRubricTemplates } from "@/lib/judging/rubric-templates";
import { loadAnswers } from "@/lib/judging/sheets";
import { RUBRIC_PRESET_GROUPS, suggestedPresetGroup } from "@/lib/judging/rubric-presets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rubricas" };

export default async function RubricsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, userId } = await loadHubEvent(eventId, "admin");
  const db = await getDb();
  const [list, counts, templates] = await Promise.all([
    loadRubrics(event.id),
    db
      .select({ rubricId: rubricEvaluations.rubricId, n: sql<number>`count(*)::int` })
      .from(rubricEvaluations)
      .where(eq(rubricEvaluations.eventId, event.id))
      .groupBy(rubricEvaluations.rubricId),
    loadRubricTemplates(db, userId),
  ]);
  const n = new Map(counts.map((c) => [c.rubricId, c.n]));
  const ids = list.map((r) => r.id);
  const [answers, links] = await Promise.all([loadAnswers(db, event.id, ids), ids.length ? db.select().from(rubricLinks).where(inArray(rubricLinks.rubricId, ids)) : Promise.resolve([])]);
  const linkOf = new Map(links.map((l) => [l.rubricId, { slug: l.slug, shared: l.shared }]));
  return (
    <RubricManager
      eventId={event.id}
      rubrics={list.map((r) => ({ id: r.id, name: r.name, description: r.description, weight: r.weight, definition: r.definition, sheets: n.get(r.id) ?? 0, link: linkOf.get(r.id) ?? null, answers: answers[r.id] ?? [] }))}
      site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? ""}
      finished={event.status === "finished"}
      presetGroups={RUBRIC_PRESET_GROUPS.map((g) => ({
        id: g.id,
        label: g.label,
        description: g.description,
        origin: g.origin,
        sessionMinutes: g.sessionMinutes ?? null,
        recommended: g.recommended ?? g.presets.map((p) => p.id),
        presets: g.presets.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          weight: p.weight ?? 1,
          levels: p.definition.levels.map((l) => `${l.value} ${l.label}`),
          sections: p.definition.sections.map((s) => ({ title: s.title, criteria: s.criteria.map((c) => c.label) })),
        })),
      }))}
      templates={templates.map((t) => ({ id: t.id, name: t.name, description: t.description, criteria: allCriteria(t.definition).length }))}
      suggested={suggestedPresetGroup(event.format)}
    />
  );
}
