import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db/client";
import { getMembership } from "@/lib/auth/access";
import { getCaller } from "@/lib/help/caller";
import { activeCalls, closedCalls, myCall } from "@/lib/help/store";
import { getEventById } from "@/lib/live/snapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/chamados/:eventId?como=mesa|banca → só o pedido de quem pergunta.
 * ?como=hub[&historico=1] → a fila, para membros do evento.
 */
export async function GET(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  const denied = () => Response.json({ error: "Sem acesso" }, { status: 403, headers });
  const { eventId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return denied();
  const q = new URL(req.url).searchParams;
  const as = q.get("como");
  const db = await getDb();
  if (as === "mesa" || as === "banca") {
    const event = await getEventById(eventId);
    const caller = event && (await getCaller(event, as));
    if (!caller) return denied();
    return Response.json({ call: await myCall(db, eventId, caller.id), serverNow: Date.now() }, { headers });
  }
  const { userId } = await auth();
  if (!userId || !(await getMembership(eventId, userId))) return denied();
  const [active, closed] = await Promise.all([activeCalls(db, eventId), q.get("historico") ? closedCalls(db, eventId) : Promise.resolve([])]);
  return Response.json({ active, closed, serverNow: Date.now() }, { headers });
}
