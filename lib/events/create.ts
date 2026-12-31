import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  accessCodes,
  activity,
  challengeTemplates,
  eventMembers,
  eventRegistration,
  eventSettings,
  events,
  judgingRooms,
  rounds,
  rubrics,
  teams,
  userPreferences,
} from "@/db/schema";
import { mergePrefs, type UserPrefs } from "@/lib/auth/prefs";
import { findAlliancePreset } from "@/lib/competition/alliance-presets";
import { blankChallenge, CHALLENGE_PRESETS, CHALLENGE_TYPES, sanitizeChallenge, type Challenge, type ChallengeType } from "@/lib/competition/challenge";
import { linkSlug } from "@/lib/codes/link-slug";
import { futureEditionChallenge } from "@/lib/competition/future-edition";
import { isSeason } from "@/lib/competition/seasons";
import { MAX_TEAMS, MAX_TEAMS_TEXT, parseTeamList } from "@/lib/competition/team-list";
import { findPresetGroup } from "@/lib/judging/rubric-presets";
import { sanitizeRubric } from "@/lib/judging/rubric";
import { THEME_PRESETS, themeForSeason } from "@/lib/live/themes";
import { defaultLeague, type ObrLeague } from "@/lib/obr/obr";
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
 * Cria o evento com tudo o que foi escolhido. Usado pelo Hub e pela API
 * (/api/v1/events): as regras são as mesmas nos dois caminhos.
 */
export async function createEventFor(
  db: Db,
  owner: { userId: string; email?: string; name?: string | null },
  raw: CreateEventInput,
): Promise<{ id: string; format: EventFormat; created: boolean }> {
  const [prefRow] = await db.select().from(userPreferences).where(eq(userPreferences.userId, owner.userId)).limit(1);
  const prefs = mergePrefs(prefRow?.prefs);

  const name = text(raw.name, 80);
  if (name.length < 3) throw new CreateEventError("Dê um nome com pelo menos 3 letras.");
  if (!FORMATS.includes(raw.format)) throw new CreateEventError("Formato de evento desconhecido.");
  const { format } = raw;

  let startsAt: Date | null;
  try {
    startsAt = parseStartsAt(raw.startsAt);
  } catch (err) {
    throw new CreateEventError((err as Error).message);
  }

  if ((raw.teamsText?.length ?? 0) > MAX_TEAMS_TEXT) throw new CreateEventError("Lista de equipes grande demais.");
  const teamRows = parseTeamList(String(raw.teamsText ?? "")).teams;
  if (teamRows.length > MAX_TEAMS) throw new CreateEventError(`Limite de ${MAX_TEAMS} equipes por evento.`);

  const group = raw.rubricGroup ? findPresetGroup(raw.rubricGroup) : null;
  if (raw.rubricGroup && !group) throw new CreateEventError("Modelo de rubricas não encontrado.");
  const presets = group ? group.presets.filter((p) => !group.recommended || group.recommended.includes(p.id)) : [];
  const roomCount = group ? int(raw.roomCount, 0, EVENT_LIMITS.rooms, 1) : 0;

  const theme = THEME_PRESETS.find((t) => t.id === raw.themeId) ?? THEME_PRESETS.find((t) => t.id === prefs.defaultTheme);
  if (raw.themeId && theme?.id !== raw.themeId) throw new CreateEventError("Tema do telão não encontrado.");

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

  const { season, challenge, templateId, league, timerSec } = await resolveFormat(db, owner.userId, name, raw, prefs);
  // Alianças não têm rodadas nem mata-mata daqui: a classificação vem das partidas.
  const playoffs = format !== "alliance" && (raw.playoffs === "final" || raw.playoffs === "semifinal") ? raw.playoffs : null;

  // Sem código: ele só é gerado quando o evento ficar ao vivo.
  const [event] = await db
    .insert(events)
    .values({
      code: null,
      name,
      ownerId: owner.userId,
      format,
      season,
      challenge,
      templateId,
      league,
      startsAt,
      location: text(raw.location, EVENT_LIMITS.location) || null,
      robostageEventId,
      theme: theme?.theme ?? themeForSeason(format === "obr" ? "obr" : season),
      timerDurationSec: timerSec ?? Math.min(3600, Math.max(10, prefs.defaultTimerSec)),
    })
    .onConflictDoNothing()
    .returning({ id: events.id });
  if (!event) {
    // Dois pedidos ao mesmo tempo para o mesmo evento do calendário: vale o primeiro.
    const first = await linked();
    if (first) return first;
    throw new CreateEventError("Não foi possível criar o evento. Tente de novo.");
  }

  const eventId = event.id;
  const roundRows: (typeof rounds.$inferInsert)[] =
    format === "alliance"
      ? []
      : league
        ? // OBR: uma rodada por arena.
          league.arenas.map((a, i) => ({ eventId, name: `Rodada ${i + 1}`, position: i + 1, meta: { arenaId: a.id } }))
        : Array.from({ length: int(raw.roundCount, 1, EVENT_LIMITS.rounds, prefs.defaultRounds) }, (_, i) => ({
            eventId,
            name: `Round ${i + 1}`,
            position: i + 1,
          }));
  if (playoffs === "semifinal") roundRows.push({ eventId, name: "Semifinal", position: 1000, kind: "semifinal" });
  if (playoffs) roundRows.push({ eventId, name: "Final", position: 1001, kind: "final" });

  try {
    await Promise.all([
      db.insert(eventSettings).values({
        eventId,
        // OBR: soma das 2 maiores notas (manual oficial).
        rankingMode: format === "obr" ? "best2" : prefs.defaultRankingMode,
        hideScoresUntilRoundEnds: raw.hideScores ?? prefs.defaultHideScores,
        showTimer: prefs.defaultShowTimer,
        celebrateScores: prefs.defaultCelebrate,
        requireApproval: raw.requireApproval === true,
        ...(playoffs ? { enablePlayoffs: true, playoffFormat: playoffs } : {}),
      }),
      db.insert(eventMembers).values({ eventId, userId: owner.userId, email: owner.email || `${owner.userId}@clerk`, name: owner.name ?? null, role: "owner" }),
      db.insert(accessCodes).values(
        Array.from({ length: int(raw.mesaCount, 1, EVENT_LIMITS.mesas, Math.min(EVENT_LIMITS.mesas, Math.max(1, prefs.defaultMesaCount))) }, (_, i) => ({
          eventId,
          label: `Mesa ${i + 1}`,
          code: null,
        })),
      ),
      db.insert(activity).values({ eventId, kind: "event_created", payload: { by: owner.name ?? undefined } }),
      raw.registration
        ? db
            .insert(eventRegistration)
            .values({
              eventId,
              slug: linkSlug(),
              open: true,
              maxTeams: raw.registration.maxTeams ? int(raw.registration.maxTeams, 1, MAX_TEAMS, MAX_TEAMS) : null,
            })
        : null,
      roundRows.length ? db.insert(rounds).values(roundRows) : null,
      teamRows.length ? db.insert(teams).values(teamRows.map((t) => ({ ...t, eventId }))) : null,
      presets.length
        ? db.insert(rubrics).values(
            presets.map((p, i) => ({
              eventId,
              name: p.name,
              description: p.description,
              definition: sanitizeRubric(p.definition),
              weight: p.weight ?? 1,
              position: i + 1,
            })),
          )
        : null,
      roomCount ? db.insert(judgingRooms).values(Array.from({ length: roomCount }, (_, i) => ({ eventId, name: `Sala ${i + 1}`, code: null }))) : null,
    ]);
  } catch (err) {
    // O Neon por HTTP não tem transação interativa: evento pela metade é apagado (o resto cai em cascata).
    await db
      .delete(events)
      .where(eq(events.id, eventId))
      .catch(() => {});
    throw err;
  }
  return { id: eventId, format, created: true };
}
