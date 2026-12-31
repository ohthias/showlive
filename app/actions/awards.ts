"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { eventAwards } from "@/db/schema";
import { requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { sanitizeDeck, stepsOf, type AwardsCursor, type AwardsDeck } from "@/lib/awards/awards";
import { loadAwards } from "@/lib/awards/store";
import { nudge } from "@/lib/live/live-hub";

/**
 * Grava a cerimônia. `base` é a versão que a pessoa abriu: se outra pessoa
 * gravou nesse meio tempo, recusa em vez de apagar o trabalho dela.
 */
export async function saveAwards(eventId: string, deck: AwardsDeck, base: number) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    const clean = sanitizeDeck(deck);
    const rows =
      base === 0
        ? await db.insert(eventAwards).values({ eventId, deck: clean }).onConflictDoNothing().returning({ version: eventAwards.version })
        : await db
            .update(eventAwards)
            .set({ deck: clean, version: base + 1, updatedAt: new Date() })
            .where(and(eq(eventAwards.eventId, eventId), eq(eventAwards.version, base)))
            .returning({ version: eventAwards.version });
    if (!rows.length) throw new UserError("Outra pessoa salvou a cerimônia. Recarregue a página para ver a versão atual.");
    nudge(eventId);
    revalidatePath(`/hub/${eventId}/premiacao`, "layout");
    return { deck: clean, version: rows[0].version };
  });
}

/**
 * Leva o telão a um passo exato (não a "próximo"): clique repetido ou dois
 * controles abertos não pulam uma revelação. null tira a cerimônia do ar.
 */
export async function setAwardsLive(eventId: string, target: { slideId: string; step: number } | null) {
  return run(async () => {
    const { event } = await requireEventRole(eventId, "admin");
    const db = await getDb();
    let live: AwardsCursor | null = null;
    const { deck, version } = await loadAwards(eventId);
    if (target) {
      if (event.status !== "live") throw new UserError("Coloque o evento ao vivo para mostrar a cerimônia no telão.");
      const slide = deck.slides.find((s) => s.id === target.slideId);
      if (!slide) throw new UserError("Este slide não existe mais. Recarregue a página.");
      const step = Math.min(Math.max(0, Math.trunc(Number(target.step)) || 0), stepsOf(deck, slide).length - 1);
      live = { slideId: slide.id, step, at: Date.now() };
    }
    await db.update(eventAwards).set({ live, updatedAt: new Date() }).where(eq(eventAwards.eventId, eventId));
    nudge(eventId);
    return { live, version };
  });
}
