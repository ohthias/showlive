import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db/client";
import { getMembership } from "@/lib/auth/access";
import { loadCheckin } from "@/lib/checkin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/credenciamento/evento/:id — a mesma lista, para membros do evento. */
export async function GET(_req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  const { eventId } = await ctx.params;
  const { userId } = await auth();
  if (!/^[0-9a-f-]{36}$/i.test(eventId) || !userId || !(await getMembership(eventId, userId))) return Response.json({ error: "Sem acesso" }, { status: 403, headers });
  const data = await loadCheckin(await getDb(), eventId);
  return Response.json(data ?? {}, { status: data ? 200 : 404, headers });
}
