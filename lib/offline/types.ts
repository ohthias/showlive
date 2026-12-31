/** O que uma mesa pode guardar no aparelho enquanto está sem internet. */
export type OfflinePayload =
  | { kind: "score"; teamId: string; roundId: string; responses: unknown; teamConfirmed: boolean }
  | { kind: "match"; matchId: string; red: unknown; blue: unknown; flags: Record<string, string>; confirmed: boolean };

export interface OutboxItem {
  id: string;
  /** Relógio do servidor estimado na hora do envio (ms). */
  madeAt: number;
  title: string;
  /** Resultado mostrado na mesa. O servidor calcula de novo. */
  value: string;
  points: number | null;
  payload: OfflinePayload;
  /** Por que ainda não entrou ("envios pausados"). */
  waiting?: string;
}

/** applied: gravado · conflict: guardado para a organização decidir · waiting: tenta de novo depois. */
export type SyncOutcome = { id: string; status: "applied" | "conflict" | "waiting"; message: string };
export const MAX_SYNC = 20;
