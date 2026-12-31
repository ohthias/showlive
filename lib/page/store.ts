import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventPage, eventRegistration, eventSchedule, events, teams, type EventRow } from "@/db/schema";
import { isLinkSlug, linkSlug } from "@/lib/codes/link-slug";
import { publicConduct } from "@/lib/conduct/store";
import type { PodiumRow } from "@/lib/competition/podium";
import { closedReason } from "@/lib/registration/registration";
import { publicCalls } from "@/lib/ops/store";
import { loadPrizes } from "@/lib/prizes/store";
import type { PublicSchedule } from "@/lib/schedule/public";
import { allVenues } from "@/lib/schedule/schedule";
import { loadState } from "@/lib/schedule/store";
import type { MapConfig } from "@/lib/venue/map";
import { loadMap } from "@/lib/venue/store";
import { cleanOrder, DEFAULT_PAGE, type PageConfig } from "./page";

export async function loadPageSettings(db: Db, eventId: string) {
  const [row] = await db.select().from(eventPage).where(eq(eventPage.eventId, eventId)).limit(1);
  // Seções novas entram com o padrão em páginas antigas.
  return {
    slug: row?.slug ?? null,
    published: row?.published ?? false,
    config: { ...DEFAULT_PAGE, ...row?.config, order: cleanOrder(row?.config.order), show: { ...DEFAULT_PAGE.show, ...row?.config.show } } as PageConfig,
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

const AGENDA_MAX = 200;
/** O que muda durante o dia. A página pede de novo a cada 20 s. */
async function livePart(db: Db, event: EventRow, show: PageConfig["show"], schedule: PublicSchedule | null, now: number) {
  const calls = show.calls && event.status === "live" ? await publicCalls(db, event.id) : [];
  return {
    now,
    status: event.status,
    liveCode: show.live && event.status === "live" ? event.code : null,
    agenda:
      show.agenda && schedule && event.status !== "finished"
        ? {
            flow: schedule.flow,
            timezone: schedule.timezone,
            items: schedule.items
              .filter((i) => i.type !== "block" && i.to > now - 30 * 60_000)
              .slice(0, AGENDA_MAX)
              .map((i) => ({ id: i.id, type: i.type, title: i.title, from: i.from, to: i.to, venues: i.venues, teams: i.teams, status: i.status, statusNote: i.statusNote, delay: i.delay, tracked: i.tracked })),
          }
        : null,
    calls,
  };
}
export type LivePart = Awaited<ReturnType<typeof livePart>>;

/** O que depende do snapshot ou do cronograma vem de fora, para este arquivo continuar testável. */
export interface PageLoaders {
  podium: (event: EventRow) => Promise<PodiumRow[]>;
  /** A versão que o público pode ver, ou null. */
  schedule: (slug: string) => Promise<PublicSchedule | null>;
}

/**
 * Tudo o que a página mostra, já recortado pelo que a organização ligou.
 * O resultado e as vencedoras só são lidos com o evento encerrado.
 */
async function assemble(db: Db, event: EventRow, config: PageConfig, load: PageLoaders, mapAnyway = false) {
  const { show, ...content } = config;
  const over = event.status === "finished";
  const [teamRows, conduct, [reg], [sched], result, map, prizes] = await Promise.all([
    show.teams
      ? db
          .select({ id: teams.id, name: teams.name, number: teams.number, organization: teams.organization })
          .from(teams)
          .where(eq(teams.eventId, event.id))
          .orderBy(asc(teams.name))
      : [],
    show.conduct ? publicConduct(db, event.id) : null,
    db.select().from(eventRegistration).where(eq(eventRegistration.eventId, event.id)).limit(1),
    show.schedule || show.agenda
      ? db.select({ slug: eventSchedule.slug, published: eventSchedule.published }).from(eventSchedule).where(eq(eventSchedule.eventId, event.id)).limit(1)
      : [],
    show.result && over ? load.podium(event) : [],
    loadMap(db, event.id),
    show.prizes || (show.winners && over) ? loadPrizes(db, event.id) : [],
  ]);
  const schedule = sched?.published && show.agenda ? await load.schedule(sched.slug) : null;
  const floors = (map.public || mapAnyway) && map.config ? map.config.floors.filter((f) => f.items.length) : [];
  const ids = [...new Set([...floors.flatMap((f) => f.items.flatMap((i) => i.teamId ?? [])), ...prizes.flatMap((p) => p.winners.map((w) => w.teamId))])];
  const names = ids.length ? Object.fromEntries((await db.select({ id: teams.id, name: teams.name }).from(teams).where(and(eq(teams.eventId, event.id), inArray(teams.id, ids)))).map((t) => [t.id, t.name])) : {};
  const linked = new Set(floors.flatMap((f) => f.items.flatMap((i) => i.venueId ?? [])));
  const places = linked.size && schedule ? await venueNames(db, event, linked) : {};
  return {
    ...content,
    name: event.name,
    startsAt: event.startsAt?.toISOString() ?? null,
    location: event.location,
    colors: event.theme.colors,
    logoUrl: event.theme.logoUrl ?? null,
    teams: teamRows,
    conduct,
    registration: reg && closedReason(reg, event.status, Date.now()) === null ? { slug: reg.slug, closesAt: reg.closesAt?.toISOString() ?? null } : null,
    scheduleSlug: show.schedule && sched?.published ? sched.slug : null,
    sponsors: show.sponsors ? (event.theme.mobile?.sponsors ?? []) : [],
    result,
    prizes: show.prizes ? prizes.map((p) => ({ title: p.config.title, description: p.config.description })) : [],
    winners:
      show.winners && over
        ? prizes.filter((p) => p.decided && p.winners.length).map((p) => ({ title: p.config.title, winners: p.winners.flatMap((w) => (names[w.teamId] ? [{ place: w.place, name: names[w.teamId] }] : [])) }))
        : [],
    map: floors.length ? { config: { floors } as MapConfig, teams: names, places } : null,
    live: await livePart(db, event, show, schedule, Date.now()),
  };
}
export type PublicEvent = Awaited<ReturnType<typeof assemble>>;

/** Nome dos locais do cronograma ligados à planta: é pelo nome que a programação pública os identifica. */
async function venueNames(db: Db, event: EventRow, ids: Set<string>): Promise<Record<string, string>> {
  const loaded = await loadState(db, event);
  return loaded ? Object.fromEntries(allVenues(loaded.state).filter((v) => ids.has(v.id)).map((v) => [v.id, v.name])) : {};
}

async function published(db: Db, slug: string) {
  if (!isLinkSlug(slug)) return null;
  const [hit] = await db
    .select({ event: events })
    .from(eventPage)
    .innerJoin(events, eq(events.id, eventPage.eventId))
    .where(and(eq(eventPage.slug, slug), eq(eventPage.published, true)))
    .limit(1);
  return hit ? { event: hit.event, config: (await loadPageSettings(db, hit.event.id)).config } : null;
}

export async function loadPublicEvent(db: Db, slug: string, load: PageLoaders) {
  const hit = await published(db, slug);
  return hit && assemble(db, hit.event, hit.config, load);
}

/** Só a parte que muda durante o dia. */
export async function loadPublicLive(db: Db, slug: string, load: Pick<PageLoaders, "schedule">): Promise<(LivePart & { notices: PageConfig["notices"] }) | null> {
  const hit = await published(db, slug);
  if (!hit) return null;
  const { show, notices } = hit.config;
  const [sched] = show.agenda ? await db.select({ slug: eventSchedule.slug, published: eventSchedule.published }).from(eventSchedule).where(eq(eventSchedule.eventId, hit.event.id)).limit(1) : [];
  return { ...(await livePart(db, hit.event, show, sched?.published ? await load.schedule(sched.slug) : null, Date.now())), notices };
}

/** Para o editor: tudo o que poderia aparecer. A prévia esconde o que estiver desligado (ver compose.ts). */
export async function loadPagePreview(db: Db, event: EventRow, load: PageLoaders) {
  const { config } = await loadPageSettings(db, event.id);
  const map = await loadMap(db, event.id);
  const all = Object.fromEntries(Object.keys(config.show).map((k) => [k, true])) as PageConfig["show"];
  return { config, data: await assemble(db, event, { ...config, show: all }, load, map.public) };
}
