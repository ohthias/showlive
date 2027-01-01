import "server-only";
import { getDb } from "@/db/client";
import { loadReadyTemplates } from "@/lib/events/ready-templates";
import { loadEventTemplates, summarizeTemplate } from "@/lib/events/templates";
import { allCriteria } from "@/lib/judging/rubric";
import { RUBRIC_PRESET_GROUPS, suggestedPresetGroup } from "@/lib/judging/rubric-presets";
import { loadRubricTemplates } from "@/lib/judging/rubric-templates";
import { loadPrefs, loadTemplates } from "@/lib/live/hub-data";

const FORMATS = ["fll", "fll_fe", "obr", "custom", "alliance"] as const;
const rubricGroups = RUBRIC_PRESET_GROUPS.map((g) => ({
  id: g.id,
  label: g.label,
  rubrics: g.presets.filter((p) => !g.recommended || g.recommended.includes(p.id)).map((p) => p.name),
}));
const suggested = Object.fromEntries(FORMATS.map((f) => [f, suggestedPresetGroup(f)])) as Record<(typeof FORMATS)[number], string>;

/** O que a janela "Novo evento" oferece. As definições inteiras ficam no servidor. */
export async function loadCreateOptions(userId: string) {
  const db = await getDb();
  const [prefs, challenges, rubrics, eventTemplates] = await Promise.all([loadPrefs(userId), loadTemplates(userId), loadRubricTemplates(db, userId), loadEventTemplates(db, userId)]);
  const ready = await loadReadyTemplates(db, prefs);
  return {
    prefs,
    rubricGroups,
    suggested,
    templates: challenges.map((t) => ({ id: t.id, name: t.name, type: t.type, alliance: !!t.definition.alliance })),
    rubricTemplates: rubrics.map((t) => ({ id: t.id, name: t.name, criteria: allCriteria(t.definition).length })),
    eventTemplates: eventTemplates.map(summarizeTemplate),
    /** Pré-prontos do ShowLive. */
    readyTemplates: ready.map(summarizeTemplate),
  };
}
export type CreateOptions = Awaited<ReturnType<typeof loadCreateOptions>>;
