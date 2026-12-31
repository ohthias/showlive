import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { accessCodes, eventAwards, eventSchedule, eventSettings, recapNotes, teamRegistrations, type EventRow } from "@/db/schema";
import { stateOf } from "@/lib/checkin/checkin";
import { loadCheckin } from "@/lib/checkin/store";
import { publishedSlug } from "@/lib/page/store";
import { closedReason } from "@/lib/registration/registration";
import { loadRegistration } from "@/lib/registration/store";
import { loadRooms, loadRubrics, loadSessions } from "@/lib/judging/judging";
import { sanitizeScenes } from "@/lib/live/scenes";
import { themeForSeason } from "@/lib/live/themes";
import type { HubFacts } from "./facts-types";
import { judgingFacts } from "./judging-facts";
import { rulesProblem } from "./readiness";

export async function loadHubFacts(event: EventRow): Promise<HubFacts> {
  const db = await getDb();
  const [mesas, [settings], rubrics, rooms, sessions, [awards], [notes], reg, regs, checkin, [schedule], pageSlug] = await Promise.all([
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
    loadRegistration(db, event.id),
    db
      .select({ status: teamRegistrations.status, n: sql<number>`count(*)::int` })
      .from(teamRegistrations)
      .where(eq(teamRegistrations.eventId, event.id))
      .groupBy(teamRegistrations.status),
    loadCheckin(db, event.id),
    db.select({ published: eventSchedule.published }).from(eventSchedule).where(eq(eventSchedule.eventId, event.id)).limit(1),
    publishedSlug(db, event.id),
  ]);
  const standard = ["robostage", themeForSeason(event.format === "obr" ? "obr" : event.season).preset];
  const regCount = (s: string) => regs.find((r) => r.status === s)?.n ?? 0;
  const states = checkin?.teams.map((t) => stateOf(t, checkin.steps)) ?? [];
  return {
    registration: { open: closedReason(reg, event.status, Date.now()) === null, pending: regCount("pending"), waitlist: regCount("waitlist") },
    checkin: { arrived: states.filter((s) => s !== "missing").length, ready: states.filter((s) => s === "ready").length },
    schedule: { exists: !!schedule, published: schedule?.published ?? false },
    page: !!pageSlug,
    rulesProblem: rulesProblem(event),
    mesas: mesas.filter((m) => m.active).length,
    mesasTotal: mesas.length,
    screenTouched: !standard.includes(event.theme.preset) || !!event.theme.mobile || sanitizeScenes(settings?.scenes).items.length > 0,
    judging: judgingFacts(rubrics.length, rooms, sessions, Date.now()),
    awards: { slides: awards?.slides ?? 0, live: awards?.live ?? false },
    recapNotes: notes?.n ?? 0,
  };
}
