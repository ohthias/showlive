import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { prizes } from "@/db/schema";
import { newPrize, PRIZE_LIMIT, type Prize, type PrizeConfig, type PrizeWinner } from "./prizes";

type Row = typeof prizes.$inferSelect;
const toPrize = (r: Row): Prize => ({
  id: r.id,
  config: { ...newPrize(), ...r.config },
  winners: r.winners,
  decided: r.decided,
  reason: r.reason,
  decidedBy: r.decidedBy,
  decidedAt: r.decidedAt?.getTime() ?? null,
  version: r.version,
});

export const loadPrizes = async (db: Db, eventId: string) =>
  (await db.select().from(prizes).where(eq(prizes.eventId, eventId)).orderBy(asc(prizes.position), asc(prizes.createdAt))).map(toPrize);

/** null = o limite do evento seria passado. */
export async function addPrizes(db: Db, eventId: string, configs: PrizeConfig[]): Promise<string[] | null> {
  const [{ n, last }] = await db
    .select({ n: sql<number>`count(*)::int`, last: sql<number>`coalesce(max(${prizes.position}), 0)::int` })
    .from(prizes)
    .where(eq(prizes.eventId, eventId));
  if (!configs.length || n + configs.length > PRIZE_LIMIT) return null;
  const rows = await db
    .insert(prizes)
    .values(configs.map((config, i) => ({ eventId, config, position: last + i + 1 })))
    .returning({ id: prizes.id });
  return rows.map((r) => r.id);
}

/** Só grava sobre a versão que a pessoa abriu. false = outra pessoa mudou antes. */
async function write(db: Db, eventId: string, id: string, version: number, set: Partial<Row>): Promise<boolean> {
  const rows = await db
    .update(prizes)
    .set({ ...set, version: version + 1 })
    .where(and(eq(prizes.id, id), eq(prizes.eventId, eventId), eq(prizes.version, version)))
    .returning({ id: prizes.id });
  return rows.length > 0;
}

/** Mudar a regra de um prêmio decidido reabre a decisão: ela foi tomada com outro critério. */
export const savePrize = (db: Db, eventId: string, p: Pick<Prize, "id" | "version">, config: PrizeConfig, reopen: boolean) =>
  write(db, eventId, p.id, p.version, { config, ...(reopen ? { decided: false, decidedBy: null, decidedAt: null, reason: "" } : {}) });

export const decidePrize = (db: Db, eventId: string, p: Pick<Prize, "id" | "version">, winners: PrizeWinner[], reason: string, by: string) =>
  write(db, eventId, p.id, p.version, { winners, reason, decided: true, decidedBy: by, decidedAt: new Date() });

export const reopenPrize = (db: Db, eventId: string, p: Pick<Prize, "id" | "version">) =>
  write(db, eventId, p.id, p.version, { decided: false, decidedBy: null, decidedAt: null, reason: "" });

export const removePrize = (db: Db, eventId: string, id: string) => db.delete(prizes).where(and(eq(prizes.id, id), eq(prizes.eventId, eventId)));

export async function orderPrizes(db: Db, eventId: string, ids: string[]) {
  await db.execute(
    sql`UPDATE prizes p SET position = o.n FROM (SELECT v::uuid AS id, n FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) WITH ORDINALITY x(v, n)) o WHERE p.id = o.id AND p.event_id = ${eventId}::uuid`,
  );
}
