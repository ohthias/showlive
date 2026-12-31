import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { rounds, type EventRow, type MatchRow } from "@/db/schema";
import { UserError } from "@/lib/auth/action";
import type { LiveRound } from "@/lib/live/live-types";
import { sanitizeObrResponses, scoreObr } from "@/lib/obr/obr";
import { scoreMatch, type AllianceConfig, type MatchResult, type TeamMatchFlag } from "./alliance";
import { sanitizeCustomResponses, scoreChallenge, type Challenge } from "./challenge";
import { scoringOf } from "./event-format";
import { getMissions } from "./missions";
import { sanitizeResponses, scoreRound } from "./scoring";

/** Recalcula a nota a partir das respostas, conforme a liga/rodada. */
export async function evaluateScore(event: EventRow, round: LiveRound, raw: unknown) {
  let result: { points: number; extras: ReturnType<typeof scoreRound>["extras"] };
  let responses: Record<string, unknown>;
  let tiebreak: number | null = null;
  let format = scoringOf(event);
  const extra = round.extra ? event.league?.extras.find((x) => x.id === round.extra!.id) : undefined;
  const customChallenge = extra ?? (event.format === "custom" || event.format === "fll_fe" ? event.challenge : null);

  if (customChallenge) {
    const clean = sanitizeCustomResponses(customChallenge, raw);
    const r = scoreChallenge(customChallenge, clean);
    if (r.missing.length) throw new UserError(`Preencha: ${r.missing.map((i) => i.label).join(", ")}.`);
    responses = clean;
    result = { points: r.value, extras: {} };
    if (extra) format = { direction: extra.scoring.direction, unit: extra.scoring.unit, decimals: extra.scoring.decimals };
  } else if (event.format === "obr") {
    const db = await getDb();
    const [row] = await db.select({ meta: rounds.meta }).from(rounds).where(eq(rounds.id, round.id)).limit(1);
    const arena = event.league?.arenas.find((a) => a.id === row?.meta?.arenaId);
    if (!arena) throw new UserError("Esta rodada não está ligada a uma arena. Revise as arenas no hub.");
    const clean = sanitizeObrResponses(arena, raw);
    if (clean.chegada && !clean.desistiu && clean.tempo === null) throw new UserError("Informe o tempo da rodada (o robô chegou).");
    const b = scoreObr(arena, clean);
    responses = clean as unknown as Record<string, unknown>;
    result = { points: b.total, extras: {} };
    tiebreak = b.tempo;
  } else if (event.format === "custom") {
    throw new UserError("O desafio deste evento ainda não foi montado.");
  } else {
    const missions = getMissions(event.season);
    const clean = sanitizeResponses(missions, raw);
    responses = clean;
    result = scoreRound(missions, clean);
  }
  const unit = extra ? { unit: extra.scoring.unit, decimals: extra.scoring.decimals } : {};
  return { result, responses, tiebreak, format, unit };
}

/* ---------------------------------------------------------- alianças */

export function allianceOf(event: EventRow): { challenge: Challenge; cfg: AllianceConfig } {
  if (event.format !== "alliance" || !event.challenge?.alliance) throw new UserError("Este evento não usa partidas de alianças.");
  return { challenge: event.challenge, cfg: event.challenge.alliance };
}

export interface MatchResultInput {
  matchId: string;
  red: unknown;
  blue: unknown;
  flags?: Record<string, string>;
  confirmed?: boolean;
}

export function evaluateMatch(challenge: Challenge, cfg: AllianceConfig, match: MatchRow, input: MatchResultInput): MatchResult {
  const inMatch = new Set([...match.red, ...match.blue].map((s) => s.teamId));
  const flags: Record<string, TeamMatchFlag> = {};
  for (const [teamId, f] of Object.entries(input.flags ?? {})) if (inMatch.has(teamId) && (f === "noshow" || f === "dq")) flags[teamId] = f;
  const red = sanitizeCustomResponses(challenge, input.red);
  const blue = cfg.mode === "versus" ? sanitizeCustomResponses(challenge, input.blue) : null;
  try {
    return scoreMatch(challenge, cfg, red, blue, flags);
  } catch (err) {
    throw new UserError((err as Error).message);
  }
}
