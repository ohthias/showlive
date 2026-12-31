"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { userPreferences } from "@/db/schema";
import { requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { setFunction } from "@/lib/hub/functions";

/**
 * Liga ou desliga uma função do painel. Vale para o cargo, em todos os eventos
 * da pessoa. Não dá nem tira acesso. (savePreferences descarta chaves fora de
 * DEFAULT_PREFS, por isso esta ação é própria.)
 */
export async function setHubFunction(eventId: string, fn: string, on: boolean) {
  return run(async () => {
    const { userId, role } = await requireEventRole(eventId, "scorer");
    const db = await getDb();
    const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
    const hubFunctions = setFunction(row?.prefs.hubFunctions, role, fn, on === true);
    if (!hubFunctions) throw new UserError("Essa função não pode ser alterada no seu cargo.");
    const prefs = { ...(row?.prefs ?? {}), hubFunctions };
    await db
      .insert(userPreferences)
      .values({ userId, prefs })
      .onConflictDoUpdate({ target: userPreferences.userId, set: { prefs, updatedAt: new Date() } });
    revalidatePath("/hub", "layout");
    return null;
  });
}
