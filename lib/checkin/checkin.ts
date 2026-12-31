/** Credenciamento das equipes: tipos e regras puras. */

export interface CheckinStep {
  id: string;
  label: string;
}
export const DEFAULT_STEPS: CheckinStep[] = [
  { id: "forms", label: "Autorizações entregues" },
  { id: "kit", label: "Kit e crachás entregues" },
  { id: "robot", label: "Robô inspecionado" },
];
export const MAX_STEPS = 8;

export interface CheckinTeam {
  id: string;
  name: string;
  number: string | null;
  organization: string | null;
  arrivedAt: number | null;
  people: number | null;
  done: Record<string, boolean>;
  note: string;
  by: string;
}
export interface CheckinPatch {
  arrived?: boolean;
  step?: { id: string; on: boolean };
  people?: number | null;
  note?: string;
}
export type CheckinState = "missing" | "pending" | "ready";

/** Não chegou · chegou com pendência · tudo certo. */
export const stateOf = (t: Pick<CheckinTeam, "arrivedAt" | "done">, steps: CheckinStep[]): CheckinState => (t.arrivedAt === null ? "missing" : steps.every((s) => t.done[s.id]) ? "ready" : "pending");

export function cleanSteps(raw: { id?: string; label: string }[], newId: () => string): CheckinStep[] {
  const out: CheckinStep[] = [];
  for (const r of raw.slice(0, MAX_STEPS)) {
    const label = String(r?.label ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!label || out.some((x) => x.label.toLowerCase() === label.toLowerCase())) continue;
    const id = typeof r.id === "string" && /^[a-z0-9]{2,12}$/.test(r.id) && !out.some((x) => x.id === r.id) ? r.id : newId();
    out.push({ id, label });
  }
  return out;
}

export interface CheckinData {
  event: string;
  steps: CheckinStep[];
  teams: CheckinTeam[];
}
