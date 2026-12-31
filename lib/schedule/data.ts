import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { eventMembers, eventSchedule, events, rounds, scores, type EventRow } from "@/db/schema";
import { publicSchedule, screenSchedule, type PublicSchedule, type ScreenSchedule } from "./public";
import { suggestDays } from "./ops";
import { DEFAULT_CONFIG } from "./schedule";
import { loadLog, loadRow, loadSources, loadState, stateKey } from "./store";
import type { ScheduleState } from "./types";

/** Tudo o que a tela da organização usa. Serializável. */
export interface ScheduleData {
  key: string;
  version: number;
  serverNow: number;
  state: ScheduleState;
  slug: string;
  published: boolean;
  publishedAt: number | null;
  liveUpdates: boolean;
  /** Há mudanças que o público ainda não vê (só sem atualização automática). */
  pendingPublish: boolean;
  showOnScreen: boolean;
  updatedAt: number;
  members: { id: string; name: string }[];
  /** Rodadas do evento e quantas equipes já têm nota em cada uma. */
  rounds: { id: string; name: string; done: number }[];
}

async function peopleAndRounds(eventId: string) {
  const db = await getDb();
  const [members, roundRows] = await Promise.all([
    db.select({ id: eventMembers.id, name: eventMembers.name, email: eventMembers.email }).from(eventMembers).where(eq(eventMembers.eventId, eventId)),
    db
      .select({ id: rounds.id, name: rounds.name, done: sql<number>`count(${scores.id})::int` })
      .from(rounds)
      .leftJoin(scores, and(eq(scores.roundId, rounds.id), eq(scores.status, "approved")))
      .where(eq(rounds.eventId, eventId))
      .groupBy(rounds.id)
      .orderBy(rounds.position),
  ]);
  return { members: members.map((m) => ({ id: m.id, name: m.name || m.email.split("@")[0] })), rounds: roundRows };
}

/** O que o público compara para saber se há novidade: ignora horários de montagem. */
const fingerprint = (p: PublicSchedule | null) => (p ? JSON.stringify([p.timezone, p.flow, p.days, p.tracks, p.items]) : "");

export async function loadSchedule(event: EventRow): Promise<ScheduleData | null> {
  const db = await getDb();
  // A chave primeiro: se algo mudar durante a leitura, a próxima consulta recarrega.
  const key = await stateKey(db, event.id);
  const [loaded, extra] = await Promise.all([loadState(db, event), peopleAndRounds(event.id)]);
  if (!loaded) return null;
  const { row, state } = loaded;
  return {
    key,
    version: row.version,
    serverNow: Date.now(),
    state,
    slug: row.slug,
    published: row.published,
    publishedAt: row.publishedAt?.getTime() ?? null,
    liveUpdates: row.liveUpdates,
    pendingPublish: row.published && !row.liveUpdates && fingerprint(row.publishedView) !== fingerprint(publicSchedule(state, [], 0, null)),
    showOnScreen: row.showOnScreen,
    updatedAt: row.updatedAt.getTime(),
    ...extra,
  };
}

/** Sugestão de dias para o primeiro uso, a partir do que já tem horário. */
export async function scheduleSuggestion(event: EventRow) {
  const db = await getDb();
  const src = await loadSources(db, event, []);
  const timed = [...src.matches.map((m) => ({ at: m.at, min: DEFAULT_CONFIG.matchMin })), ...src.sessions.map((s) => ({ at: s.at, min: s.min }))].filter((x) => x.at !== null);
  return {
    // Nada com horário ainda: parte da data informada na criação do evento.
    days: suggestDays(timed.length ? timed : [{ at: event.startsAt?.getTime() ?? null, min: DEFAULT_CONFIG.matchMin }], DEFAULT_CONFIG.timezone),
    matches: src.matches.filter((m) => m.at !== null).length,
    sessions: src.sessions.filter((s) => s.at !== null).length,
    venues: src.eventVenues.length,
  };
}

/** Versão pública atual do cronograma (o que o visitante deve ver agora). */
export async function buildPublicSchedule(event: EventRow): Promise<PublicSchedule | null> {
  const db = await getDb();
  const [loaded, log] = await Promise.all([loadState(db, event), loadLog(db, event.id, 120)]);
  return loaded ? publicSchedule(loaded.state, log, loaded.row.updatedAt.getTime(), loaded.row.publishedAt?.getTime() ?? null) : null;
}

export interface PublicPage {
  event: { id: string; name: string; status: EventRow["status"]; code: string | null; logoUrl: string | null };
  schedule: PublicSchedule;
}

/** Página pública pelo endereço. Só existe enquanto estiver publicada. */
export async function loadPublicPage(slug: string): Promise<PublicPage | null> {
  if (!/^[a-z0-9]{8,16}$/.test(slug)) return null;
  const db = await getDb();
  const [hit] = await db
    .select({ event: events, liveUpdates: eventSchedule.liveUpdates, view: eventSchedule.publishedView })
    .from(eventSchedule)
    .innerJoin(events, eq(events.id, eventSchedule.eventId))
    .where(and(eq(eventSchedule.slug, slug), eq(eventSchedule.published, true)))
    .limit(1);
  if (!hit) return null;
  const schedule = hit.liveUpdates ? await buildPublicSchedule(hit.event) : hit.view;
  if (!schedule) return null;
  const { id, name, status, code, theme } = hit.event;
  return { event: { id, name, status, code: status === "live" ? code : null, logoUrl: theme.logoUrl ?? null }, schedule };
}

/** Faixa "agora / a seguir" do telão. Uma consulta leve quando está desligada. */
export async function loadScreenSchedule(event: EventRow): Promise<ScreenSchedule | null> {
  const db = await getDb();
  const row = await loadRow(db, event.id);
  if (!row?.published || !row.showOnScreen) return null;
  const view = row.liveUpdates ? await buildPublicSchedule(event) : row.publishedView;
  return view ? { ...screenSchedule(view, Date.now()), slug: row.slug } : null;
}
