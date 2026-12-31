"use server";

import { auth } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import {
  activity,
  eventMembers,
  events,
  matches,
  scores,
  teams,
} from "@/db/schema";
import { clearLiveCodes, generateLiveCodes } from "@/lib/codes/code-lifecycle";
import { getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { assignLiveCode } from "@/lib/codes/unique-code";
import { nudge } from "@/lib/live/live-hub";
import { createEventFor, CreateEventError } from "@/lib/events/create";
import { EVENT_LIMITS, parseStartsAt, type CreateEventInput } from "@/lib/events/input";
import { liveBlockers, rulesProblem } from "@/lib/hub/readiness";
import { isSeason } from "@/lib/competition/seasons";

export async function createEvent(input: CreateEventInput) {
  return run(async () => {
    const { userId } = await auth();
    if (!userId) throw new UserError("Entre com sua conta RoboStage para criar eventos.");
    const me = await getIdentity();
    try {
      const { id, format } = await createEventFor(await getDb(), { userId, email: me?.email, name: me?.name }, input);
      revalidatePath("/hub");
      return { id, format };
    } catch (err) {
      if (err instanceof CreateEventError) throw new UserError(err.message);
      throw err;
    }
  });
}

export async function updateEventBasics(eventId: string, input: { name: string; season: string; startsAt?: string | null; location?: string | null }) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const name = cleanText(input.name, 80);
    if (name.length < 3) throw new UserError("Dê um nome com pelo menos 3 letras.");
    if (event.format === "fll" && !isSeason(input.season)) throw new UserError("Temporada inválida.");
    if (event.format !== "fll") input.season = event.season;

    const db = await getDb();
    if (input.season !== event.season) {
      const [scored] = await db.select({ id: scores.id }).from(scores).where(eq(scores.eventId, eventId)).limit(1);
      if (scored) throw new UserError("Já existem notas lançadas. Zere as pontuações antes de trocar a temporada.");
    }
    const set: Partial<typeof events.$inferInsert> = { name, season: input.season };
    if (input.location !== undefined) set.location = cleanText(input.location, EVENT_LIMITS.location) || null;
    if (input.startsAt !== undefined) {
      try {
        set.startsAt = parseStartsAt(input.startsAt);
      } catch (err) {
        throw new UserError((err as Error).message);
      }
    }
    await db.update(events).set(set).where(eq(events.id, eventId));
    nudge(eventId);
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}

export async function setEventStatus(eventId: string, status: "draft" | "live" | "finished") {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    if (!["draft", "live", "finished"].includes(status)) throw new UserError("Status inválido.");
    if (status === event.status) return null;
    const db = await getDb();
    if (status === "live") {
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(teams).where(eq(teams.eventId, eventId));
      // A mesma regra que o fio da preparação mostra (lib/hub/readiness.ts).
      const [blocker] = liveBlockers(n, rulesProblem(event));
      if (blocker) throw new UserError(blocker.message);
    }
    await db.update(events).set({ status }).where(eq(events.id, eventId));
    // Códigos: nascem na ativação e morrem quando o evento sai do ar.
    if (status === "live") await generateLiveCodes(eventId, event.ownerId);
    else await clearLiveCodes(eventId);
    const message = { draft: "Evento em preparação", live: "Evento ao vivo!", finished: "Evento encerrado" }[status];
    await db.insert(activity).values({ eventId, kind: "message", payload: { message } });
    nudge(eventId);
    revalidatePath(`/hub/${eventId}`, "layout");
    revalidatePath("/hub");
    return null;
  });
}

export async function regeneratePublicCode(eventId: string) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    if (event.status !== "live") throw new UserError("O código só existe com o evento ao vivo.");
    const code = await assignLiveCode(eventId, "public", eventId);
    revalidatePath(`/hub/${eventId}`, "layout");
    return { code };
  });
}

export async function resetScores(eventId: string) {
  return run(async () => {
    const { userId } = await requireEventRole(eventId, "admin");
    const db = await getDb();
    await db.delete(scores).where(eq(scores.eventId, eventId));
    // Alianças: as partidas continuam no cronograma, só os resultados somem.
    await db
      .update(matches)
      .set({ status: "scheduled", result: null, redScore: null, blueScore: null, submittedBy: null, submittedByLabel: null, confirmedByTeams: false })
      .where(eq(matches.eventId, eventId));
    await db.insert(activity).values({ eventId, kind: "scores_reset", payload: { by: userId } });
    nudge(eventId);
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}

export async function deleteAllTeams(eventId: string) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    await db.delete(teams).where(eq(teams.eventId, eventId));
    nudge(eventId);
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}

export async function deleteEvent(eventId: string, confirmName: string) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "owner");
    if (cleanText(confirmName, 80) !== event.name) throw new UserError("Digite o nome do evento exatamente como está.");
    const db = await getDb();
    await db.delete(events).where(eq(events.id, eventId));
    nudge(eventId);
    revalidatePath("/hub");
    return null;
  });
}

/** Sai de um evento em que você é admin/apurador (o dono não pode sair). */
export async function leaveEvent(eventId: string) {
  return run(async () => {
    const { userId, role } = await requireEventRole(eventId, "scorer");
    if (role === "owner") throw new UserError("O dono não pode sair do próprio evento.");
    const db = await getDb();
    await db
      .delete(eventMembers)
      .where(and(eq(eventMembers.eventId, eventId), eq(eventMembers.userId, userId)));
    revalidatePath("/hub");
    return null;
  });
}
