"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { requireEventRole } from "@/lib/auth/access";
import { run, UserError } from "@/lib/auth/action";
import { sanitizePage, type PageConfig } from "@/lib/page/page";
import { savePageSettings } from "@/lib/page/store";

export async function saveEventPage(eventId: string, input: { published: boolean; config: PageConfig }) {
  return run(async () => {
    await requireEventRole(eventId, "admin");
    let config: PageConfig;
    try {
      config = sanitizePage(input.config);
    } catch (err) {
      throw new UserError((err as Error).message);
    }
    await savePageSettings(await getDb(), eventId, { published: input.published === true, config });
    revalidatePath(`/hub/${eventId}`, "layout");
    return null;
  });
}
