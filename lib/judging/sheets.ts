import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventSettings, events, judgingRooms, judgingSessions, rubricEvaluations, rubricLinks, rubrics, teams, type EventRow, type JudgingSessionRow } from "@/db/schema";
import { isLinkSlug } from "@/lib/codes/link-slug";
import { roomRubrics, sanitizeComments, sanitizeFeedback, sanitizeScores, scoreRubric, submitProblems } from "./rubric";
import type { JudgingSessionStatus } from "./rubric-types";

/**
 * Fichas de avaliação: cada equipe tem UMA resposta por rubrica. Depois de
 * enviada, ninguém altera (nem admins) até um admin reabrir. Quem garante é o
 * banco: o índice rubric_evaluations_one_answer só aceita uma ficha fechada
 * (`sealed`) por equipe e rubrica, mesmo com dois envios ao mesmo tempo.
 */

/** Mensagem que pode ir para a tela. */
export class SheetError extends Error {}

export interface SheetInput {
  scores: unknown;
  comments: unknown;
  feedback: unknown;
  submit: boolean;
}

type Rubric = typeof rubrics.$inferSelect;

const alreadySent = (by?: string) =>
  new SheetError(`Esta equipe já tem uma resposta nesta rubrica${by ? ` (${by})` : ""}. Para corrigir, um admin do evento precisa reabrir a ficha.`);

async function sentBy(db: Db, teamId: string, rubricId: string) {
  const [e] = await db
    .select({ by: rubricEvaluations.submittedByLabel })
    .from(rubricEvaluations)
    .where(and(eq(rubricEvaluations.teamId, teamId), eq(rubricEvaluations.rubricId, rubricId), eq(rubricEvaluations.status, "submitted")))
    .limit(1);
  return e?.by;
}

/** Grava rascunho ou envio. Recusa se a equipe já tem resposta nesta rubrica. */
export async function writeSheet(db: Db, session: JudgingSessionRow, rubric: Rubric, input: SheetInput, who: { by: string; label: string }) {
  const def = rubric.definition;
  const scores = sanitizeScores(def, input.scores);
  const comments = sanitizeComments(def, input.comments);
  const feedback = sanitizeFeedback(input.feedback);
  if (input.submit) {
    const problems = submitProblems(def, scores, comments, feedback);
    if (problems.length) throw new SheetError(problems[0].message + (problems.length > 1 ? ` (+${problems.length - 1})` : ""));
  }
  const by = await sentBy(db, session.teamId, rubric.id);
  if (by) throw alreadySent(by);

  const s = scoreRubric(def, scores);
  const values = {
    scores,
    comments,
    feedback,
    total: s.total,
    maxTotal: s.max,
    status: input.submit ? ("submitted" as const) : ("draft" as const),
    sealed: !!input.submit,
    submittedBy: who.by,
    submittedByLabel: who.label,
    updatedAt: new Date(),
  };
  let saved: { id: string }[];
  try {
    saved = await db
      .insert(rubricEvaluations)
      .values({ ...values, eventId: session.eventId, sessionId: session.id, teamId: session.teamId, rubricId: rubric.id })
      .onConflictDoUpdate({
        target: [rubricEvaluations.sessionId, rubricEvaluations.rubricId],
        set: values,
        // Alguém enviou entre a checagem acima e agora: a resposta dele fica.
        setWhere: ne(rubricEvaluations.status, "submitted"),
      })
      .returning({ id: rubricEvaluations.id });
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string } };
    if ((e.code ?? e.cause?.code) === "23505") throw alreadySent();
    throw err;
  }
  if (!saved.length) throw alreadySent();
  await syncSessionStatus(db, session);
  return { total: s.total, max: s.max, percent: s.percent, status: values.status };
}

/** Rascunho → "em avaliação"; todas as rubricas da sala enviadas → "concluída". */
async function syncSessionStatus(db: Db, session: JudgingSessionRow) {
  if (session.status === "absent") return;
  const [all, room, sheets] = await Promise.all([
    db.select({ id: rubrics.id }).from(rubrics).where(eq(rubrics.eventId, session.eventId)),
    session.roomId ? db.select({ ids: judgingRooms.rubricIds }).from(judgingRooms).where(eq(judgingRooms.id, session.roomId)).limit(1) : Promise.resolve([]),
    db.select({ rubricId: rubricEvaluations.rubricId, status: rubricEvaluations.status }).from(rubricEvaluations).where(eq(rubricEvaluations.sessionId, session.id)),
  ]);
  const needed = roomRubrics(all, room[0]?.ids).map((r) => r.id);
  const sent = new Set(sheets.filter((s) => s.status === "submitted").map((s) => s.rubricId));
  const status: JudgingSessionStatus = needed.length && needed.every((id) => sent.has(id)) ? "done" : sheets.length ? "in_progress" : session.status;
  if (status !== session.status) await db.update(judgingSessions).set({ status, updatedAt: new Date() }).where(eq(judgingSessions.id, session.id));
}

/** Admin devolve a ficha para rascunho, com o que já estava preenchido. */
export async function reopenSheet(db: Db, eventId: string, evaluationId: string) {
  const [e] = await db
    .update(rubricEvaluations)
    .set({ status: "draft", sealed: false, updatedAt: new Date() })
    .where(and(eq(rubricEvaluations.id, evaluationId), eq(rubricEvaluations.eventId, eventId)))
    .returning({ sessionId: rubricEvaluations.sessionId });
  if (!e) return false;
  await db.update(judgingSessions).set({ status: "in_progress" }).where(and(eq(judgingSessions.id, e.sessionId), ne(judgingSessions.status, "absent")));
  return true;
}

/* ------------------------------------------------- link para voluntários */

export interface LinkContext {
  event: EventRow;
  rubric: Rubric;
  locked: boolean;
}

/** Rubrica de um link aberto, ou null se ele não vale mais (desativado ou evento encerrado). */
export async function rubricOfSlug(db: Db, slug: string): Promise<LinkContext | null> {
  if (!isLinkSlug(slug)) return null;
  const [row] = await db
    .select({ event: events, rubric: rubrics, locked: eventSettings.judgingLocked })
    .from(rubricLinks)
    .innerJoin(rubrics, eq(rubrics.id, rubricLinks.rubricId))
    .innerJoin(events, eq(events.id, rubrics.eventId))
    .leftJoin(eventSettings, eq(eventSettings.eventId, events.id))
    .where(and(eq(rubricLinks.slug, slug), eq(rubricLinks.shared, true), ne(events.status, "finished")))
    .limit(1);
  return row ? { ...row, locked: row.locked ?? false } : null;
}

export interface TeamAnswer {
  teamId: string;
  teamName: string;
  teamNumber: string | null;
  teamOrg: string | null;
  state: "open" | "draft" | "submitted";
  /** null = ainda sem ficha. */
  evaluationId: string | null;
  sessionId: string | null;
  by: string;
  at: string | null;
}

/** Situação de cada equipe em cada rubrica pedida (sem o conteúdo das fichas). */
export async function loadAnswers(db: Db, eventId: string, rubricIds: string[]): Promise<Record<string, TeamAnswer[]>> {
  if (!rubricIds.length) return {};
  const [teamRows, sheets] = await Promise.all([
    db.select({ id: teams.id, name: teams.name, number: teams.number, org: teams.organization }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.name)),
    db
      .select({
        id: rubricEvaluations.id,
        teamId: rubricEvaluations.teamId,
        rubricId: rubricEvaluations.rubricId,
        sessionId: rubricEvaluations.sessionId,
        status: rubricEvaluations.status,
        by: rubricEvaluations.submittedByLabel,
        at: rubricEvaluations.updatedAt,
      })
      .from(rubricEvaluations)
      .where(and(eq(rubricEvaluations.eventId, eventId), inArray(rubricEvaluations.rubricId, rubricIds))),
  ]);
  const byKey = new Map<string, (typeof sheets)[number]>();
  for (const s of sheets) {
    const k = `${s.rubricId}|${s.teamId}`;
    if (byKey.get(k)?.status !== "submitted") byKey.set(k, s);
  }
  return Object.fromEntries(
    rubricIds.map((rid) => [
      rid,
      teamRows.map((t) => {
        const s = byKey.get(`${rid}|${t.id}`);
        return { teamId: t.id, teamName: t.name, teamNumber: t.number, teamOrg: t.org, state: s?.status ?? "open", evaluationId: s?.id ?? null, sessionId: s?.sessionId ?? null, by: s?.by ?? "", at: s?.at.toISOString() ?? null };
      }),
    ]),
  );
}

const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/**
 * O que o voluntário vê ao abrir uma equipe. Ficha enviada não volta pelo link:
 * só quem respondeu; o conteúdo fica no hub. Rascunho (ou reaberta) volta.
 */
export async function loadLinkSheet(db: Db, ctx: LinkContext, teamId: string) {
  if (!isId(teamId)) return null;
  const [team] = await db.select().from(teams).where(and(eq(teams.id, teamId), eq(teams.eventId, ctx.event.id))).limit(1);
  if (!team) return null;
  const sheets = await db.select().from(rubricEvaluations).where(and(eq(rubricEvaluations.teamId, team.id), eq(rubricEvaluations.rubricId, ctx.rubric.id)));
  const sent = sheets.find((s) => s.status === "submitted");
  return { team, sentBy: sent?.submittedByLabel ?? null, draft: sent ? null : (sheets[0] ?? null) };
}

/**
 * Sessão onde guardar a ficha que veio do link: a que já tem ficha desta
 * rubrica, a da sala que a aplica, qualquer outra da equipe ou uma nova, sem
 * sala nem horário. O id da nova sai do id da equipe: dois voluntários ao
 * mesmo tempo caem na mesma sessão.
 */
export async function sessionForLink(db: Db, ctx: LinkContext, teamId: string): Promise<JudgingSessionRow | null> {
  if (!isId(teamId)) return null;
  const [rows, rooms, sheets] = await Promise.all([
    db.select().from(judgingSessions).where(and(eq(judgingSessions.teamId, teamId), eq(judgingSessions.eventId, ctx.event.id))).orderBy(asc(judgingSessions.createdAt)),
    db.select().from(judgingRooms).where(eq(judgingRooms.eventId, ctx.event.id)),
    db.select({ sessionId: rubricEvaluations.sessionId }).from(rubricEvaluations).where(and(eq(rubricEvaluations.teamId, teamId), eq(rubricEvaluations.rubricId, ctx.rubric.id))),
  ]);
  const applies = (s: JudgingSessionRow) => roomRubrics([{ id: ctx.rubric.id }], rooms.find((r) => r.id === s.roomId)?.rubricIds).length > 0;
  const found = rows.find((s) => sheets.some((x) => x.sessionId === s.id)) ?? rows.find(applies) ?? rows[0];
  if (found) return found;
  await db.execute(sql`
    INSERT INTO judging_sessions (id, event_id, team_id)
    SELECT md5('avulsa:' || t.id::text)::uuid, t.event_id, t.id FROM teams t
    WHERE t.id = ${teamId}::uuid AND t.event_id = ${ctx.event.id}::uuid
    ON CONFLICT (id) DO NOTHING`);
  const [created] = await db.select().from(judgingSessions).where(and(eq(judgingSessions.teamId, teamId), eq(judgingSessions.eventId, ctx.event.id))).limit(1);
  return created ?? null;
}
