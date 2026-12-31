/**
 * Cronograma do evento: tipos e rótulos. Tudo aqui é serializável e serve
 * tanto ao servidor quanto às telas.
 *
 * Horários são guardados como "minutos desde a meia-noite" dentro de um dia do
 * evento. O dia guarda a data; o fuso fica na configuração. Assim, trocar a
 * data de um dia leva a programação inteira junto, sem recalcular nada.
 */

export type ItemType = "activity" | "break" | "block";
export type StoredStatus = "scheduled" | "running" | "done" | "cancelled" | "suspended";
/** O que aparece na tela: "próxima" e "atrasada" são deduzidas do relógio. */
export type ShownStatus = StoredStatus | "next" | "late";
export type Visibility = "public" | "internal";

export const STATUS_LABEL: Record<ShownStatus, string> = {
  scheduled: "Agendada",
  next: "Próxima",
  running: "Em andamento",
  done: "Concluída",
  late: "Atrasada",
  cancelled: "Cancelada",
  suspended: "Suspensa",
};

interface KindInfo {
  label: string;
  type: ItemType;
  /** Duração sugerida ao criar (min). */
  min: number;
  /** Já nasce interno (não aparece para o público). */
  internal?: boolean;
  /** Pausa que normalmente vale só para alguns espaços. */
  partial?: boolean;
}

export const KINDS = {
  // atividades
  match: { label: "Partidas", type: "activity", min: 30 },
  practice: { label: "Treino e calibração", type: "activity", min: 30 },
  judging: { label: "Avaliação", type: "activity", min: 30 },
  presentation: { label: "Apresentação", type: "activity", min: 20 },
  checkin: { label: "Credenciamento", type: "activity", min: 60 },
  briefing: { label: "Reunião de equipes", type: "activity", min: 20 },
  workshop: { label: "Oficina ou palestra", type: "activity", min: 60 },
  setup: { label: "Montagem", type: "activity", min: 60, internal: true },
  other: { label: "Outra atividade", type: "activity", min: 30 },
  // pausas e momentos especiais
  breakfast: { label: "Café da manhã", type: "break", min: 30 },
  lunch: { label: "Almoço", type: "break", min: 60 },
  dinner: { label: "Jantar", type: "break", min: 60 },
  coffee: { label: "Coffee break", type: "break", min: 20 },
  rest: { label: "Descanso", type: "break", min: 15 },
  opening: { label: "Cerimônia de abertura", type: "break", min: 45 },
  closing: { label: "Cerimônia de encerramento", type: "break", min: 45 },
  awards: { label: "Premiação", type: "break", min: 60 },
  cultural: { label: "Apresentação cultural", type: "break", min: 30 },
  meeting: { label: "Reunião da organização", type: "break", min: 30, internal: true, partial: true },
  maintenance: { label: "Preparação das arenas", type: "break", min: 20, internal: true, partial: true },
  // agrupadores
  block: { label: "Bloco", type: "block", min: 120 },
  stage: { label: "Etapa", type: "block", min: 240 },
  session: { label: "Sessão", type: "block", min: 90 },
  period: { label: "Período", type: "block", min: 240 },
} as const satisfies Record<string, KindInfo>;

export type Kind = keyof typeof KINDS;
export const kindInfo = (k: Kind): KindInfo => KINDS[k];
export const kindsOf = (type: ItemType) => (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].type === type);

/* ------------------------------------------------------ configuração */

export interface EventDay {
  id: string;
  /** AAAA-MM-DD, no fuso do evento. */
  date: string;
  label: string;
  /** Abertura, início das atividades e encerramento, em minutos. */
  open: number;
  start: number;
  close: number;
}

/**
 * Um cronograma dentro do evento. Os de origem "matches" e "judging" não têm
 * atividades próprias: mostram as partidas e as sessões de avaliação que já
 * existem no evento.
 */
export interface Track {
  id: string;
  name: string;
  source: "manual" | "matches" | "judging";
  visibility: Visibility;
}

export type VenueKind = "arena" | "table" | "room" | "stage" | "area";
export const VENUE_KIND_LABEL: Record<VenueKind, string> = { arena: "Arena", table: "Mesa", room: "Sala", stage: "Palco", area: "Espaço" };

/**
 * Local. `custom` = cadastrado no cronograma. Os demais vêm do próprio evento
 * (arenas da OBR, mesas, campos das partidas e salas de avaliação) e nunca são
 * copiados: renomear a sala muda o nome aqui também.
 */
export interface Venue {
  id: string;
  name: string;
  kind: VenueKind;
  custom?: boolean;
}

export interface ExceptionEntry {
  reason: string;
  by: string;
  at: number;
}

export interface ScheduleConfig {
  timezone: string;
  /** Intervalo mínimo entre compromissos da mesma equipe (min). */
  minGap: number;
  /** Duração considerada para cada partida de alianças (min). */
  matchMin: number;
  /** auto = o relógio inicia e conclui; manual = só quando alguém marca. */
  flow: "auto" | "manual";
  /** Apuradores podem mudar o andamento das atividades. */
  scorersCanUpdate: boolean;
  days: EventDay[];
  tracks: Track[];
  venues: Venue[];
  /** Conflitos aceitos com justificativa, pela chave do conflito. */
  exceptions: Record<string, ExceptionEntry>;
}

/* -------------------------------------------------------- atividades */

export interface Person {
  /** Id do vínculo em event_members, quando é alguém da organização. */
  id?: string;
  name: string;
}

export interface BreakScope {
  /** all = o evento inteiro para. */
  mode: "all" | "some";
  venues: string[];
  categories: string[];
}

export interface ScheduleItem {
  id: string;
  trackId: string;
  dayId: string | null;
  type: ItemType;
  kind: Kind;
  parentId: string | null;
  /** Pausas repetidas em vários dias compartilham a mesma série. */
  seriesId: string | null;
  title: string;
  description: string | null;
  /** Observação interna: nunca sai do hub. */
  notes: string | null;
  start: number | null;
  end: number | null;
  venues: string[];
  category: string | null;
  teamIds: string[];
  people: Person[];
  /** Só em pausas. */
  scope: BreakScope | null;
  roundId: string | null;
  status: StoredStatus;
  /** Motivo do atraso, da suspensão ou do cancelamento (público). */
  statusNote: string | null;
  /** Atraso acumulado: horário original = start - delay. */
  delay: number;
  public: boolean;
  version: number;
}

/** Partida de alianças (tabela matches), como o cronograma precisa dela. */
export interface MatchSource {
  id: string;
  number: number;
  field: string | null;
  at: number | null;
  teamIds: string[];
  status: "scheduled" | "pending" | "final";
}

/** Sessão de avaliação (tabela judging_sessions). */
export interface SessionSource {
  id: string;
  teamId: string;
  roomId: string | null;
  at: number | null;
  min: number;
  status: "scheduled" | "in_progress" | "done" | "absent";
  notes: string | null;
}

export interface ScheduleState {
  config: ScheduleConfig;
  items: ScheduleItem[];
  matches: MatchSource[];
  sessions: SessionSource[];
  /** Locais que vêm do evento (sem os cadastrados no cronograma). */
  eventVenues: Venue[];
  teams: { id: string; name: string; number: string | null }[];
}

/** Uma linha do cronograma unificado, venha de onde vier. */
export interface Entry extends ScheduleItem {
  source: "item" | "match" | "session";
}

/* --------------------------------------------------------- conflitos */

export type IssueRule =
  | "venue_overlap"
  | "team_overlap"
  | "break_overlap"
  | "outside_hours"
  | "person_overlap"
  | "short_gap"
  | "before_start"
  | "outside_block"
  | "outside_days"
  | "no_time"
  | "no_venue"
  | "unknown_venue";

export type Severity = "block" | "warn" | "info";

export interface Issue {
  key: string;
  rule: IssueRule;
  severity: Severity;
  message: string;
  ids: string[];
  dayId: string | null;
  /** Preenchido quando a organização aceitou a exceção. */
  excused?: ExceptionEntry;
}

export const RULE_LABEL: Record<IssueRule, string> = {
  venue_overlap: "Local ocupado",
  team_overlap: "Equipe em dois lugares",
  break_overlap: "Durante uma pausa",
  outside_hours: "Fora do funcionamento",
  person_overlap: "Responsável em dois lugares",
  short_gap: "Intervalo curto",
  before_start: "Antes do início das atividades",
  outside_block: "Fora do bloco",
  outside_days: "Fora dos dias do evento",
  no_time: "Sem dia ou horário",
  no_venue: "Sem local",
  unknown_venue: "Local removido",
};

/* --------------------------------------------------------- histórico */

export type LogChanges = Record<string, [unknown, unknown]>;
export interface LogEntry {
  id: number;
  itemId: string | null;
  action: string;
  title: string;
  changes: LogChanges;
  reason: string | null;
  by: string;
  at: number;
}

export const LIMITS = { days: 60, tracks: 12, venues: 60, items: 1500, title: 100, description: 600, notes: 600, reason: 200, perOp: 400 } as const;
