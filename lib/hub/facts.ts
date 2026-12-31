import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { accessCodes, eventAwards, eventSettings, recapNotes, type EventRow } from "@/db/schema";
import { loadRooms, loadRubrics, loadSessions } from "@/lib/judging/judging";
import { sanitizeScenes } from "@/lib/live/scenes";
import { themeForSeason } from "@/lib/live/themes";
import type { HubFacts } from "./facts-types";
import { judgingFacts } from "./judging-facts";
import { rulesProblem } from "./readiness";

export async function loadHubFacts(event: EventRow): Promise<HubFacts> {
  const db = await getDb();
  const [mesas, [settings], rubrics, rooms, sessions, [awards], [notes]] = await Promise.all([
    db.select({ active: accessCodes.active }).from(accessCodes).where(eq(accessCodes.eventId, event.id)),
    db.select({ scenes: eventSettings.scenes }).from(eventSettings).where(eq(eventSettings.eventId, event.id)).limit(1),
    loadRubrics(event.id),
    loadRooms(event.id),
    loadSessions(event.id),
    // Só a contagem: o conteúdo da cerimônia tem as vencedoras e não sai daqui.
    db
      .select({ slides: sql<number>`coalesce(jsonb_array_length(${eventAwards.deck}->'slides'), 0)::int`, live: sql<boolean>`${eventAwards.live} is not null` })
      .from(eventAwards)
      .where(eq(eventAwards.eventId, event.id))
      .limit(1),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(recapNotes)
      .where(eq(recapNotes.eventId, event.id)),
  ]);
  const standard = ["robostage", themeForSeason(event.format === "obr" ? "obr" : event.season).preset];
  return {
    rulesProblem: rulesProblem(event),
    mesas: mesas.filter((m) => m.active).length,
    mesasTotal: mesas.length,
    screenTouched: !standard.includes(event.theme.preset) || !!event.theme.mobile || sanitizeScenes(settings?.scenes).items.length > 0,
    judging: judgingFacts(rubrics.length, rooms, sessions, Date.now()),
    awards: { slides: awards?.slides ?? 0, live: awards?.live ?? false },
    recapNotes: notes?.n ?? 0,
  };
}
