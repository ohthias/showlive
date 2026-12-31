import type { Db } from "@/db/client";
import type { EventRow } from "@/db/schema";
import { applyOp, cleanReason, diffState, newBlockers, ScheduleError, settleExceptions, type Op, type OpContext } from "./ops";
import { loadState, saveDiff } from "./store";
import type { Issue } from "./types";

export type MutateResult = { status: "saved"; version: number; excused: number } | { status: "conflict"; issues: Issue[] };

/** Mudanças de andamento e de configuração simples não esbarram em conflitos. */
const SKIP_CHECK = new Set<Op["op"]>(["status", "exception", "saveTrack", "removeTrack", "settings"]);

/**
 * Lê, aplica, confere e grava. Se outra pessoa gravar no meio, repete sobre o
 * estado novo — a conferência de conflitos também roda de novo.
 */
export async function mutateSchedule(
  db: Db,
  event: EventRow,
  op: Op,
  ctx: OpContext & { userId: string },
  justification: string | null = null,
): Promise<MutateResult> {
  const reason = justification === null ? null : cleanReason(justification);
  for (let attempt = 0; attempt < 5; attempt++) {
    const loaded = await loadState(db, event);
    if (!loaded) throw new ScheduleError("Monte o cronograma antes de editar.");
    const { row, state } = loaded;
    let next = applyOp(state, op, ctx);
    const blockers = SKIP_CHECK.has(op.op) ? [] : newBlockers(state, next);
    if (blockers.length && !reason) return { status: "conflict", issues: blockers };
    next = settleExceptions(next, blockers, reason, ctx);

    const diff = diffState(state, next);
    if (!diff.config && !diff.upserts.length && !diff.deletes.length && !diff.matches.length && !diff.sessions.length) return { status: "saved", version: row.version, excused: 0 };
    const version = await saveDiff(db, event.id, row.version, diff, { by: ctx.userId, label: ctx.by, reason });
    if (version !== null) return { status: "saved", version, excused: blockers.length };
  }
  throw new ScheduleError("O cronograma está sendo alterado por outras pessoas agora. Tente de novo em instantes.");
}
