import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db/client";
import { getIdentity, getMembership } from "@/lib/auth/access";
import { cleanText } from "@/lib/auth/action";
import type { CheckinPatch } from "@/lib/checkin/checkin";
import { applyCheckin, eventOfSlug } from "@/lib/checkin/store";
import { sameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
interface Body {
  slug?: string;
  eventId?: string;
  name?: string;
  items?: { id: string; teamId: string; patch: CheckinPatch; at: number }[];
}

/** POST — chegadas marcadas sem internet, na ordem em que foram feitas. Repetir não muda o resultado. */
export async function POST(req: Request) {
  const denied = (error = "Este link foi desativado. Peça o novo à organização.") => Response.json({ error }, { status: 403, headers });
  if (!sameOrigin(req)) return denied();
  const b = (await req.json().catch(() => null)) as Body | null;
  if (!Array.isArray(b?.items)) return Response.json({ error: "Pedido inválido" }, { status: 400, headers });
  const db = await getDb();
  let eventId: string | null = null;
  let by = "Voluntário";
  if (typeof b.slug === "string") {
    eventId = await eventOfSlug(db, b.slug);
    by = cleanText(b.name, 30) || by;
  } else if (typeof b.eventId === "string" && /^[0-9a-f-]{36}$/i.test(b.eventId)) {
    const { userId } = await auth();
    if (!userId || !(await getMembership(b.eventId, userId))) return denied("Entre de novo na sua conta para enviar.");
    eventId = b.eventId;
    by = (await getIdentity())?.name ?? "Organização";
  }
  if (!eventId) return denied();
  const done: string[] = [];
  for (const i of b.items.slice(0, 200)) {
    // Equipe removida do evento: não há o que gravar, sai da fila.
    await applyCheckin(db, eventId, String(i?.teamId), i?.patch ?? {}, by, Number(i?.at) || undefined);
    done.push(String(i?.id));
  }
  return Response.json({ done }, { headers });
}
