import "server-only";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { accessCodes, challengeTemplates, eventMembers, events, matches, scores, teams, userPreferences } from "@/db/schema";
import { safeBackground } from "./themes";
import { mergePrefs } from "../auth/prefs";
import { AccessError, requireEventRole, type MemberRole } from "../auth/access";

export async function listMyEvents(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: events.id,
      name: events.name,
      code: events.code,
      season: events.season,
      status: events.status,
      theme: events.theme,
      format: events.format,
      challenge: events.challenge,
      updatedAt: events.updatedAt,
      startsAt: events.startsAt,
      location: events.location,
      robostageEventId: events.robostageEventId,
      role: eventMembers.role,
    })
    .from(eventMembers)
    .innerJoin(events, eq(events.id, eventMembers.eventId))
    .where(sql`${eventMembers.userId} = ${userId} and ${eventMembers.status} = 'active'`)
    .orderBy(desc(events.updatedAt));

  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [teamCounts, scoreCounts, matchCounts] = await Promise.all([
    db
      .select({ eventId: teams.eventId, n: sql<number>`count(*)::int` })
      .from(teams)
      .where(inArray(teams.eventId, ids))
      .groupBy(teams.eventId),
    db
      .select({
        eventId: scores.eventId,
        n: sql<number>`count(*)::int`,
        pending: sql<number>`(count(*) filter (where ${scores.status} = 'pending'))::int`,
      })
      .from(scores)
      .where(inArray(scores.eventId, ids))
      .groupBy(scores.eventId),
    // Alianças: o resultado está nas partidas.
    db
      .select({
        eventId: matches.eventId,
        n: sql<number>`(count(*) filter (where ${matches.status} <> 'scheduled'))::int`,
        pending: sql<number>`(count(*) filter (where ${matches.status} = 'pending'))::int`,
      })
      .from(matches)
      .where(inArray(matches.eventId, ids))
      .groupBy(matches.eventId),
  ]);
  const tc = new Map(teamCounts.map((r) => [r.eventId, r.n]));
  const sc = new Map([...scoreCounts, ...matchCounts].map((r) => [r.eventId, r]));
  return rows.map((r) => ({
    ...r,
    theme: { ...r.theme, background: safeBackground(r.theme.background) },
    teams: tc.get(r.id) ?? 0,
    /** Resultados lançados, incluindo os que esperam aprovação (`pending`). */
    scores: sc.get(r.id)?.n ?? 0,
    pending: sc.get(r.id)?.pending ?? 0,
  }));
}

export type MyEvent = Awaited<ReturnType<typeof listMyEvents>>[number];

/** Carrega o evento para as páginas do hub (memoizado por requisição). */
export const loadHubEvent = cache(async (eventId: string, min: MemberRole = "scorer") => {
  const { userId } = await auth();
  if (!userId) redirect("/");
  try {
    return await requireEventRole(eventId, min);
  } catch (err) {
    if (err instanceof AccessError) notFound();
    throw err;
  }
});

export async function loadAccess(eventId: string) {
  const db = await getDb();
  const [codes, members] = await Promise.all([
    db.select().from(accessCodes).where(eq(accessCodes.eventId, eventId)).orderBy(asc(accessCodes.createdAt)),
    db.select().from(eventMembers).where(eq(eventMembers.eventId, eventId)).orderBy(asc(eventMembers.createdAt)),
  ]);
  return { codes, members };
}

export async function refereeCodes(eventId: string) {
  const db = await getDb();
  return db
    .select({ id: accessCodes.id, code: accessCodes.code, label: accessCodes.label, active: accessCodes.active })
    .from(accessCodes)
    .where(eq(accessCodes.eventId, eventId))
    .orderBy(asc(accessCodes.createdAt));
}

export async function loadPrefs(userId: string) {
  const db = await getDb();
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  return mergePrefs(row?.prefs);
}

export async function loadTemplates(userId: string) {
  const db = await getDb();
  return db
    .select()
    .from(challengeTemplates)
    .where(eq(challengeTemplates.ownerId, userId))
    .orderBy(desc(challengeTemplates.updatedAt));
}
