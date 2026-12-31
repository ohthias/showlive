"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { rubricLinks, rubrics } from "@/db/schema";
import { AccessError, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { linkSlug } from "@/lib/codes/link-slug";
import { rubricOfSlug, sessionForLink, SheetError, writeSheet, type SheetInput } from "@/lib/judging/sheets";

/** Rubrica respondida por voluntários, por link e sem conta. */

export async function setRubricLink(eventId: string, rubricId: string, shared: boolean) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    const db = await getDb();
    const [r] = await db.select({ id: rubrics.id }).from(rubrics).where(and(eq(rubrics.id, rubricId), eq(rubrics.eventId, eventId))).limit(1);
    if (!r) throw new UserError("Rubrica não encontrada.");
    // Desativar troca o endereço: o link antigo não volta a valer.
    const set = shared ? { shared: true } : { shared: false, slug: linkSlug() };
    await db.insert(rubricLinks).values({ rubricId, slug: linkSlug(), shared: !!shared }).onConflictDoUpdate({ target: rubricLinks.rubricId, set });
    revalidatePath(`/hub/${eventId}/avaliacao/rubricas`);
    return null;
  });
}

export async function saveSheetByLink(slug: string, teamId: string, input: SheetInput, rawName: string) {
  return run(async () => {
    const db = await getDb();
    const ctx = await rubricOfSlug(db, String(slug));
    if (!ctx) throw new AccessError("Este link foi desativado. Peça o novo à organização.");
    if (ctx.locked) throw new UserError("As avaliações foram travadas pela organização.");
    const name = cleanText(rawName, 30);
    if (name.length < 2) throw new UserError("Diga seu nome para o histórico das fichas.");
    const session = await sessionForLink(db, ctx, String(teamId));
    if (!session) throw new UserError("Equipe não encontrada.");
    try {
      const r = await writeSheet(db, session, ctx.rubric, input, { by: `link:${ctx.rubric.id}`, label: `${name} · Voluntário` });
      revalidatePath(`/hub/${ctx.event.id}`, "layout");
      revalidatePath("/banca", "layout");
      return r;
    } catch (err) {
      if (err instanceof SheetError) throw new UserError(err.message);
      throw err;
    }
  });
}
