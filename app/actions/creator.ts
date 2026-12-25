"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { eventSettings, events, type EventRow, type EventTheme } from "@/db/schema";
import { requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { nudge } from "@/lib/live/live-hub";
import { sanitizeMobile, type MobileConfig } from "@/lib/live/mobile";
import { rotationScenes, sanitizeScenes, type ScenesState } from "@/lib/live/scenes";
import { toLiveSettings } from "@/lib/live/snapshot";
import { sanitizeTheme } from "@/lib/live/themes";

/** Tudo o que o Creator edita. */
export interface CreatorState {
  theme: EventTheme;
  mobile: MobileConfig;
  scenes: ScenesState;
}

async function load(event: EventRow): Promise<CreatorState> {
  const db = await getDb();
  const [row] = await db.select().from(eventSettings).where(eq(eventSettings.eventId, event.id)).limit(1);
  return {
    theme: sanitizeTheme(event.theme, event.theme),
    mobile: sanitizeMobile(event.theme.mobile, toLiveSettings(row)),
    scenes: sanitizeScenes(row?.scenes),
  };
}

async function storeScenes(eventId: string, scenes: ScenesState) {
  const db = await getDb();
  await db
    .insert(eventSettings)
    .values({ eventId, scenes })
    .onConflictDoUpdate({ target: eventSettings.eventId, set: { scenes, updatedAt: new Date() } });
}

function changed(eventId: string) {
  nudge(eventId);
  revalidatePath(`/hub/${eventId}`, "layout");
}

/** O que está no ar muda por fora do Creator (Visão geral), então não conta como edição. */
const editable = ({ activeId: _a, rotation: _r, ...rest }: ScenesState) => rest;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Publica o rascunho do Creator. Só chegam as partes que mudaram, junto de
 * `base` (como elas estavam ao abrir): se outra pessoa publicou nesse meio
 * tempo, a gravação é recusada em vez de apagar o trabalho dela.
 *
 * `live`: também coloca uma cena no ar na mesma gravação.
 */
export async function publishCreator(eventId: string, patch: Partial<CreatorState>, base: Partial<CreatorState>, live?: { sceneId: string }) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const now = await load(event);
    const settings = { showTimer: false, showTicker: false };
    const stale =
      (patch.theme && !same(sanitizeTheme(base.theme, event.theme), now.theme)) ||
      // Nunca configurado = padrão calculado das opções do telão; não há edição alheia para perder.
      (patch.mobile && event.theme.mobile && !same(sanitizeMobile(base.mobile, settings), now.mobile)) ||
      (patch.scenes && !same(editable(sanitizeScenes(base.scenes)), editable(now.scenes)));
    if (stale) throw new UserError("Outra pessoa publicou mudanças neste evento. Recarregue a página para ver a versão atual.");

    const next: CreatorState = { ...now };
    if (patch.theme) next.theme = sanitizeTheme(patch.theme, event.theme);
    if (patch.mobile) next.mobile = sanitizeMobile(patch.mobile, settings);
    if (patch.scenes) {
      // O que está no ar é decidido aqui, não pelo rascunho.
      next.scenes = sanitizeScenes({ ...patch.scenes, activeId: now.scenes.activeId, rotation: now.scenes.rotation });
      if (rotationScenes(next.scenes).length < 2) next.scenes.rotation = { ...next.scenes.rotation, on: false };
    }
    if (live) {
      if (!next.scenes.items.some((s) => s.id === live.sceneId)) throw new UserError("Cena não encontrada.");
      next.scenes = { ...next.scenes, activeId: live.sceneId, rotation: { ...next.scenes.rotation, on: false } };
    }

    if (patch.theme || patch.mobile) {
      const db = await getDb();
      // Sem mudança no celular, um evento que nunca o configurou continua no padrão.
      const mobile = patch.mobile || event.theme.mobile ? next.mobile : undefined;
      await db
        .update(events)
        .set({ theme: { ...next.theme, ...(mobile ? { mobile } : {}) } })
        .where(eq(events.id, eventId));
    }
    if (patch.scenes || live) await storeScenes(eventId, next.scenes);
    changed(eventId);
    return next;
  });
}

/** Coloca uma cena no ar (null = volta ao modo automático). Para o rodízio. */
export async function setLiveScene(eventId: string, sceneId: string | null) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const { scenes } = await load(event);
    if (sceneId && !scenes.items.some((s) => s.id === sceneId)) throw new UserError("Cena não encontrada.");
    const next: ScenesState = { ...scenes, activeId: sceneId, rotation: { ...scenes.rotation, on: false } };
    await storeScenes(eventId, next);
    changed(eventId);
    return next;
  });
}

/** Rodízio: o telão troca sozinho entre as cenas marcadas. */
export async function setRotation(eventId: string, on: boolean) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const { scenes } = await load(event);
    if (on && rotationScenes(scenes).length < 2) throw new UserError("Marque pelo menos 2 cenas para o rodízio.");
    const next: ScenesState = { ...scenes, rotation: { on: !!on, since: on ? Date.now() : scenes.rotation.since } };
    await storeScenes(eventId, next);
    changed(eventId);
    return next;
  });
}
