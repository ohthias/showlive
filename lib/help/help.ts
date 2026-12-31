/** Chamados das mesas e salas: tipos e regras puras. */

export type HelpKind = "referee" | "tech" | "supplies" | "health" | "other";
export type HelpStatus = "open" | "taken" | "done" | "cancelled";

export const HELP_KINDS: Record<HelpKind, { label: string; hint: string }> = {
  referee: { label: "Dúvida de regra", hint: "Juiz-chefe ou coordenação" },
  tech: { label: "Problema técnico", hint: "Arena, tablet, som ou internet" },
  supplies: { label: "Falta material", hint: "Peças, papel, água" },
  health: { label: "Saúde ou segurança", hint: "Vai para o topo da fila" },
  other: { label: "Outro pedido", hint: "Escreva o que precisa" },
};

export interface HelpCall {
  id: string;
  caller: string;
  kind: HelpKind;
  note: string;
  status: HelpStatus;
  takenBy: string | null;
  createdAt: number;
  takenAt: number | null;
  closedAt: number | null;
}

/** Saúde primeiro; depois quem ninguém atendeu; depois quem espera há mais tempo. */
export const queueOrder = (a: HelpCall, b: HelpCall) =>
  Number(b.kind === "health") - Number(a.kind === "health") || Number(a.status === "taken") - Number(b.status === "taken") || a.createdAt - b.createdAt;

export function waited(from: number, to: number) {
  const m = Math.floor(Math.max(0, to - from) / 60_000);
  return m < 1 ? "agora" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

/** Tempo médio até alguém assumir, em minutos (null sem dados). */
export function averageResponse(calls: HelpCall[]): number | null {
  const t = calls.filter((c) => c.takenAt !== null).map((c) => c.takenAt! - c.createdAt);
  return t.length ? Math.round((t.reduce((a, b) => a + b, 0) / t.length / 60_000) * 10) / 10 : null;
}
