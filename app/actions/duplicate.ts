"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { duplicateEvent, type DuplicateOptions } from "@/lib/events/duplicate";

export async function duplicateEventAction(eventId: string, input: DuplicateOptions) {
  return run(async () => {
    const { event, userId } = await requireEventRole(eventId, "admin");
    const name = cleanText(input.name, 80);
    if (name.length < 3) throw new UserError("Dê um nome com pelo menos 3 letras.");
    const me = await getIdentity();
    const id = await duplicateEvent(await getDb(), event, { userId, email: me?.email ?? "", name: me?.name ?? null }, { name, teams: !!input.teams, judging: !!input.judging, members: !!input.members });
    revalidatePath("/hub");
    return { id };
  });
}
