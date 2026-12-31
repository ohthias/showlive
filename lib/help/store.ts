import { and, desc, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { helpCalls } from "@/db/schema";
import { HELP_KINDS, type HelpCall, type HelpKind } from "./help";

type Row = typeof helpCalls.$inferSelect;
const toCall = (r: Row): HelpCall => ({ id: r.id, caller: r.callerLabel, kind: r.kind, note: r.note, status: r.status, takenBy: r.takenByLabel, createdAt: r.createdAt.getTime(), takenAt: r.takenAt?.getTime() ?? null, closedAt: r.closedAt?.getTime() ?? null });
const ACTIVE = ["open", "taken"] as const;

export const activeCalls = async (db: Db, eventId: string) =>
  (await db.select().from(helpCalls).where(and(eq(helpCalls.eventId, eventId), inArray(helpCalls.status, [...ACTIVE])))).map(toCall);

export const closedCalls = async (db: Db, eventId: string) =>
  (await db.select().from(helpCalls).where(and(eq(helpCalls.eventId, eventId), eq(helpCalls.status, "done"))).orderBy(desc(helpCalls.closedAt)).limit(50)).map(toCall);

export async function myCall(db: Db, eventId: string, callerId: string) {
  const [r] = await db.select().from(helpCalls).where(and(eq(helpCalls.eventId, eventId), eq(helpCalls.callerId, callerId), inArray(helpCalls.status, [...ACTIVE]))).limit(1);
  return r ? toCall(r) : null;
}

/** Abre o pedido. Se já houver um ativo desta mesa, devolve false (índice único no banco). */
export async function openCall(db: Db, eventId: string, caller: { id: string; label: string }, kind: HelpKind, note: string): Promise<boolean> {
  const rows = await db
    .insert(helpCalls)
    .values({ eventId, callerId: caller.id, callerLabel: caller.label, kind: Object.hasOwn(HELP_KINDS, kind) ? kind : "other", note: note.slice(0, 140) })
    .onConflictDoNothing()
    .returning({ id: helpCalls.id });
  return rows.length > 0;
}

/** Só quem pediu cancela o próprio pedido. */
export const cancelCall = (db: Db, eventId: string, callerId: string) =>
  db.update(helpCalls).set({ status: "cancelled", closedAt: new Date() }).where(and(eq(helpCalls.eventId, eventId), eq(helpCalls.callerId, callerId), inArray(helpCalls.status, [...ACTIVE])));

/** Assume o pedido. Só um consegue: o segundo recebe false. */
export async function takeCall(db: Db, eventId: string, id: string, label: string): Promise<boolean> {
  const rows = await db
    .update(helpCalls)
    .set({ status: "taken", takenByLabel: label, takenAt: new Date() })
    .where(and(eq(helpCalls.id, id), eq(helpCalls.eventId, eventId), eq(helpCalls.status, "open")))
    .returning({ id: helpCalls.id });
  return rows.length > 0;
}

export async function closeCall(db: Db, eventId: string, id: string, label: string) {
  const [r] = await db.select().from(helpCalls).where(and(eq(helpCalls.id, id), eq(helpCalls.eventId, eventId))).limit(1);
  if (!r) return;
  await db
    .update(helpCalls)
    .set({ status: "done", closedAt: new Date(), takenByLabel: r.takenByLabel ?? label, takenAt: r.takenAt ?? new Date() })
    .where(and(eq(helpCalls.id, id), ne(helpCalls.status, "cancelled"), ne(helpCalls.status, "done")));
}
