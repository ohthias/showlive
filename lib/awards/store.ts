import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { eventAwards, type EventRow } from "@/db/schema";
import { awardsView, sanitizeCursor, sanitizeDeck, type AwardsView, type AwardTeam } from "./awards";

/** A cerimônia completa, com as vencedoras. Só para telas de admins. */
export async function loadAwards(eventId: string) {
  const db = await getDb();
  const [row] = await db.select().from(eventAwards).where(eq(eventAwards.eventId, eventId)).limit(1);
  return { deck: sanitizeDeck(row?.deck), live: sanitizeCursor(row?.live), version: row?.version ?? 0 };
}

/** O recorte público do passo atual. É a única porta da cerimônia para o telão. */
export async function loadAwardsView(event: Pick<EventRow, "id" | "name">, teams: AwardTeam[], showDetails: boolean): Promise<AwardsView | null> {
  const db = await getDb();
  const [row] = await db.select({ live: eventAwards.live, deck: eventAwards.deck }).from(eventAwards).where(eq(eventAwards.eventId, event.id)).limit(1);
  if (!row?.live) return null;
  return awardsView(sanitizeDeck(row.deck), sanitizeCursor(row.live), teams, event.name, showDetails);
}
