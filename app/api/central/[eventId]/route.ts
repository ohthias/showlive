import { auth } from "@clerk/nextjs/server";
import { getMembership, hasRole } from "@/lib/auth/access";
import { getEventById } from "@/lib/live/snapshot";
import { loadOps } from "@/lib/ops/load";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — dados da central, da fila e do assistente. Só membros do evento. */
export async function GET(_req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  const { eventId } = await ctx.params;
  const { userId } = await auth();
  const role = userId && /^[0-9a-f-]{36}$/i.test(eventId) ? await getMembership(eventId, userId) : null;
  const event = role ? await getEventById(eventId) : null;
  if (!event) return Response.json({ error: "Sem acesso" }, { status: 403, headers });
  return Response.json(await loadOps(event, hasRole(role, "admin")), { headers });
}
