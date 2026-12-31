import "server-only";
import type { EventRow } from "@/db/schema";
import { getScorer } from "@/lib/auth/access";
import { getCodeJudge } from "@/lib/judging/judging";

export type HelpFrom = "mesa" | "banca";

/** Quem está pedindo ajuda: a mesa (código ou membro) ou a sala de avaliação. */
export async function getCaller(event: EventRow, from: HelpFrom): Promise<{ id: string; label: string } | null> {
  if (from === "banca") {
    const ctx = await getCodeJudge();
    return ctx && ctx.event.id === event.id ? { id: ctx.judge.by, label: ctx.judge.label } : null;
  }
  const scorer = await getScorer(event);
  return scorer ? { id: scorer.by, label: scorer.label } : null;
}
