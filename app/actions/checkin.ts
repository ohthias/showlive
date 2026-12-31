"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { eventCheckin } from "@/db/schema";
import { AccessError, getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { cleanSteps, type CheckinPatch } from "@/lib/checkin/checkin";
import { applyCheckin, eventOfSlug, loadSettings } from "@/lib/checkin/store";
import { linkSlug } from "@/lib/codes/link-slug";

/** Credenciamento: qualquer membro do evento, ou quem tem o link aberto. */

export async function checkTeam(eventId: string, teamId: string, patch: CheckinPatch) {
  return run(async () => {
    await requireEventRole(eventId, "scorer");
    const me = await getIdentity();
    if (!(await applyCheckin(await getDb(), eventId, teamId, patch, me?.name ?? "Organização"))) throw new UserError("Equipe não encontrada.");
    return null;
  });
}

export async function checkTeamByLink(slug: string, teamId: string, patch: CheckinPatch, name: string) {
  return run(async () => {
    const db = await getDb();
    const eventId = await eventOfSlug(db, String(slug));
    if (!eventId) throw new AccessError("Este link foi desativado. Peça o novo à organização.");
    if (!(await applyCheckin(db, eventId, String(teamId), patch, cleanText(name, 30) || "Voluntário"))) throw new UserError("Equipe não encontrada.");
    return null;
  });
}

export async function saveCheckinSettings(eventId: string, patch: { steps?: { id?: string; label: string }[]; shared?: boolean }) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    const cur = await loadSettings(db, eventId);
    const steps = patch.steps ? cleanSteps(patch.steps, () => crypto.randomUUID().slice(0, 8)) : cur.steps;
    const shared = patch.shared ?? cur.shared;
    // Desativar troca o endereço: o link antigo não volta a valer.
    const slug = !cur.slug || patch.shared === false ? linkSlug() : cur.slug;
    await db.insert(eventCheckin).values({ eventId, steps, shared, slug }).onConflictDoUpdate({ target: eventCheckin.eventId, set: { steps, shared, slug } });
    revalidatePath(`/hub/${eventId}/credenciamento`);
    return null;
  });
}
