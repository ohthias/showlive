import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventMap } from "@/db/schema";

export async function loadMap(db: Db, eventId: string) {
  const [row] = await db.select().from(eventMap).where(eq(eventMap.eventId, eventId)).limit(1);
  return { config: row?.config ?? null, public: row?.public ?? false, version: row?.version ?? 0 };
}
