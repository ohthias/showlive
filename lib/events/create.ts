import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { challengeTemplates, events, userPreferences } from "@/db/schema";
import { mergePrefs, type UserPrefs } from "@/lib/auth/prefs";
import { findAlliancePreset } from "@/lib/competition/alliance-presets";
import { blankChallenge, CHALLENGE_PRESETS, CHALLENGE_TYPES, sanitizeChallenge, type Challenge, type ChallengeType } from "@/lib/competition/challenge";
import { futureEditionChallenge } from "@/lib/competition/future-edition";
import { isSeason } from "@/lib/competition/seasons";
import { MAX_TEAMS, MAX_TEAMS_TEXT, parseTeamList } from "@/lib/competition/team-list";
import { findPresetGroup } from "@/lib/judging/rubric-presets";
import { LIMITS, sanitizeRubric } from "@/lib/judging/rubric";
import { loadRubricTemplatesById } from "@/lib/judging/rubric-templates";
import { THEME_PRESETS, themeForSeason } from "@/lib/live/themes";
import { defaultLeague, type ObrLeague } from "@/lib/obr/obr";
import { DEFAULT_PAGE } from "@/lib/page/page";
import { createFromBlueprint, type EventBlueprint } from "./blueprint";
import { isReadyId, loadReadyTemplate } from "./ready-templates";
import { loadEventTemplate } from "./templates";
import { EVENT_LIMITS, parseStartsAt, type CreateEventInput, type EventFormat } from "./input";

/** Erro com mensagem que pode ir para a tela (Hub) ou para a resposta da API. */
export class CreateEventError extends Error {}

const FORMATS: readonly EventFormat[] = ["fll", "fll_fe", "obr", "custom", "alliance"];
const text = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const int = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && v !== null && v !== undefined && v !== "" ? Math.min(hi, Math.max(lo, n)) : fallback;
};
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

/** Temporada, desafio e tempo de partida conforme o formato e o modelo escolhido. */
async function resolveFormat(db: Db, ownerId: string, name: string, input: CreateEventInput, prefs: UserPrefs) {
  const { format } = input;
  const out = {
    season: "custom",
    challenge: null as Challenge | null,
    templateId: null as string | null,
    league: null as ObrLeague | null,
    timerSec: null as number | null,
  };
  const template = async (id: string) => {
    // Vem da API como texto livre: um id malformado derrubaria a consulta.
    if (!/^[0-9a-f-]{36}$/i.test(String(id))) return undefined;
    const [tpl] = await db
      .select()
      .from(challengeTemplates)
      .where(and(eq(challengeTemplates.id, id), eq(challengeTemplates.ownerId, ownerId)))
      .limit(1);
    return tpl;
  };

  if (format === "fll") {
    out.season = input.season && isSeason(input.season) ? input.season : prefs.defaultSeason;
    if (!isSeason(out.season)) throw new CreateEventError("Escolha uma temporada.");
  } else if (format === "fll_fe") {
    out.season = "bioglow-fe";
    out.challenge = futureEditionChallenge();
  } else if (format === "obr") {
    out.season = "obr-resgate";
    out.league = defaultLeague();
    out.timerSec = 300; // OBR: rodada de 5 minutos.
  } else if (format === "alliance") {
    out.season = "alliance";
    const src = input.source ?? { kind: "alliance-preset", id: "ftc" };
    if (src.kind === "template") {
      const tpl = await template(src.id);
      if (!tpl?.definition.alliance) throw new CreateEventError("Template de alianças não encontrado.");
      out.challenge = sanitizeChallenge(tpl.definition);
      out.templateId = tpl.id;
    } else {
      const preset = findAlliancePreset(src.kind === "alliance-preset" ? src.id : "ftc");
      if (!preset) throw new CreateEventError("Modelo não encontrado.");
      out.challenge = sanitizeChallenge(structuredClone(preset.challenge));
      out.timerSec = preset.timerSec;
    }
  } else {
    const src = input.source ?? { kind: "blank", type: "missions" as ChallengeType };
    if (src.kind === "preset") {
      const preset = CHALLENGE_PRESETS.find((p) => p.id === src.id);
      if (!preset) throw new CreateEventError("Modelo não encontrado.");
      out.challenge = structuredClone(preset.challenge);
    } else if (src.kind === "template") {
      const tpl = await template(src.id);
      if (!tpl) throw new CreateEventError("Template não encontrado.");
      if (tpl.definition.alliance) throw new CreateEventError("Este template é de alianças: escolha o formato Alianças.");
      out.challenge = tpl.definition;
      out.templateId = tpl.id;
    } else if (src.kind === "blank") {
      out.challenge = blankChallenge(Object.hasOwn(CHALLENGE_TYPES, src.type) ? src.type : "missions", name);
    } else {
      throw new CreateEventError("Modelo não encontrado.");
    }
  }
  return out;
}

/**
 * Rodadas, regras, mesas, avaliação e visual a partir do que foi escolhido.
 * Serve para criar um evento e para guardar um template sem criar nenhum.
 */
export async function blueprintFromInput(db: Db, ownerId: string, name: string, raw: CreateEventInput, prefs: UserPrefs): Promise<EventBlueprint> {
  if (!FORMATS.includes(raw.format)) throw new CreateEventError("Formato de evento desconhecido.");
  const { format } = raw;

  const group = raw.rubricGroup ? findPresetGroup(raw.rubricGroup) : null;
  if (raw.rubricGroup && !group) throw new CreateEventError("Modelo de rubricas não encontrado.");
  const presets = group ? group.presets.filter((p) => !group.recommended || group.recommended.includes(p.id)) : [];
  const wanted = Array.isArray(raw.rubricTemplateIds) ? [...new Set(raw.rubricTemplateIds)].slice(0, LIMITS.rubricsPerEvent) : [];
  const saved = await loadRubricTemplatesById(db, ownerId, wanted);
  if (saved.length !== wanted.length) throw new CreateEventError("Template de rubrica não encontrado.");
  const names = new Set<string>();
  const rubrics = [...presets, ...saved]
    .filter((r) => !names.has(r.name.toLowerCase()) && names.add(r.name.toLowerCase()))
    .map((r, i) => ({ key: `r${i + 1}`, name: r.name, description: r.description, definition: sanitizeRubric(r.definition), weight: r.weight ?? 1 }));
  if (rubrics.length > LIMITS.rubricsPerEvent) throw new CreateEventError(`Limite de ${LIMITS.rubricsPerEvent} rubricas por evento.`);
  const roomCount = rubrics.length ? int(raw.roomCount, 0, EVENT_LIMITS.rooms, 1) : 0;

  const theme = findTheme(raw.themeId) ?? THEME_PRESETS.find((t) => t.id === prefs.defaultTheme);
  const { season, challenge, templateId, league, timerSec } = await resolveFormat(db, ownerId, name, raw, prefs);
  // Alianças não têm rodadas nem mata-mata daqui: a classificação vem das partidas.
  const choice = raw.playoffs ?? prefs.defaultPlayoffs;
  const playoffs = format !== "alliance" && (choice === "final" || choice === "semifinal") ? choice : null;

  const rounds: EventBlueprint["rounds"] =
    format === "alliance"
      ? []
      : league
        ? // OBR: uma rodada por arena.
          league.arenas.map((a, i) => ({ key: `q${i + 1}`, name: `Rodada ${i + 1}`, position: i + 1, kind: "qualifying", meta: { arenaId: a.id } }))
        : Array.from({ length: int(raw.roundCount, 1, EVENT_LIMITS.rounds, prefs.defaultRounds) }, (_, i) => ({
            key: `q${i + 1}`,
            name: `Round ${i + 1}`,
            position: i + 1,
            kind: "qualifying",
            meta: null,
          }));
  if (playoffs === "semifinal") rounds.push({ key: "semifinal", name: "Semifinal", position: 1000, kind: "semifinal", meta: null });
  if (playoffs) rounds.push({ key: "final", name: "Final", position: 1001, kind: "final", meta: null });

  return {
    version: 1,
    format,
    season,
    challenge,
    challengeTemplateId: templateId,
    league,
    location: text(raw.location ?? prefs.defaultLocation, EVENT_LIMITS.location) || null,
    theme: theme?.theme ?? themeForSeason(format === "obr" ? "obr" : season),
    timerDurationSec: timerSec ?? Math.min(3600, Math.max(10, prefs.defaultTimerSec)),
    settings: {
      // OBR: soma das 2 maiores notas (manual oficial).
      rankingMode: format === "obr" ? "best2" : prefs.defaultRankingMode,
      hideScoresUntilRoundEnds: bool(raw.hideScores, prefs.defaultHideScores),
      showTimer: prefs.defaultShowTimer,
      celebrateScores: prefs.defaultCelebrate,
      showQrCode: prefs.defaultShowQrCode,
      showTeamDetails: prefs.defaultTeamDetails,
      rowsPerPage: prefs.defaultRowsPerPage,
      requireApproval: bool(raw.requireApproval, prefs.defaultRequireApproval),
      requireTeamConfirmation: prefs.defaultTeamConfirmation,
      refereeEditWindowMin: prefs.defaultEditWindowMin,
      volunteersControlTimer: prefs.defaultVolunteersTimer,
      volunteersSeeRanking: prefs.defaultVolunteersRanking,
      showMissionImages: prefs.defaultMissionImages,
      ...(playoffs ? { enablePlayoffs: true, playoffFormat: playoffs } : {}),
    },
    rounds,
    mesas: Array.from({ length: int(raw.mesaCount, 1, EVENT_LIMITS.mesas, prefs.defaultMesaCount) }, (_, i) => ({ label: `Mesa ${i + 1}`, active: true, rounds: null })),
    rubrics,
    rooms: Array.from({ length: roomCount }, (_, i) => ({ name: `Sala ${i + 1}`, active: true, rubrics: [] })),
    registration: null,
    conduct: null,
    // Fora do ar até a organização publicar: só adianta quem organiza e o contato.
    page: prefs.organizer || prefs.contact ? { ...DEFAULT_PAGE, organizer: prefs.organizer, contact: prefs.contact } : null,
    map: null,
    prizes: [],
  };
}

function findTheme(id: string | undefined) {
  if (!id) return undefined;
  const theme = THEME_PRESETS.find((t) => t.id === id);
  if (!theme) throw new CreateEventError("Tema do telão não encontrado.");
  return theme;
}

/** Configuração de um template salvo ou pré-pronto, com o que o pedido pode trocar. */
async function blueprintFromTemplate(db: Db, ownerId: string, raw: CreateEventInput): Promise<EventBlueprint> {
  const id = String(raw.eventTemplateId);
  const tpl = isReadyId(id) ? await loadReadyTemplate(db, id, await prefsOf(db, ownerId)) : await loadEventTemplate(db, ownerId, id);
  if (!tpl) throw new CreateEventError("Template de evento não encontrado.");
  const theme = findTheme(raw.themeId);
  return {
    ...tpl.blueprint,
    ...(theme ? { theme: theme.theme } : {}),
    ...(raw.location === undefined || raw.location === null ? {} : { location: text(raw.location, EVENT_LIMITS.location) || null }),
  };
}

/**
 * Cria o evento com tudo o que foi escolhido. Usado pelo Hub e pela API
 * (/api/v1/events): as regras são as mesmas nos dois caminhos.
 */
export async function createEventFor(
  db: Db,
  owner: { userId: string; email?: string; name?: string | null },
  raw: CreateEventInput,
): Promise<{ id: string; format: EventFormat; created: boolean }> {
  const name = text(raw.name, 80);
  if (name.length < 3) throw new CreateEventError("Dê um nome com pelo menos 3 letras.");

  let startsAt: Date | null;
  try {
    startsAt = parseStartsAt(raw.startsAt);
  } catch (err) {
    throw new CreateEventError((err as Error).message);
  }

  if ((raw.teamsText?.length ?? 0) > MAX_TEAMS_TEXT) throw new CreateEventError("Lista de equipes grande demais.");
  const teams = parseTeamList(String(raw.teamsText ?? "")).teams;
  if (teams.length > MAX_TEAMS) throw new CreateEventError(`Limite de ${MAX_TEAMS} equipes por evento.`);

  const robostageEventId = text(raw.robostageEventId, 64) || null;
  const linked = async () => {
    if (!robostageEventId) return null;
    const [row] = await db
      .select({ id: events.id, format: events.format })
      .from(events)
      .where(and(eq(events.ownerId, owner.userId), eq(events.robostageEventId, robostageEventId)))
      .limit(1);
    return row ? { ...row, created: false } : null;
  };
  const already = await linked();
  if (already) return already;

  const blueprint = raw.eventTemplateId ? await blueprintFromTemplate(db, owner.userId, raw) : await blueprintFromInput(db, owner.userId, name, raw, await prefsOf(db, owner.userId));
  const maxTeams = raw.registration?.maxTeams;
  const id = await createFromBlueprint(db, blueprint, {
    name,
    owner,
    startsAt,
    robostageEventId,
    teams,
    openRegistration: raw.registration ? { maxTeams: maxTeams ? int(maxTeams, 1, MAX_TEAMS, MAX_TEAMS) : null } : null,
  });
  if (id) return { id, format: blueprint.format, created: true };

  // Dois pedidos ao mesmo tempo para o mesmo evento do calendário: vale o primeiro.
  const first = await linked();
  if (first) return first;
  throw new CreateEventError("Não foi possível criar o evento. Tente de novo.");
}

export async function prefsOf(db: Db, userId: string): Promise<UserPrefs> {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  return mergePrefs(row?.prefs);
}
