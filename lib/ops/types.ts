import type { ShownStatus, VenueKind } from "@/lib/schedule/types";

export type VenueState = "attention" | "down";
export type CallStatus = "called" | "here" | "absent";

/** Um compromisso com horário real, venha do cronograma, das partidas, das sessões ou da rodada atual. */
export interface OpsEntry {
  id: string;
  title: string;
  kind: string;
  isBreak: boolean;
  venueIds: string[];
  teamIds: string[];
  /** Instantes (ms) ou null sem horário. */
  from: number | null;
  to: number | null;
  status: ShownStatus;
  /** Quando o resultado entrou, se já entrou. */
  doneAt: number | null;
  /** Pode ser movido pelo cronograma. */
  movable: boolean;
}
export interface TeamCall {
  entryId: string;
  teamId: string;
  status: CallStatus;
  times: number;
  calledAt: number;
  by: string;
}
export interface Station {
  whoId: string;
  label: string;
  kind: "mesa" | "banca";
  /** null = nunca abriu a tela. */
  seenAt: number | null;
  busy: boolean;
  detail: string;
  queued: number;
}
export interface VenueInfo {
  id: string;
  name: string;
  kind: VenueKind;
  state: VenueState | null;
  note: string;
  by: string;
  since: number | null;
}
export interface OpsCall {
  id: string;
  caller: string;
  callerId: string;
  kind: string;
  kindLabel: string;
  note: string;
  taken: string | null;
  at: number;
}
export interface OfflineConflict {
  id: string;
  title: string;
  sent: string;
  current: string;
  reason: string;
  by: string;
  madeAt: number;
}

/** Tudo o que a central, a fila e o assistente leem. Serializável, só para a organização. */
export interface OpsData {
  event: { id: string; name: string; status: "draft" | "live" | "finished"; code: string | null };
  now: number;
  timezone: string;
  /** Existe cronograma montado (dá para adiar e mover por ele). */
  hasSchedule: boolean;
  minGap: number;
  entries: OpsEntry[];
  /** Fechamento de hoje pelo cronograma (ms). */
  closesAt: number | null;
  teams: { id: string; name: string; number: string | null }[];
  /** null = o credenciamento não está sendo usado, então ninguém é "ausente". */
  arrived: string[] | null;
  calls: TeamCall[];
  venues: VenueInfo[];
  stations: Station[];
  help: OpsCall[];
  helpClosed: { caller: string; kindLabel: string; minutes: number | null }[];
  /** Resultados esperando aprovação: quantos e desde quando. */
  pending: { count: number; oldest: number | null };
  conflicts: OfflineConflict[];
  /** Só admins recebem; null para os outros. */
  conduct: { about: string; kind: string; action: string; at: number }[] | null;
  progress: { done: number; total: number; label: string };
}
