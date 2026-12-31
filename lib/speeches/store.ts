import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventSpeechSettings, events, rounds, rubrics, speeches, teams, type EventRow, type SpeechRow } from "@/db/schema";
import { formatLabel } from "@/lib/competition/event-format";
import { resolveTvStyle } from "@/lib/live/themes";
import { readySpeech, sanitizePrint, type ReadySpeech, type Speech, type SpeechColors, type SpeechContext, type SpeechPrint } from "./speech";

/** Leitura dos discursos. Recebe o banco por parâmetro para os testes. */

const toSpeech = (r: SpeechRow): Speech => ({ id: r.id, kind: r.kind, title: r.title, award: r.award, speaker: r.speaker, winner: r.winner, reveal: r.reveal, tip: r.tip, body: r.body, slug: r.slug, shared: r.shared, version: r.version });

export const listSpeeches = async (db: Db, eventId: string) =>
  (await db.select().from(speeches).where(eq(speeches.eventId, eventId)).orderBy(asc(speeches.position), asc(speeches.createdAt))).map(toSpeech);

export function colorsOf(event: Pick<EventRow, "theme">): SpeechColors {
  const [bg, accent, text] = event.theme.colors;
  return { bg, accent, text, second: resolveTvStyle(event.theme).secondary };
}

export async function contextOf(db: Db, event: EventRow): Promise<SpeechContext> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(teams).where(eq(teams.eventId, event.id));
  return { event: event.name, season: formatLabel(event).name, teams: n };
}

export interface SpeechesData {
  speeches: Speech[];
  context: SpeechContext;
  print: SpeechPrint;
  colors: SpeechColors;
  slug: string | null;
  shared: boolean;
  teams: string[];
  /** Rubricas e desafios extras: viram modelos de prêmio. */
  own: string[];
}

export async function loadSpeeches(db: Db, event: EventRow): Promise<SpeechesData> {
  const [list, context, settings, teamRows, rubricRows, extraRows] = await Promise.all([
    listSpeeches(db, event.id),
    contextOf(db, event),
    db.select().from(eventSpeechSettings).where(eq(eventSpeechSettings.eventId, event.id)).limit(1),
    db.select({ name: teams.name }).from(teams).where(eq(teams.eventId, event.id)).orderBy(asc(teams.name)),
    db.select({ name: rubrics.name }).from(rubrics).where(eq(rubrics.eventId, event.id)).orderBy(asc(rubrics.position)),
    db.select({ name: rounds.name }).from(rounds).where(and(eq(rounds.eventId, event.id), eq(rounds.kind, "extra"))).orderBy(asc(rounds.position)),
  ]);
  const s = settings[0];
  return {
    speeches: list,
    context,
    print: sanitizePrint(s?.print),
    colors: colorsOf(event),
    slug: s?.slug ?? null,
    shared: s?.shared ?? false,
    teams: teamRows.map((t) => t.name),
    own: [...rubricRows, ...extraRows].map((r) => r.name.replace(/^Extra · /, "")),
  };
}

/** O que o link entrega. O id do evento e o nome sob sigilo nunca vão junto. */
export interface SpeechReading {
  event: string;
  /** Link do evento: lista. Link de um discurso: só ele. */
  list: boolean;
  print: SpeechPrint;
  colors: SpeechColors;
  speeches: ReadySpeech[];
}

export async function loadReading(db: Db, slug: string): Promise<SpeechReading | null> {
  if (!/^[a-z0-9]{14}$/.test(slug)) return null;
  const [one] = await db.select().from(speeches).where(and(eq(speeches.slug, slug), eq(speeches.shared, true))).limit(1);
  const [all] = one ? [] : await db.select().from(eventSpeechSettings).where(and(eq(eventSpeechSettings.slug, slug), eq(eventSpeechSettings.shared, true))).limit(1);
  const eventId = one?.eventId ?? all?.eventId;
  if (!eventId) return null;
  const [event] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
  if (!event) return null;
  const [context, settings, list] = await Promise.all([
    contextOf(db, event),
    db.select({ print: eventSpeechSettings.print }).from(eventSpeechSettings).where(eq(eventSpeechSettings.eventId, eventId)).limit(1),
    one ? Promise.resolve([toSpeech(one)]) : listSpeeches(db, eventId).then((l) => l.filter((s) => s.shared)),
  ]);
  return {
    event: event.name,
    list: !one,
    print: sanitizePrint(settings[0]?.print),
    colors: colorsOf(event),
    speeches: list.map((s) => readySpeech(s, context, s.reveal ? "show" : "hide")),
  };
}
