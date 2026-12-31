import "server-only";
import { and, eq } from "drizzle-orm";
import { submitMatch } from "@/app/actions/matches";
import { submitScore } from "@/app/actions/scores";
import { getDb, type Db } from "@/db/client";
import { eventSettings, matches, offlineOps, rounds, scores, teams, type EventRow } from "@/db/schema";
import { getScorer, type ScorerIdentity } from "@/lib/auth/access";
import { UNEXPECTED, UserError } from "@/lib/auth/action";
import { allianceOf, evaluateMatch, evaluateScore } from "@/lib/competition/evaluate";
import { formatScore } from "@/lib/competition/format";
import { getEventById } from "@/lib/live/snapshot";
import type { LiveRound } from "@/lib/live/live-types";
import type { OfflinePayload, OutboxItem, SyncOutcome } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Comparação que não depende da ordem das chaves (o jsonb reordena). */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join()}]`;
  if (v && typeof v === "object")
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${k}:${canon(x)}`)
      .join()}}`;
  return JSON.stringify(v) ?? "null";
}

/** Só os campos conhecidos: o resto do que veio do aparelho é ignorado. */
export function readPayload(raw: unknown): OfflinePayload | null {
  const p = raw as OfflinePayload | null;
  if (p?.kind === "score" && UUID.test(p.teamId) && UUID.test(p.roundId))
    return { kind: "score", teamId: p.teamId, roundId: p.roundId, responses: p.responses, teamConfirmed: p.teamConfirmed === true };
  if (p?.kind === "match" && UUID.test(p.matchId))
    return { kind: "match", matchId: p.matchId, red: p.red, blue: p.blue, flags: p.flags ?? {}, confirmed: p.confirmed === true };
  return null;
}

/** O que a súmula vale, calculado aqui, e se ela já está gravada (o envio chegou e a resposta se perdeu). */
export async function inspect(
  db: Db,
  event: EventRow,
  p: OfflinePayload,
  by?: string,
): Promise<{ title: string; sent: string; taken: boolean; same: boolean }> {
  if (p.kind === "score") {
    const [[team], [round], [row]] = await Promise.all([
      db
        .select({ name: teams.name })
        .from(teams)
        .where(and(eq(teams.id, p.teamId), eq(teams.eventId, event.id)))
        .limit(1),
      db
        .select()
        .from(rounds)
        .where(and(eq(rounds.id, p.roundId), eq(rounds.eventId, event.id)))
        .limit(1),
      db
        .select({ by: scores.submittedBy, responses: scores.responses })
        .from(scores)
        .where(and(eq(scores.eventId, event.id), eq(scores.teamId, p.teamId), eq(scores.roundId, p.roundId)))
        .limit(1),
    ]);
    if (!team || !round) throw new UserError("A equipe ou a rodada foi removida do evento.");
    const extra = round.meta?.extraId ? event.league?.extras.find((x) => x.id === round.meta!.extraId) : undefined;
    const live: LiveRound = {
      id: round.id,
      name: round.name,
      position: round.position,
      kind: round.kind,
      extra: extra ? { id: extra.id, name: extra.name, scoring: extra.scoring } : null,
    };
    const r = await evaluateScore(event, live, p.responses);
    return {
      title: `${team.name}, ${round.name}`,
      sent: formatScore(r.result.points, r.format),
      taken: !!row,
      same: !!row && row.by === by && canon(row.responses) === canon(r.responses),
    };
  }
  const [m] = await db
    .select()
    .from(matches)
    .where(and(eq(matches.id, p.matchId), eq(matches.eventId, event.id)))
    .limit(1);
  if (!m) throw new UserError("A partida foi removida do cronograma.");
  const { challenge, cfg } = allianceOf(event);
  const r = evaluateMatch(challenge, cfg, m, p);
  return {
    title: `Partida Q${m.number}`,
    sent: `${r.red.score}${r.blue ? ` × ${r.blue.score}` : ""}`,
    taken: m.status !== "scheduled",
    same:
      m.submittedBy === by &&
      !!m.result &&
      canon([m.result.red.responses, m.result.blue?.responses ?? null, m.result.flags]) === canon([r.red.responses, r.blue?.responses ?? null, r.flags]),
  };
}

const WAIT = {
  draft: "O evento voltou para a preparação. O envio sai quando ele estiver ao vivo.",
  finished: "O evento foi encerrado. Mostre esta tela à organização.",
};

/** Um envio guardado. Repetir é seguro: o id e a comparação da súmula evitam nota dobrada. */
async function syncOne(db: Db, event: EventRow, scorer: ScorerIdentity, paused: boolean, item: OutboxItem): Promise<SyncOutcome> {
  const { id } = item;
  const waiting = (message: string): SyncOutcome => ({ id, status: "waiting", message });
  const [known] = await db
    .select({ outcome: offlineOps.outcome, title: offlineOps.title, eventId: offlineOps.eventId })
    .from(offlineOps)
    .where(eq(offlineOps.id, id))
    .limit(1);
  if (known)
    return known.eventId !== event.id
      ? waiting("Este envio é de outro evento.")
      : { id, status: known.outcome === "conflict" ? "conflict" : "applied", message: known.title };
  if (event.status !== "live") return waiting(WAIT[event.status]);
  if (paused && scorer.via === "code") return waiting("A organização pausou os envios.");
  const payload = readPayload(item.payload);
  if (!payload) return waiting("O registro guardado está incompleto. Mostre esta tela à organização.");

  const made = Number(item.madeAt);
  const now = Date.now();
  const log = async (outcome: "applied" | "conflict", title: string, sent: string, reason: string): Promise<SyncOutcome> => {
    await db
      .insert(offlineOps)
      .values({
        id,
        eventId: event.id,
        kind: payload.kind,
        outcome,
        reason,
        title,
        sent,
        payload,
        byId: scorer.by,
        byLabel: scorer.label,
        madeAt: new Date(made > now - 7 * 86_400_000 && made <= now ? made : now),
      })
      .onConflictDoNothing();
    return { id, status: outcome, message: title };
  };

  let info: Awaited<ReturnType<typeof inspect>>;
  try {
    info = await inspect(db, event, payload, scorer.by);
  } catch (err) {
    if (!(err instanceof UserError)) throw err;
    return log("conflict", String(item.title ?? "").slice(0, 120) || "Súmula guardada", String(item.value ?? "").slice(0, 40), err.message);
  }
  if (info.same) return log("applied", info.title, info.sent, "");
  if (info.taken) return log("conflict", info.title, info.sent, "Outra nota foi lançada enquanto a mesa estava sem internet.");

  const r =
    payload.kind === "score"
      ? await submitScore(event.id, { teamId: payload.teamId, roundId: payload.roundId, responses: payload.responses, teamConfirmed: payload.teamConfirmed })
      : await submitMatch(event.id, payload);
  if (r.ok) return log("applied", info.title, info.sent, "");
  if (r.error === UNEXPECTED) return waiting(r.error);
  // A organização pode ter pausado ou encerrado neste instante: isso não é um conflito.
  const again = await getEventById(event.id);
  if (again?.status !== "live" || (await isPaused(db, event.id)) !== paused) return waiting(r.error);
  return log("conflict", info.title, info.sent, r.error);
}

async function isPaused(db: Db, eventId: string) {
  const [s] = await db.select({ p: eventSettings.submissionsPaused }).from(eventSettings).where(eq(eventSettings.eventId, eventId)).limit(1);
  return !!s?.p;
}

/** null = quem pediu não está mais na mesa (sessão expirada ou código desativado). */
export async function syncOutbox(eventId: string, items: OutboxItem[]): Promise<SyncOutcome[] | null> {
  const event = await getEventById(eventId);
  if (!event) return null;
  const scorer = await getScorer(event);
  if (!scorer) return null;
  const db = await getDb();
  const paused = await isPaused(db, eventId);
  const out: SyncOutcome[] = [];
  // Em ordem: a semifinal pode depender da última classificatória.
  for (const i of items) {
    if (!UUID.test(String(i?.id))) continue;
    try {
      out.push(await syncOne(db, event, scorer, paused, i));
    } catch (err) {
      console.error("[sincronizar]", err);
      out.push({ id: i.id, status: "waiting", message: UNEXPECTED });
    }
  }
  return out;
}
