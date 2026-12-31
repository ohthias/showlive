import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventPage, eventRegistration, eventSchedule, events, teams, type EventRow } from "@/db/schema";
import { isLinkSlug, linkSlug } from "@/lib/codes/link-slug";
import { publicConduct } from "@/lib/conduct/store";
import type { PodiumRow } from "@/lib/competition/podium";
import { closedReason } from "@/lib/registration/registration";
import { DEFAULT_PAGE, type PageConfig } from "./page";

export async function loadPageSettings(db: Db, eventId: string) {
  const [row] = await db.select().from(eventPage).where(eq(eventPage.eventId, eventId)).limit(1);
  // Seções novas entram com o padrão em páginas antigas.
  return {
    slug: row?.slug ?? null,
    published: row?.published ?? false,
    config: { ...DEFAULT_PAGE, ...row?.config, show: { ...DEFAULT_PAGE.show, ...row?.config.show } } as PageConfig,
  };
}

export async function savePageSettings(db: Db, eventId: string, v: { published: boolean; config: PageConfig }) {
  await db
    .insert(eventPage)
    .values({ eventId, slug: linkSlug(), ...v })
    .onConflictDoUpdate({ target: eventPage.eventId, set: v });
}

export const publishedSlug = async (db: Db, eventId: string) => {
  const [row] = await db
    .select({ slug: eventPage.slug })
    .from(eventPage)
    .where(and(eq(eventPage.eventId, eventId), eq(eventPage.published, true)))
    .limit(1);
  return row?.slug ?? null;
};

/**
 * Tudo o que a página mostra, já recortado pelo que a organização ligou.
 * `podium` vem de fora porque depende do snapshot público; só é chamado com o
 * evento encerrado e a seção ligada.
 */
export async function loadPublicEvent(db: Db, slug: string, podium: (event: EventRow) => Promise<PodiumRow[]>) {
  if (!isLinkSlug(slug)) return null;
  const [hit] = await db
    .select({ event: events })
    .from(eventPage)
    .innerJoin(events, eq(events.id, eventPage.eventId))
    .where(and(eq(eventPage.slug, slug), eq(eventPage.published, true)))
    .limit(1);
  if (!hit) return null;
  const { event } = hit;
  const { config } = await loadPageSettings(db, event.id);
  const { show, ...content } = config;
  const [teamRows, conduct, [reg], [schedule], result] = await Promise.all([
    show.teams
      ? db
          .select({ id: teams.id, name: teams.name, number: teams.number, organization: teams.organization })
          .from(teams)
          .where(eq(teams.eventId, event.id))
          .orderBy(asc(teams.name))
      : [],
    show.conduct ? publicConduct(db, event.id) : null,
    db.select().from(eventRegistration).where(eq(eventRegistration.eventId, event.id)).limit(1),
    show.schedule
      ? db.select({ slug: eventSchedule.slug, published: eventSchedule.published }).from(eventSchedule).where(eq(eventSchedule.eventId, event.id)).limit(1)
      : [],
    show.result && event.status === "finished" ? podium(event) : [],
  ]);
  return {
    ...content,
    name: event.name,
    status: event.status,
    startsAt: event.startsAt?.toISOString() ?? null,
    location: event.location,
    colors: event.theme.colors,
    logoUrl: event.theme.logoUrl ?? null,
    teams: teamRows,
    conduct,
    registration: reg && closedReason(reg, event.status, Date.now()) === null ? { slug: reg.slug, closesAt: reg.closesAt?.toISOString() ?? null } : null,
    scheduleSlug: schedule?.published ? schedule.slug : null,
    liveCode: show.live && event.status === "live" ? event.code : null,
    sponsors: show.sponsors ? (event.theme.mobile?.sponsors ?? []) : [],
    result,
  };
}
export type PublicEvent = NonNullable<Awaited<ReturnType<typeof loadPublicEvent>>>;
