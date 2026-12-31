"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { eventMembers, rounds, type EventRow } from "@/db/schema";
import { AccessError, getIdentity, hasRole, requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { nudge } from "@/lib/live/live-hub";
import { buildPublicSchedule } from "@/lib/schedule/data";
import { mutateSchedule } from "@/lib/schedule/mutate";
import { cleanDay, isProgressOp, ScheduleError, type Op } from "@/lib/schedule/ops";
import { DEFAULT_CONFIG, sortDays } from "@/lib/schedule/schedule";
import { createSchedule, loadLog, loadRow, updatePublication, withDefaults } from "@/lib/schedule/store";
import { isTimezone } from "@/lib/schedule/time";
import { LIMITS } from "@/lib/schedule/types";

/**
 * Cronograma: montagem, edição, andamento e publicação. Todas as edições
 * passam por `editSchedule`, que recebe uma operação de lib/schedule/ops.ts.
 */

const refresh = (event: EventRow, slug?: string) => {
  nudge(event.id);
  revalidatePath(`/hub/${event.id}/cronograma`, "layout");
  if (slug) revalidatePath(`/programacao/${slug}`);
};

const friendly = (err: unknown): never => {
  if (err instanceof ScheduleError) throw new UserError(err.message);
  throw err;
};

/** Endereço público: 12 caracteres sorteados, sem letras que se confundem. */
function newSlug() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => abc[n % abc.length]).join("");
}

export async function setupSchedule(eventId: string, input: { timezone: string; days: { date: string; label?: string; open?: number; start?: number; close?: number }[] }) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    if (!isTimezone(input.timezone)) throw new UserError("Fuso horário inválido.");
    if (!Array.isArray(input.days) || !input.days.length || input.days.length > LIMITS.days) throw new UserError(`Escolha de 1 a ${LIMITS.days} dias.`);
    try {
      const days = sortDays(input.days.map((d) => cleanDay(d, crypto.randomUUID().slice(0, 8))));
      if (new Set(days.map((d) => d.date)).size !== days.length) throw new ScheduleError("Há dias repetidos.");
      if (!(await createSchedule(await getDb(), eventId, newSlug(), { ...DEFAULT_CONFIG, timezone: input.timezone, days }))) throw new ScheduleError("Este evento já tem um cronograma. Atualize a página.");
    } catch (err) {
      friendly(err);
    }
    refresh(event);
    return null;
  });
}

/**
 * Uma edição. Se ela criar conflitos impeditivos e vier sem `justification`,
 * nada é gravado e os conflitos voltam para a tela.
 */
export async function editSchedule(eventId: string, op: Op, justification: string | null = null) {
  return run(async () => {
    const { event, role, userId } = await requireEventRole(eventId, "scorer");
    const db = await getDb();
    if (!hasRole(role, "admin")) {
      const row = await loadRow(db, eventId);
      if (!isProgressOp(op) || !withDefaults(row?.config).scorersCanUpdate) throw new AccessError("Você não tem permissão para mudar o cronograma deste evento.");
    }
    const [me, members, roundRows] = await Promise.all([
      getIdentity(),
      db.select({ id: eventMembers.id }).from(eventMembers).where(eq(eventMembers.eventId, eventId)),
      db.select({ id: rounds.id }).from(rounds).where(eq(rounds.eventId, eventId)),
    ]);
    const ctx = {
      newId: () => crypto.randomUUID(),
      memberIds: new Set(members.map((m) => m.id)),
      roundIds: new Set(roundRows.map((r) => r.id)),
      by: me?.name ?? "Organização",
      userId,
      now: Date.now(),
    };
    const result = await mutateSchedule(db, event, op, ctx, justification).catch(friendly);
    if (result.status === "saved") refresh(event);
    return result;
  });
}

export async function setPublication(
  eventId: string,
  patch: { published?: boolean; liveUpdates?: boolean; showOnScreen?: boolean; publishNow?: boolean; newLink?: boolean },
) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const db = await getDb();
    const row = await loadRow(db, eventId);
    if (!row) throw new UserError("Monte o cronograma antes de publicar.");
    const published = patch.published ?? row.published;
    const liveUpdates = patch.liveUpdates ?? row.liveUpdates;
    const first = published && !row.published;
    // Sem atualização automática, o público fica com a cópia tirada agora.
    const freeze = published && !liveUpdates && (first || patch.publishNow || row.liveUpdates);
    await updatePublication(db, eventId, {
      published,
      liveUpdates,
      showOnScreen: patch.showOnScreen ?? row.showOnScreen,
      ...(first ? { publishedAt: new Date() } : {}),
      ...(freeze ? { publishedView: await buildPublicSchedule(event) } : {}),
      ...(liveUpdates || !published ? { publishedView: null } : {}),
      ...(patch.newLink ? { slug: newSlug() } : {}),
    });
    refresh(event, row.slug);
    return null;
  });
}

export async function getScheduleLog(eventId: string) {
  return run(async () => {
    await requireEventRole(eventId, "scorer");
    return loadLog(await getDb(), eventId, 200);
  });
}
