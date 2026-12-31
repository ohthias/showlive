"use server";

import { getDb } from "@/db/client";
import { AccessError, getIdentity, requireEventRole } from "@/lib/auth/access";
import { cleanText, run, UserError } from "@/lib/auth/action";
import { getCaller, type HelpFrom } from "@/lib/help/caller";
import type { HelpKind } from "@/lib/help/help";
import { cancelCall, closeCall, openCall, takeCall } from "@/lib/help/store";
import { getEventById } from "@/lib/live/snapshot";

async function callerOf(eventId: string, from: HelpFrom) {
  const event = await getEventById(eventId);
  if (!event || event.status !== "live") throw new UserError("Os chamados funcionam com o evento ao vivo.");
  const caller = await getCaller(event, from);
  if (!caller) throw new AccessError("Sua sessão expirou. Entre de novo com o código.");
  return caller;
}

export async function askHelp(eventId: string, from: HelpFrom, kind: HelpKind, note: string) {
  return run(async () => {
    const caller = await callerOf(eventId, from);
    const text = cleanText(note, 140);
    if (kind === "other" && !text) throw new UserError("Escreva o que você precisa.");
    if (!(await openCall(await getDb(), eventId, caller, kind, text))) throw new UserError("Você já tem um chamado aberto.");
    return null;
  });
}

export async function cancelHelp(eventId: string, from: HelpFrom) {
  return run(async () => {
    const caller = await callerOf(eventId, from);
    await cancelCall(await getDb(), eventId, caller.id);
    return null;
  });
}

export async function answerHelp(eventId: string, id: string, action: "take" | "close") {
  return run(async () => {
    await requireEventRole(eventId, "scorer");
    const label = (await getIdentity())?.name ?? "Organização";
    const db = await getDb();
    if (action === "take") {
      if (!(await takeCall(db, eventId, id, label))) throw new UserError("Outra pessoa já assumiu ou o chamado foi cancelado.");
    } else await closeCall(db, eventId, id, label);
    return null;
  });
}
