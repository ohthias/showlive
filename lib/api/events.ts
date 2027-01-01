import { CHALLENGE_PRESETS, CHALLENGE_TYPES } from "@/lib/competition/challenge";
import { formatLabel } from "@/lib/competition/event-format";
import { SEASONS } from "@/lib/competition/seasons";
import type { UserPrefs } from "@/lib/auth/prefs";
import { isReadyId } from "@/lib/events/ready-templates";
import type { EventTemplateSummary } from "@/lib/events/templates";
import type { MyEvent } from "@/lib/live/hub-data";

/**
 * Contrato de /api/v1/events com o painel do RoboStage
 * (lá: features/showlive/lib/types.ts). Só contagens: nota pendente, nome de
 * quem lançou e avaliação nunca saem daqui. Campos novos entram no fim; os
 * que já existem não mudam de nome nem de sentido.
 */
export function toApiEvent(e: MyEvent, site: string) {
  const label = formatLabel(e);
  const live = e.status === "live" && e.code;
  return {
    id: e.id,
    name: e.name,
    format: e.format,
    kind: label.kind,
    detail: label.name,
    status: e.status,
    role: e.role,
    teams: e.teams,
    scores: e.scores - e.pending,
    code: live ? e.code : null,
    updatedAt: e.updatedAt.toISOString(),
    hubUrl: `${site}/hub/${e.id}`,
    liveUrl: live ? `${site}/e/${e.code}` : null,
    startsAt: e.startsAt?.toISOString() ?? null,
    location: e.location,
    robostageEventId: e.robostageEventId,
  };
}

export function apiCatalog(prefs: UserPrefs, templates: { id: string; name: string; type: string; definition: { alliance?: unknown } }[], eventTemplates: EventTemplateSummary[] = []) {
  return {
    seasons: SEASONS.map((s) => ({ ...s })),
    presets: CHALLENGE_PRESETS.map(({ id, challenge }) => ({ id, name: challenge.name, type: challenge.type, objective: challenge.objective })),
    challengeTypes: Object.entries(CHALLENGE_TYPES).map(([id, t]) => ({ id, label: t.label, short: t.short })),
    templates: templates.filter((t) => !t.definition.alliance).map(({ id, name, type }) => ({ id, name, type })),
    defaults: { format: prefs.defaultFormat, season: prefs.defaultSeason, rounds: prefs.defaultRounds },
    /** Para mandar em `eventTemplateId`: o formato e as regras vêm do template. */
    eventTemplates: eventTemplates.map(({ id, name, description, format, detail }) => ({ id, name, description, format, detail, ready: isReadyId(id) })),
  };
}
