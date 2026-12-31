"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { activity, eventMap, offlineOps, rounds, scores, teams } from "@/db/schema";
import { getIdentity, requireEventRole, requireScoreEditor } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { evaluateScore } from "@/lib/competition/evaluate";
import { nudge } from "@/lib/live/live-hub";
import { buildSnapshot } from "@/lib/live/snapshot";
import { callTeams, markTeam, saveVenueStatus, type CallInput } from "@/lib/ops/store";
import type { CallStatus, VenueState } from "@/lib/ops/types";
import { applyOp, newBlockers, ScheduleError, type Op } from "@/lib/schedule/ops";
import { project } from "@/lib/schedule/schedule";
import { loadSources, loadState } from "@/lib/schedule/store";
import { hhmm } from "@/lib/schedule/time";
import { sanitizeMap, type MapConfig } from "@/lib/venue/map";
import { editMatchResult } from "./matches";

const me = async () => (await getIdentity())?.name ?? "Organização";
const entry = (e: CallInput): CallInput => {
  const entryId = String(e?.entryId ?? "");
  // "match:<id>", "session:<id>", "round:<rodada>:<equipe>" ou o id da atividade.
  if (!/^[a-z0-9:-]{1,120}$/i.test(entryId)) throw new UserError("Compromisso inválido. Atualize a página.");
  return { entryId, title: cleanText(e.title, 100), place: cleanText(e.place, 80) };
};

/** Chama as equipes. Qualquer membro do evento pode: quem cuida da fila costuma ser voluntário. */
export async function callForEntry(eventId: string, e: CallInput, teamIds: string[]) {
  return run(async () => {
    await requireEventRole(eventId, "scorer");
    const ids = [...new Set(teamIds.map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 40);
    if (!ids.length) throw new UserError("Nenhuma equipe para chamar.");
    return callTeams(await getDb(), eventId, entry(e), ids, await me());
  });
}

export async function markForEntry(eventId: string, e: CallInput, teamId: string, status: CallStatus | null) {
  return run(async () => {
    await requireEventRole(eventId, "scorer");
    const st = status === "here" || status === "absent" || status === "called" ? status : null;
    if (!(await markTeam(await getDb(), eventId, entry(e), String(teamId), st, await me()))) throw new UserError("Equipe não encontrada.");
    return null;
  });
}

export async function setVenueStatus(eventId: string, venueId: string, status: VenueState | null, note: string) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "scorer");
    const db = await getDb();
    const [loaded, src] = await Promise.all([loadState(db, event), loadSources(db, event, [])]);
    const known = [...src.eventVenues, ...(loaded?.state.eventVenues ?? []), ...(loaded?.state.config.venues ?? [])];
    if (!known.some((v) => v.id === venueId)) throw new UserError("Este local não existe mais. Atualize a página.");
    await saveVenueStatus(db, eventId, venueId, status === "down" || status === "attention" ? status : null, cleanText(note, 140), await me());
    return null;
  });
}

/* --------------------------------------------------- assistente */

/** O efeito de uma sugestão, sem gravar nada: quem muda de horário e o que conflitaria. */
export async function previewOp(eventId: string, op: Op) {
  return run(async () => {
    const { event, userId } = await requireEventRole(eventId, "admin");
    if (!["delay", "swap", "venue"].includes(op?.op)) throw new UserError("Esta mudança é feita no Cronograma.");
    const loaded = await loadState(await getDb(), event);
    if (!loaded) throw new UserError("Monte o cronograma para usar esta sugestão.");
    const { state } = loaded;
    try {
      const next = applyOp(state, op, { newId: () => crypto.randomUUID(), memberIds: new Set(), roundIds: new Set(), by: userId, now: Date.now() });
      const names = new Map([...next.eventVenues, ...next.config.venues].map((v) => [v.id, v.name]));
      const before = new Map(project(state).map((e) => [e.id, e]));
      const place = (ids: string[]) => ids.map((v) => names.get(v) ?? "?").join(", ");
      const changes = project(next)
        .filter((e) => {
          const b = before.get(e.id);
          return b && (b.start !== e.start || b.dayId !== e.dayId || b.venues.join() !== e.venues.join());
        })
        .sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
        .map((e) => {
          const b = before.get(e.id)!;
          const moved = b.venues.join() !== e.venues.join();
          return {
            title: e.title,
            from: `${hhmm(b.start)}${moved ? `, ${place(b.venues)}` : ""}`,
            to: `${hhmm(e.start)}${moved ? `, ${place(e.venues)}` : ""}`,
          };
        });
      return { changes, conflicts: newBlockers(state, next).map((i) => i.message) };
    } catch (err) {
      if (err instanceof ScheduleError) throw new UserError(err.message);
      throw err;
    }
  });
}

/* --------------------------------------------------- envios sem internet */

/**
 * Decide um envio que chegou depois de outra nota. "use" troca a nota atual
 * pela da mesa, recalculada aqui; "keep" mantém a atual e guarda o registro.
 */
export async function resolveOffline(eventId: string, id: string, choice: "use" | "keep") {
  return run(async () => {
    const { event, userId } = await requireScoreEditor(eventId);
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new UserError("Registro inválido.");
    const db = await getDb();
    const mine = and(eq(offlineOps.id, id), eq(offlineOps.eventId, eventId));
    // Reserva a decisão: duas pessoas no mesmo registro não aplicam duas vezes.
    const [op] = await db
      .update(offlineOps)
      .set({ outcome: choice === "use" ? "applied" : "discarded", resolvedBy: await me(), resolvedAt: new Date() })
      .where(and(mine, eq(offlineOps.outcome, "conflict")))
      .returning();
    if (!op) throw new UserError("Outra pessoa já decidiu este registro.");
    if (choice === "keep") return null;
    try {
      const p = op.payload;
      if (p.kind === "match") {
        const r = await editMatchResult(eventId, p);
        if (!r.ok) throw new UserError(r.error);
        return null;
      }
      const snap = await buildSnapshot(event, "staff");
      const round = snap.rounds.find((r) => r.id === p.roundId);
      const [[team], [row]] = await Promise.all([
        db
          .select({ name: teams.name })
          .from(teams)
          .where(and(eq(teams.id, p.teamId), eq(teams.eventId, eventId)))
          .limit(1),
        db
          .select({ id: rounds.id })
          .from(rounds)
          .where(and(eq(rounds.id, p.roundId), eq(rounds.eventId, eventId)))
          .limit(1),
      ]);
      if (!team || !round || !row) throw new UserError("A equipe ou a rodada foi removida do evento.");
      const r = await evaluateScore(event, round, p.responses);
      const previous = snap.scores.find((x) => x.teamId === p.teamId && x.roundId === p.roundId)?.points ?? undefined;
      const set = {
        points: r.result.points,
        tiebreak: r.tiebreak,
        responses: r.responses as never,
        extras: r.result.extras,
        submittedBy: op.byId,
        submittedByLabel: op.byLabel,
        status: "approved" as const,
        reviewedBy: userId,
        confirmedByTeam: p.teamConfirmed,
        updatedAt: new Date(),
      };
      await db
        .insert(scores)
        .values({ eventId, teamId: p.teamId, roundId: p.roundId, ...set })
        .onConflictDoUpdate({ target: [scores.teamId, scores.roundId], set });
      await db
        .insert(activity)
        .values({
          eventId,
          kind: previous === undefined ? "score" : "score_edit",
          payload: { team: team.name, round: round.name, points: r.result.points, previous, by: "Organização", ...r.unit },
        });
      nudge(eventId);
      revalidatePath(`/hub/${eventId}`, "layout");
      return null;
    } catch (err) {
      await db.update(offlineOps).set({ outcome: "conflict", resolvedBy: null, resolvedAt: null }).where(mine);
      throw err;
    }
  });
}

/* --------------------------------------------------- planta */

export async function saveMap(eventId: string, config: MapConfig, isPublic: boolean, base: number) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const db = await getDb();
    const loaded = await loadState(db, event);
    const src = loaded?.state ?? (await loadSources(db, event, []));
    const venues = new Set([...src.eventVenues, ...(loaded?.state.config.venues ?? [])].map((v) => v.id));
    const clean = sanitizeMap(config, { venues, teams: new Set(src.teams.map((t) => t.id)) });
    const set = { config: clean, public: isPublic === true, updatedAt: new Date() };
    const rows =
      base === 0
        ? await db
            .insert(eventMap)
            .values({ eventId, ...set })
            .onConflictDoNothing()
            .returning({ version: eventMap.version })
        : await db
            .update(eventMap)
            .set({ ...set, version: base + 1 })
            .where(and(eq(eventMap.eventId, eventId), eq(eventMap.version, base)))
            .returning({ version: eventMap.version });
    if (!rows.length) throw new UserError("Outra pessoa salvou a planta. Recarregue a página para ver a versão atual.");
    revalidatePath(`/hub/${eventId}`, "layout");
    return { config: clean, version: rows[0].version };
  });
}
