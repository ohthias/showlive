import { sql } from "drizzle-orm";
import type { Challenge } from "@/lib/competition/challenge-types";
import type { ConductAction, ConductKind } from "@/lib/conduct/conduct";
import type { MapConfig } from "@/lib/venue/map";
import type { PrizeConfig, PrizeWinner } from "@/lib/prizes/prizes";
import type { VenueState } from "@/lib/ops/types";
import type { OfflinePayload } from "@/lib/offline/types";
import type { PageConfig } from "@/lib/page/page";
import type { EventBlueprint } from "@/lib/events/blueprint-types";
import type { Answer, FormConfig } from "@/lib/registration/form";
import type { RegistrationStatus } from "@/lib/registration/registration";
import type { UserPrefs } from "@/lib/auth/prefs";
import type { ObrLeague, RoundMeta } from "@/lib/obr/obr-types";
import type { AllianceSlot, MatchResult } from "@/lib/competition/alliance-types";
import type { CameraSettings, ScreenMessage } from "@/lib/live/screen";
import type { ScenesState } from "@/lib/live/scenes";
import type { MobileConfig } from "@/lib/live/mobile";
import type { AwardsCursor, AwardsDeck } from "@/lib/awards/awards";
import type { BreakScope, ItemType, Kind, LogChanges, Person, ScheduleConfig, StoredStatus } from "@/lib/schedule/types";
import type { PublicSchedule } from "@/lib/schedule/public";
import type { SpeechKind, SpeechPrint } from "@/lib/speeches/speech";
import type { CheckinStep } from "@/lib/checkin/checkin";
import type { HelpKind, HelpStatus } from "@/lib/help/help";
import type { EvaluationComments, EvaluationFeedback, EvaluationScores, RubricDefinition } from "@/lib/judging/rubric-types";
import {
  bigint,
  bigserial,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Banco do ShowLive — SEPARADO do banco do RoboStage.
 *
 * Não há tabela de usuários aqui: o dono e os admins de um evento são
 * identificados pelo id do Clerk ("user_xxx"), que é o mesmo da conta
 * RoboStage. Nome e e-mail são guardados como "foto" no momento do convite
 * só para exibição.
 *
 * Realtime: toda escrita que muda o que aparece ao vivo incrementa
 * `events.revision` (via gatilhos, ver drizzle/0001_realtime_triggers.sql).
 * O stream SSE só precisa comparar um número para saber se há novidade.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

/* ------------------------------------------------------------------ enums */

export const eventStatusEnum = pgEnum("event_status", ["draft", "live", "finished"]);
export const eventFormatEnum = pgEnum("event_format", ["fll", "custom", "fll_fe", "obr", "alliance"]);
export const memberRoleEnum = pgEnum("member_role", ["owner", "admin", "scorer"]);
export const memberStatusEnum = pgEnum("member_status", ["active", "pending"]);
export const roundKindEnum = pgEnum("round_kind", ["qualifying", "semifinal", "final", "extra"]);
export const rankingModeEnum = pgEnum("ranking_mode", ["best", "sum", "best2"]);
export const playoffFormatEnum = pgEnum("playoff_format", ["final", "semifinal"]);
export const scoreStatusEnum = pgEnum("score_status", ["approved", "pending"]);
export const judgingSessionStatusEnum = pgEnum("judging_session_status", ["scheduled", "in_progress", "done", "absent"]);
export const matchStatusEnum = pgEnum("match_status", ["scheduled", "pending", "final"]);
export const evaluationStatusEnum = pgEnum("evaluation_status", ["draft", "submitted"]);

/* ----------------------------------------------------------------- events */

export type EventTheme = {
  preset: string;
  /** [fundo, destaque, texto] */
  colors: [string, string, string];
  background: string | null;
  blur: boolean;
  logoUrl?: string | null;
  /** Estilo visual do telão (opcionais; padrões em lib/themes.ts → resolveTvStyle). */
  secondary?: string;
  bgStyle?: "solid" | "gradient" | "spotlight" | "aurora" | "mesh";
  pattern?: "none" | "dots" | "grid" | "lines" | "hex" | "circuit" | "topo";
  patternOpacity?: number;
  layout?: "table" | "cards" | "compact" | "split";
  panel?: "glass" | "solid" | "outline";
  corners?: "cut" | "round" | "sharp";
  font?: "roboto" | "space-grotesk" | "sora" | "oswald" | "bebas" | "orbitron" | "chakra";
  numFont?: "roboto-mono" | "jetbrains" | "orbitron" | "display";
  motion?: "off" | "subtle" | "full";
  medals?: boolean;
  rankMoves?: boolean;
  /** O que o visitante vê no celular (lib/live/mobile.ts). Ausente = padrão. */
  mobile?: MobileConfig;
};

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /**
     * Código público (6 caracteres): abre o telão em /e/CODIGO.
     * Só existe enquanto o evento está AO VIVO: é gerado na ativação e
     * apagado quando o evento volta para preparação ou é encerrado.
     */
    code: text("code"),
    name: text("name").notNull(),
    ownerId: text("owner_id").notNull(),
    format: eventFormatEnum("format").notNull().default("fll"),
    /** FLL: chave em data/missions.json. Desafio personalizado: "custom". */
    season: text("season").notNull(),
    /** Definição do desafio personalizado (format = "custom"). Ver lib/challenge.ts. */
    challenge: jsonb("challenge").$type<Challenge>(),
    /** Template de origem, se o desafio veio de um. */
    templateId: uuid("template_id"),
    /** Configuração da liga OBR Resgate: as 3 arenas e os desafios extras. */
    league: jsonb("league").$type<ObrLeague>(),
    status: eventStatusEnum("status").notNull().default("draft"),
    /** Quando e onde. Opcionais: sem data, o Hub só não sabe dizer "é amanhã". */
    startsAt: timestamp("starts_at", { withTimezone: true }),
    location: text("location"),
    /** Evento do calendário do RoboStage que deu origem a este (lib/api/events.ts). */
    robostageEventId: text("robostage_event_id"),
    theme: jsonb("theme").$type<EventTheme>().notNull(),

    // Cronômetro compartilhado. Ninguém "conta" o tempo no servidor: cada
    // tela calcula o restante a partir destes campos + o relógio do servidor.
    timerDurationSec: integer("timer_duration_sec").notNull().default(150),
    timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
    /** Milissegundos restantes no momento do start/pause. null = parado/zerado. */
    timerRemainingMs: integer("timer_remaining_ms"),

    revision: bigint("revision", { mode: "number" }).notNull().default(0),
    ...timestamps,
  },
  (t) => [
    unique("events_code_unique").on(t.code),
    index("events_owner_idx").on(t.ownerId),
    // Criar de novo a partir do mesmo evento do calendário não duplica.
    uniqueIndex("events_owner_robostage_unique").on(t.ownerId, t.robostageEventId).where(sql`${t.robostageEventId} is not null`),
  ],
);

export const eventSettings = pgTable("event_settings", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),

  // Mesa
  showOnlyCurrentRound: boolean("show_only_current_round").notNull().default(false),
  /** FLL: o árbitro vê a imagem de cada missão na súmula. */
  showMissionImages: boolean("show_mission_images").notNull().default(true),
  /** Pausa temporária dos envios da mesa (intervalo), sem tirar o evento do ar. */
  submissionsPaused: boolean("submissions_paused").notNull().default(false),
  /** A mesa precisa marcar que a equipe conferiu a súmula antes de enviar. */
  requireTeamConfirmation: boolean("require_team_confirmation").notNull().default(false),
  /** Minutos em que o voluntário pode corrigir/apagar a própria nota (0 = não pode). */
  refereeEditWindowMin: integer("referee_edit_window_min").notNull().default(0),
  /** Voluntários com código podem controlar o cronômetro. */
  volunteersControlTimer: boolean("volunteers_control_timer").notNull().default(true),
  /** A mesa mostra a classificação geral. */
  volunteersSeeRanking: boolean("volunteers_see_ranking").notNull().default(false),
  /** Aviso fixo da organização na tela das mesas. */
  mesaNotice: text("mesa_notice"),

  // Administração
  /** Notas da mesa entram pendentes; só aparecem no telão depois de aprovadas. */
  requireApproval: boolean("require_approval").notNull().default(false),
  /** Apuradores (papel "scorer") podem corrigir, apagar e aprovar notas no hub. */
  scorersCanEdit: boolean("scorers_can_edit").notNull().default(false),

  // Classificação
  rankingMode: rankingModeEnum("ranking_mode").notNull().default("best"),
  enablePlayoffs: boolean("enable_playoffs").notNull().default(false),
  playoffFormat: playoffFormatEnum("playoff_format").notNull().default("final"),

  // Telão
  hideScoresUntilRoundEnds: boolean("hide_scores_until_round_ends").notNull().default(false),
  highlightLeader: boolean("highlight_leader").notNull().default(true),
  showBrackets: boolean("show_brackets").notNull().default(true),
  showTicker: boolean("show_ticker").notNull().default(true),
  showTimer: boolean("show_timer").notNull().default(false),
  /** Mostrar número e escola das equipes no telão. */
  showTeamDetails: boolean("show_team_details").notNull().default(true),
  /** QR code no telão para o público acompanhar no celular. */
  showQrCode: boolean("show_qr_code").notNull().default(false),
  celebrateScores: boolean("celebrate_scores").notNull().default(true),
  rowsPerPage: integer("rows_per_page").notNull().default(10),
  /** O aviso que está no telão agora (só um; enviar outro substitui). */
  screenMessage: jsonb("screen_message").$type<ScreenMessage>(),
  /** Câmera no telão (aparelho do telão ou link de transmissão). */
  camera: jsonb("camera").$type<CameraSettings>(),
  /** Cenas do telão, qual está no ar, transições e rodízio. null = só o modo automático. */
  scenes: jsonb("scenes").$type<ScenesState>(),

  // Avaliação por rubricas (nunca aparece no telão)
  /** Trava as avaliações: só admins alteram (fim do dia de avaliação). */
  judgingLocked: boolean("judging_locked").notNull().default(false),
  /** A classificação geral da avaliação inclui a partida (nota ÷ maior nota). */
  judgingIncludeRobotGame: boolean("judging_include_robot_game").notNull().default(false),
  /** Peso da partida na classificação geral (as rubricas têm o peso delas). */
  judgingRobotGameWeight: doublePrecision("judging_robot_game_weight").notNull().default(1),

  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* -------------------------------------------------------- hub de admins */

export const eventMembers = pgTable(
  "event_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** null enquanto o convite estiver pendente (pessoa ainda não entrou no ShowLive). */
    userId: text("user_id"),
    email: text("email").notNull(),
    name: text("name"),
    role: memberRoleEnum("role").notNull().default("admin"),
    status: memberStatusEnum("status").notNull().default("active"),
    invitedBy: text("invited_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("event_members_event_user_unique").on(t.eventId, t.userId),
    unique("event_members_event_email_unique").on(t.eventId, t.email),
    index("event_members_user_idx").on(t.userId),
    index("event_members_email_idx").on(t.email),
  ],
);

/** Códigos da mesa de arbitragem (voluntários entram sem conta). */
export const accessCodes = pgTable(
  "access_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Gerado quando o evento fica ao vivo; null fora do ar. */
    code: text("code"),
    label: text("label").notNull().default("Mesa"),
    active: boolean("active").notNull().default(true),
    /** Rodadas que esta mesa pode avaliar (null = todas). */
    allowedRoundIds: jsonb("allowed_round_ids").$type<string[]>(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("access_codes_code_unique").on(t.code),
    index("access_codes_event_idx").on(t.eventId),
  ],
);

/* ------------------------------------------------ equipes e rodadas */

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Número oficial da equipe (ex.: 12345), opcional. */
    number: text("number"),
    organization: text("organization"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("teams_event_name_unique").on(t.eventId, t.name),
    index("teams_event_idx").on(t.eventId),
  ],
);

export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    kind: roundKindEnum("kind").notNull().default("qualifying"),
    /** OBR: arena da rodada / desafio extra ligado a ela. */
    meta: jsonb("meta").$type<RoundMeta>(),
  },
  (t) => [
    unique("rounds_event_name_unique").on(t.eventId, t.name),
    index("rounds_event_idx").on(t.eventId),
  ],
);

/** FLL: { missionId: { índice: opção } }. Personalizado: { itemId: valor, "pen:id": n }. */
export type ScoreResponses = Record<string, Record<number, number> | number>;
export type ScoreExtras = {
  /** Gracious Professionalism®: não soma no total, aparece só no relatório. */
  gp?: { label: string; points: number };
  /** Tokens de precisão restantes. */
  pt?: { remaining: number; points: number };
};

export const scores = pgTable(
  "scores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id, { onDelete: "cascade" }),
    /** Pontos (FLL) ou o valor do desafio (pontos, segundos, cm...). */
    points: doublePrecision("points").notNull(),
    /** Critério de desempate (OBR: tempo da rodada em segundos). */
    tiebreak: doublePrecision("tiebreak"),
    /** pending = aguardando aprovação da organização (não aparece para o público). */
    status: scoreStatusEnum("status").notNull().default("approved"),
    /** A equipe conferiu a súmula na mesa. */
    confirmedByTeam: boolean("confirmed_by_team").notNull().default(false),
    reviewedBy: text("reviewed_by"),
    responses: jsonb("responses").$type<ScoreResponses>().notNull().default(sql`'{}'::jsonb`),
    extras: jsonb("extras").$type<ScoreExtras>().notNull().default(sql`'{}'::jsonb`),
    /** id Clerk de quem lançou, ou "code:<id>" quando veio da mesa. */
    submittedBy: text("submitted_by").notNull(),
    /** Nome mostrado no histórico ("Mesa 1 · Ana"). */
    submittedByLabel: text("submitted_by_label").notNull(),
    ...timestamps,
  },
  (t) => [
    // Garante, no banco, que uma equipe só tem uma nota por rodada — duas
    // mesas enviando ao mesmo tempo não conseguem duplicar.
    unique("scores_team_round_unique").on(t.teamId, t.roundId),
    index("scores_event_idx").on(t.eventId),
  ],
);

/* ------------------------------------------ partidas de alianças (FTC) */

/**
 * Partidas do formato de alianças (events.format = "alliance"). Cada partida
 * tem a aliança vermelha e, no modo versus, a azul; o resultado guarda a
 * súmula de cada aliança e o placar recalculado no servidor (lib/alliance.ts).
 */
export const matches = pgTable(
  "matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Número da classificatória (Q1, Q2...). */
    number: integer("number").notNull(),
    field: text("field"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    red: jsonb("red").$type<AllianceSlot[]>().notNull(),
    blue: jsonb("blue").$type<AllianceSlot[]>().notNull().default(sql`'[]'::jsonb`),
    /** scheduled = sem resultado · pending = aguardando aprovação · final = vale para o ranking. */
    status: matchStatusEnum("status").notNull().default("scheduled"),
    redScore: doublePrecision("red_score"),
    blueScore: doublePrecision("blue_score"),
    result: jsonb("result").$type<MatchResult>(),
    confirmedByTeams: boolean("confirmed_by_teams").notNull().default(false),
    submittedBy: text("submitted_by"),
    submittedByLabel: text("submitted_by_label"),
    ...timestamps,
  },
  (t) => [unique("matches_event_number_unique").on(t.eventId, t.number), index("matches_event_idx").on(t.eventId)],
);

/* --------------------------------------------------------- atividade */

export type ActivityPayload = {
  team?: string;
  round?: string;
  points?: number;
  previous?: number;
  by?: string;
  message?: string;
  /** Unidade/casas quando diferem das do evento (desafio extra). */
  unit?: string;
  decimals?: number;
};

/** Linha do tempo do evento: alimenta o letreiro do telão e a auditoria. */
export const activity = pgTable(
  "activity",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    payload: jsonb("payload").$type<ActivityPayload>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_event_idx").on(t.eventId, t.id)],
);

/* ------------------------------------------- templates de desafio */

/** Desafios salvos pelo usuário para reutilizar em outros eventos. */
export const challengeTemplates = pgTable(
  "challenge_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    type: text("type").notNull(),
    definition: jsonb("definition").$type<Challenge>().notNull(),
    ...timestamps,
  },
  (t) => [index("challenge_templates_owner_idx").on(t.ownerId)],
);

/** Rubricas salvas pelo usuário. Cada evento guarda a própria cópia. */
export const rubricTemplates = pgTable(
  "rubric_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    weight: doublePrecision("weight").notNull().default(1),
    definition: jsonb("definition").$type<RubricDefinition>().notNull(),
    ...timestamps,
  },
  (t) => [index("rubric_templates_owner_idx").on(t.ownerId)],
);

/** Eventos salvos como ponto de partida: só a configuração (lib/events/blueprint.ts). */
export const eventTemplates = pgTable(
  "event_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    blueprint: jsonb("blueprint").$type<EventBlueprint>().notNull(),
    ...timestamps,
  },
  (t) => [index("event_templates_owner_idx").on(t.ownerId)],
);

/* ------------------------------------------- preferências do usuário */

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id").primaryKey(),
  prefs: jsonb("prefs").$type<Partial<UserPrefs>>().notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------- avaliação por rubricas (salas) */

/**
 * Rubricas do evento ("Projeto de Inovação", "Design do Robô"...).
 * A definição (escala, seções, critérios) fica em jsonb; ver lib/rubric.ts.
 */
export const rubrics = pgTable(
  "rubrics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    definition: jsonb("definition").$type<RubricDefinition>().notNull(),
    /** Peso na classificação geral da avaliação. */
    weight: doublePrecision("weight").notNull().default(1),
    position: integer("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [unique("rubrics_event_name_unique").on(t.eventId, t.name), index("rubrics_event_idx").on(t.eventId)],
);

/**
 * Salas de avaliação. Cada sala aplica algumas rubricas e, com o evento ao
 * vivo, tem um código para os avaliadores entrarem sem conta (mesma regra
 * dos códigos de mesa: nasce na ativação, some ao sair do ar).
 */
export const judgingRooms = pgTable(
  "judging_rooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Rubricas aplicadas nesta sala (vazio = todas do evento). */
    rubricIds: jsonb("rubric_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    code: text("code"),
    active: boolean("active").notNull().default(true),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("judging_rooms_code_unique").on(t.code),
    unique("judging_rooms_event_name_unique").on(t.eventId, t.name),
    index("judging_rooms_event_idx").on(t.eventId),
  ],
);

/** Horário de uma equipe em uma sala (o cronograma da avaliação). */
export const judgingSessions = pgTable(
  "judging_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => judgingRooms.id, { onDelete: "set null" }),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    durationMin: integer("duration_min").notNull().default(30),
    status: judgingSessionStatusEnum("status").notNull().default("scheduled"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("judging_sessions_event_idx").on(t.eventId, t.startsAt), index("judging_sessions_room_idx").on(t.roomId)],
);

/** Uma rubrica preenchida para uma equipe em uma sessão. */
export const rubricEvaluations = pgTable(
  "rubric_evaluations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => judgingSessions.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    rubricId: uuid("rubric_id")
      .notNull()
      .references(() => rubrics.id, { onDelete: "cascade" }),
    scores: jsonb("scores").$type<EvaluationScores>().notNull().default(sql`'{}'::jsonb`),
    comments: jsonb("comments").$type<EvaluationComments>().notNull().default(sql`'{}'::jsonb`),
    feedback: jsonb("feedback").$type<EvaluationFeedback>().notNull().default(sql`'{}'::jsonb`),
    /** Soma ponderada dos níveis e o máximo possível (recalculados no servidor). */
    total: doublePrecision("total").notNull().default(0),
    maxTotal: doublePrecision("max_total").notNull().default(0),
    status: evaluationStatusEnum("status").notNull().default("draft"),
    /** id Clerk, ou "room:<id>" quando veio de um código de sala. */
    submittedBy: text("submitted_by").notNull(),
    submittedByLabel: text("submitted_by_label").notNull(),
    /** Ficha enviada e fechada: no máximo uma por equipe e rubrica. Reabrir tira a marca. */
    sealed: boolean("sealed").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("rubric_evaluations_one_answer").on(t.teamId, t.rubricId).where(sql`${t.sealed}`),
    // Uma ficha por rubrica em cada sessão: dois avaliadores na mesma sala
    // editam a mesma ficha em vez de duplicar.
    unique("rubric_evaluations_session_rubric_unique").on(t.sessionId, t.rubricId),
    index("rubric_evaluations_event_idx").on(t.eventId),
  ],
);

export type EventRow = typeof events.$inferSelect;
export type EventSettingsRow = typeof eventSettings.$inferSelect;
export type TeamRow = typeof teams.$inferSelect;
export type RoundRow = typeof rounds.$inferSelect;
export type ScoreRow = typeof scores.$inferSelect;
export type MemberRow = typeof eventMembers.$inferSelect;
export type AccessCodeRow = typeof accessCodes.$inferSelect;
export type ActivityRow = typeof activity.$inferSelect;
export type TemplateRow = typeof challengeTemplates.$inferSelect;
export type RubricRow = typeof rubrics.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type JudgingRoomRow = typeof judgingRooms.$inferSelect;
export type JudgingSessionRow = typeof judgingSessions.$inferSelect;
export type RubricEvaluationRow = typeof rubricEvaluations.$inferSelect;

/* ----------------------------------------------- registro de códigos */

/**
 * Registro global dos códigos ao vivo (público, mesa e sala de avaliação).
 * A chave primária é o próprio código: é isto que garante que, com muitos
 * eventos ativando ao mesmo tempo, um código nunca aponte para dois lugares.
 * A reserva e a gravação do código na mesa/sala acontecem na MESMA instrução
 * SQL (ver lib/live-codes.ts), então todo código gravado tem a sua linha aqui.
 */
export const liveCodes = pgTable(
  "live_codes",
  {
    code: text("code").primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** public = events.id · mesa = access_codes.id · room = judging_rooms.id */
    kind: text("kind").$type<"public" | "mesa" | "room">().notNull(),
    refId: uuid("ref_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("live_codes_event_idx").on(t.eventId), index("live_codes_ref_idx").on(t.kind, t.refId)],
);

export type LiveCodeRow = typeof liveCodes.$inferSelect;

/* ------------------------------------------- cerimônia de premiação */

/**
 * Fica fora de event_settings de propósito: `deck` tem as vencedoras, e
 * event_settings é lido para montar o que o público recebe. O telão só vê o
 * recorte do passo atual (lib/awards/awards.ts → awardsView).
 */
export const eventAwards = pgTable("event_awards", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  deck: jsonb("deck").$type<AwardsDeck>().notNull(),
  /** Slide e passo no telão. null = cerimônia fora do ar. */
  live: jsonb("live").$type<AwardsCursor>(),
  /** Sobe a cada gravação do deck: detecta duas pessoas editando juntas. */
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* --------------------------------------------------------- cronograma */

/**
 * Cronograma do evento. `config` guarda dias, cronogramas, locais próprios e
 * exceções justificadas (lib/schedule/types.ts). `version` é a trava da edição
 * simultânea: toda gravação confere e sobe este número na mesma instrução SQL
 * (lib/schedule/store.ts). Um gatilho aqui sobe events.revision.
 */
export const eventSchedule = pgTable(
  "event_schedule",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Endereço público: /programacao/SLUG. Vale com o evento fora do ar. */
    slug: text("slug").notNull(),
    published: boolean("published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** true = o público acompanha cada mudança; false = vê a última versão publicada. */
    liveUpdates: boolean("live_updates").notNull().default(true),
    publishedView: jsonb("published_view").$type<PublicSchedule>(),
    /** Faixa "agora / a seguir" no telão. */
    showOnScreen: boolean("show_on_screen").notNull().default(false),
    config: jsonb("config").$type<ScheduleConfig>().notNull(),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (t) => [unique("event_schedule_slug_unique").on(t.slug)],
);

/** Atividades, pausas e blocos. Partidas e sessões ficam nas próprias tabelas. */
export const scheduleItems = pgTable(
  "schedule_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Ids dentro de event_schedule.config (tracks e days). */
    trackId: text("track_id").notNull(),
    dayId: text("day_id"),
    type: text("type").$type<ItemType>().notNull(),
    kind: text("kind").$type<Kind>().notNull(),
    parentId: uuid("parent_id").references((): AnyPgColumn => scheduleItems.id, { onDelete: "set null" }),
    seriesId: uuid("series_id"),
    title: text("title").notNull(),
    description: text("description"),
    /** Observação interna: nunca sai do hub. */
    notes: text("notes"),
    /** Minutos desde a meia-noite, no fuso do evento. */
    startMin: integer("start_min"),
    endMin: integer("end_min"),
    venues: jsonb("venues").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    category: text("category"),
    teamIds: jsonb("team_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    people: jsonb("people").$type<Person[]>().notNull().default(sql`'[]'::jsonb`),
    scope: jsonb("scope").$type<BreakScope>(),
    roundId: uuid("round_id").references(() => rounds.id, { onDelete: "set null" }),
    status: text("status").$type<StoredStatus>().notNull().default("scheduled"),
    statusNote: text("status_note"),
    delayMin: integer("delay_min").notNull().default(0),
    public: boolean("public").notNull().default(true),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (t) => [
    index("schedule_items_event_idx").on(t.eventId, t.dayId, t.startMin),
    index("schedule_items_parent_idx").on(t.parentId),
    check("schedule_items_time_check", sql`(${t.startMin} IS NULL AND ${t.endMin} IS NULL) OR (${t.startMin} >= 0 AND ${t.endMin} <= 1440 AND ${t.endMin} > ${t.startMin})`),
  ],
);

/** Histórico de alterações do cronograma. */
export const scheduleLog = pgTable(
  "schedule_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Id da atividade, "match:<id>" ou "session:<id>". Sem chave: sobrevive à exclusão. */
    itemId: text("item_id"),
    action: text("action").notNull(),
    title: text("title").notNull(),
    changes: jsonb("changes").$type<LogChanges>().notNull(),
    reason: text("reason"),
    by: text("by").notNull(),
    byLabel: text("by_label").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("schedule_log_event_idx").on(t.eventId, t.id)],
);

export type EventScheduleRow = typeof eventSchedule.$inferSelect;
export type ScheduleItemRow = typeof scheduleItems.$inferSelect;

/* ---------------------------------------------------------- discursos */

/** Impressão e o link com todos os discursos liberados do evento. */
export const eventSpeechSettings = pgTable(
  "event_speech_settings",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    /** /discurso/SLUG: abre a lista de todos os discursos do evento. */
    slug: text("slug").notNull(),
    shared: boolean("shared").notNull().default(false),
    print: jsonb("print").$type<Partial<SpeechPrint>>().notNull().default(sql`'{}'::jsonb`),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("event_speech_settings_slug_unique").on(t.slug)],
);

/**
 * Discursos. `winner` é sigiloso: só sai do hub com `reveal` ligado
 * (lib/speeches/speech.ts → readySpeech). Sem gatilho de revisão: nada daqui
 * chega ao telão.
 */
export const speeches = pgTable(
  "speeches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    kind: text("kind").$type<SpeechKind>().notNull(),
    title: text("title").notNull(),
    award: text("award").notNull().default(""),
    speaker: text("speaker").notNull().default(""),
    winner: text("winner").notNull().default(""),
    reveal: boolean("reveal").notNull().default(false),
    tip: text("tip").notNull().default(""),
    body: text("body").notNull().default(""),
    /** /discurso/SLUG: link só deste discurso. */
    slug: text("slug").notNull(),
    shared: boolean("shared").notNull().default(false),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (t) => [unique("speeches_slug_unique").on(t.slug), index("speeches_event_idx").on(t.eventId, t.position)],
);

export type SpeechRow = typeof speeches.$inferSelect;

/* ------------------------------------------- credenciamento e chamados */

/** Itens conferidos na chegada e o link para voluntários. */
export const eventCheckin = pgTable(
  "event_checkin",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    /** /credenciamento/SLUG, sem conta, enquanto `shared`. */
    slug: text("slug").notNull(),
    shared: boolean("shared").notNull().default(false),
    steps: jsonb("steps").$type<CheckinStep[]>().notNull(),
  },
  (t) => [unique("event_checkin_slug_unique").on(t.slug)],
);

/** Chegada de cada equipe. Sem linha = ainda não chegou. */
export const teamCheckins = pgTable(
  "team_checkins",
  {
    teamId: uuid("team_id")
      .primaryKey()
      .references(() => teams.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    arrivedAt: timestamp("arrived_at", { withTimezone: true }),
    people: integer("people"),
    /** Itens conferidos: { id do item: true }. */
    done: jsonb("done").$type<Record<string, boolean>>().notNull().default(sql`'{}'::jsonb`),
    note: text("note").notNull().default(""),
    byLabel: text("by_label").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("team_checkins_event_idx").on(t.eventId)],
);

/** Pedidos de ajuda das mesas e salas. Nada daqui chega ao telão. */
export const helpCalls = pgTable(
  "help_calls",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** "code:<id>", "room:<id>" ou id Clerk: quem pediu. */
    callerId: text("caller_id").notNull(),
    callerLabel: text("caller_label").notNull(),
    kind: text("kind").$type<HelpKind>().notNull(),
    note: text("note").notNull().default(""),
    status: text("status").$type<HelpStatus>().notNull().default("open"),
    takenByLabel: text("taken_by_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    takenAt: timestamp("taken_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    // Um pedido aberto por mesa ou sala: tocar duas vezes não duplica a fila.
    uniqueIndex("help_calls_one_active").on(t.eventId, t.callerId).where(sql`${t.status} IN ('open', 'taken')`),
    index("help_calls_event_idx").on(t.eventId, t.createdAt),
  ],
);

/* ------------------------------------------- rubricas para voluntários */

/** Link que abre uma rubrica para voluntários, sem conta. Ver lib/judging/sheets.ts. */
export const rubricLinks = pgTable("rubric_links", {
  rubricId: uuid("rubric_id")
    .primaryKey()
    .references(() => rubrics.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  shared: boolean("shared").notNull().default(false),
});

/* --------------------------------------------------- resumo pós-evento */

/** Anotações da organização no resumo. O resto dele é calculado (lib/recap). */
export const recapNotes = pgTable(
  "recap_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Quesito e tipo: ver AREAS e NOTE_KINDS em lib/recap/recap.ts. */
    area: text("area").notNull(),
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    byLabel: text("by_label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("recap_notes_event_idx").on(t.eventId, t.createdAt)],
);

/* ------------------------------------------- inscrição de equipes */

/** Página pública de inscrição (/inscricao/SLUG). Fechar não troca o endereço. */
export const eventRegistration = pgTable("event_registration", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  open: boolean("open").notNull().default(false),
  autoApprove: boolean("auto_approve").notNull().default(false),
  /** Vagas do evento, contando as equipes já cadastradas. null = só o limite do ShowLive. */
  maxTeams: integer("max_teams"),
  closesAt: timestamp("closes_at", { withTimezone: true }),
  info: text("info").notNull().default(""),
  rulesUrl: text("rules_url"),
  contact: text("contact").notNull().default(""),
  /** Perguntas da organização (lib/registration/form.ts). null = formulário padrão. */
  form: jsonb("form").$type<FormConfig>(),
});

/**
 * Pedidos de inscrição, com o contato do responsável. Só admins leem: nada
 * daqui vai ao snapshot. Gravados por showlive_register_team (migração 0018).
 */
export const teamRegistrations = pgTable(
  "team_registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Endereço secreto em que a equipe acompanha o pedido. */
    token: text("token").notNull().unique(),
    name: text("name").notNull(),
    number: text("number"),
    organization: text("organization"),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    people: integer("people"),
    note: text("note").notNull().default(""),
    /** Respostas com a pergunta junto: mudar o formulário depois não apaga o sentido delas. */
    answers: jsonb("answers").$type<Answer[]>().notNull().default(sql`'[]'::jsonb`),
    /** Versão do código de conduta aceita. null = o evento não pedia. */
    conductVersion: integer("conduct_version"),
    status: text("status").$type<RegistrationStatus>().notNull(),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    decidedByLabel: text("decided_by_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("team_registrations_one_active").on(t.eventId, sql`lower(${t.name})`).where(sql`${t.status} IN ('pending', 'waitlist')`),
    index("team_registrations_event_idx").on(t.eventId, t.createdAt),
  ],
);

/* ------------------------------------------- conduta */

export const eventConduct = pgTable("event_conduct", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  body: text("body").notNull(),
  contact: text("contact").notNull().default(""),
  /** Sobe quando o texto muda: a inscrição guarda qual versão foi aceita. */
  version: integer("version").notNull().default(1),
});

/** Ocorrências de conduta. Só admins leem; não mexem em nota nem vão ao telão. */
export const conductReports = pgTable(
  "conduct_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    /** Nome da equipe na hora do registro, ou "Público". */
    about: text("about").notNull(),
    kind: text("kind").$type<ConductKind>().notNull(),
    action: text("action").$type<ConductAction>().notNull(),
    note: text("note").notNull(),
    byLabel: text("by_label").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("conduct_reports_event_idx").on(t.eventId, t.createdAt)],
);

/* ------------------------------------------- página pública */

/** /evento/SLUG. Só existe para o público enquanto estiver publicada. */
export const eventPage = pgTable("event_page", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  published: boolean("published").notNull().default(false),
  config: jsonb("config").$type<PageConfig>().notNull(),
});

/* ------------------------------------------- operação do evento */

/** Planta do local. O público só vê com `public`, dentro da página do evento. */
export const eventMap = pgTable("event_map", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id, { onDelete: "cascade" }),
  config: jsonb("config").$type<MapConfig>().notNull(),
  public: boolean("public").notNull().default(false),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Só os locais com alguma ocorrência. Sem linha = funcionando. */
export const venueStatus = pgTable(
  "venue_status",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** O id do local no cronograma ("table:<id>", "field:Arena 1"...). */
    venueId: text("venue_id").notNull(),
    status: text("status").$type<VenueState>().notNull(),
    note: text("note").notNull().default(""),
    byLabel: text("by_label").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "venue_status_pk", columns: [t.eventId, t.venueId] })],
);

/** Sinal de vida das mesas e salas: quem está com a tela aberta agora. */
export const stationPresence = pgTable(
  "station_presence",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** "code:<id>", "room:<id>" ou id Clerk. */
    whoId: text("who_id").notNull(),
    label: text("label").notNull(),
    kind: text("kind").$type<"mesa" | "banca">().notNull(),
    busy: boolean("busy").notNull().default(false),
    detail: text("detail").notNull().default(""),
    /** Envios guardados no aparelho, esperando a internet voltar. */
    queued: integer("queued").notNull().default(0),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "station_presence_pk", columns: [t.eventId, t.whoId] })],
);

/** Chamada de uma equipe para um compromisso do cronograma. */
export const teamCalls = pgTable(
  "team_calls",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    entryId: text("entry_id").notNull(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    status: text("status").$type<"called" | "here" | "absent">().notNull(),
    times: integer("times").notNull().default(1),
    title: text("title").notNull().default(""),
    place: text("place").notNull().default(""),
    calledAt: timestamp("called_at", { withTimezone: true }).notNull().defaultNow(),
    byLabel: text("by_label").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "team_calls_pk", columns: [t.eventId, t.entryId, t.teamId] })],
);

/** Prêmios: critérios, elegibilidade e decisão. As vencedoras só saem daqui pela cerimônia ou pela página, quando liberadas. */
export const prizes = pgTable(
  "prizes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    config: jsonb("config").$type<PrizeConfig>().notNull(),
    winners: jsonb("winners").$type<PrizeWinner[]>().notNull().default(sql`'[]'::jsonb`),
    decided: boolean("decided").notNull().default(false),
    /** Justificativa, quando a decisão foge do resultado ou da elegibilidade. */
    reason: text("reason").notNull().default(""),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("prizes_event_idx").on(t.eventId, t.position)],
);

/** Envios feitos sem internet. "conflict" espera a decisão da organização: nada é descartado sozinho. */
export const offlineOps = pgTable(
  "offline_ops",
  {
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    kind: text("kind").$type<OfflinePayload["kind"]>().notNull(),
    outcome: text("outcome").$type<"applied" | "conflict" | "discarded">().notNull(),
    reason: text("reason").notNull().default(""),
    title: text("title").notNull().default(""),
    /** Resultado calculado no servidor a partir da súmula guardada. */
    sent: text("sent").notNull().default(""),
    payload: jsonb("payload").$type<OfflinePayload>().notNull(),
    byId: text("by_id").notNull(),
    byLabel: text("by_label").notNull(),
    madeAt: timestamp("made_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("offline_ops_event_idx").on(t.eventId, t.outcome, t.createdAt)],
);
