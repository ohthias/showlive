import type { EventRow, ScoreResponses } from "@/db/schema";
import { itemValue } from "../competition/challenge";
import type { Challenge } from "../competition/challenge-types";
import { getMissions } from "../competition/missions";
import { computeMissionBreakdown, type MissionResponses } from "../competition/scoring";
import type { Bar } from "./recap";

/** Inspeção, precisão e profissionalismo não são missões do robô. */
const NOT_MISSIONS = new Set(["GP", "PT", "EL"]);

/**
 * Em quantas súmulas cada missão valeu ponto. Notas digitadas pela organização
 * não têm respostas e ficam de fora. A OBR tem súmula por trecho, sem missões.
 */
export function missionUse(event: Pick<EventRow, "format" | "season" | "challenge">, sheets: ScoreResponses[]): Bar[] {
  const filled = sheets.filter((r) => r && Object.keys(r).length);
  if (!filled.length) return [];
  const bar = (label: string, hits: number): Bar => ({ label, percent: (hits / filled.length) * 100, detail: `Pontuou em ${hits} de ${filled.length} súmulas` });
  if (event.format === "fll")
    return getMissions(event.season)
      .filter((m) => !NOT_MISSIONS.has(m.id))
      .map((m) => bar(`${m.id} · ${sentence(m.name)}`, filled.filter((r) => computeMissionBreakdown(m, (r[m.id] ?? {}) as MissionResponses).total > 0).length));
  if (event.format === "obr" || !event.challenge) return [];
  return byGroup(event.challenge).map(([label, items]) => bar(label, filled.filter((r) => items.some((x) => itemValue(x, r[x.id] as number | undefined) > 0)).length));
}

function byGroup(ch: Challenge) {
  const out = new Map<string, Challenge["items"]>();
  for (const x of ch.items) if (x.kind !== "time") out.set(x.group ?? x.label, [...(out.get(x.group ?? x.label) ?? []), x]);
  return [...out];
}

/** "VIRE A PEDRA" → "Vire a pedra" */
const sentence = (s: string) => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s);
