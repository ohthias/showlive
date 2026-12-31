import type { EventRow } from "@/db/schema";
import { sanitizeLeague } from "@/lib/obr/obr";

/**
 * O que impede um evento de ir ao vivo. É a ÚNICA regra: o fio da preparação
 * (lib/hub/thread.ts) e setEventStatus usam estas funções, então a tela nunca
 * oferece o que o servidor recusa.
 */
export interface Blocker {
  step: "teams" | "rules";
  message: string;
}

/** Problema nas regras do formato, ou null. FLL e Future Edition já vêm prontas. */
export function rulesProblem(event: Pick<EventRow, "format" | "challenge" | "league">): string | null {
  if (event.format === "custom" && !event.challenge) return "Monte o desafio antes de ir ao vivo.";
  if (event.format === "alliance" && !event.challenge?.alliance) return "Monte a súmula das alianças antes de ir ao vivo.";
  if (event.format === "obr") {
    try {
      sanitizeLeague(event.league);
    } catch (err) {
      return `Revise as arenas: ${(err as Error).message}`;
    }
  }
  return null;
}

export function liveBlockers(teams: number, rules: string | null): Blocker[] {
  const out: Blocker[] = [];
  if (!teams) out.push({ step: "teams", message: "Cadastre pelo menos uma equipe antes de colocar o evento ao vivo." });
  if (rules) out.push({ step: "rules", message: rules });
  return out;
}
