import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db/client";
import { getMembership } from "@/lib/auth/access";
import { getEventById } from "@/lib/live/snapshot";
import { loadSchedule } from "@/lib/schedule/data";
import { stateKey } from "@/lib/schedule/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };

/**
 * GET /api/cronograma/:eventId?key=… — estado do cronograma para a organização.
 * Com a mesma `key` responde só "sem novidade": a tela pergunta a cada poucos
 * segundos e a consulta custa um SELECT.
 */
export async function GET(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;
  const { userId } = await auth();
  if (!UUID.test(eventId) || !userId || !(await getMembership(eventId, userId))) return Response.json({ error: "Sem acesso" }, { status: 403, headers });
  const key = new URL(req.url).searchParams.get("key");
  if (key && key === (await stateKey(await getDb(), eventId))) return Response.json({ unchanged: true, serverNow: Date.now() }, { headers });
  const event = await getEventById(eventId);
  const data = event ? await loadSchedule(event) : null;
  if (!data) return Response.json({ error: "Cronograma não encontrado" }, { status: 404, headers });
  return Response.json(data, { headers });
}
