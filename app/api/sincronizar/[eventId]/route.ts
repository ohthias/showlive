import { MAX_SYNC, type OutboxItem } from "@/lib/offline/types";
import { syncOutbox } from "@/lib/offline/sync";
import { getEventById } from "@/lib/live/snapshot";
import { sameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

/**
 * POST /api/sincronizar/:eventId — envios guardados pela mesa sem internet.
 * É rota, e não Server Action, porque o aparelho pode estar com a página de
 * uma versão anterior do site, cujas ações já não existem.
 */
export async function POST(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;
  if (!sameOrigin(req) || !/^[0-9a-f-]{36}$/i.test(eventId)) return Response.json({ error: "Sem acesso" }, { status: 403, headers });
  const body = (await req.json().catch(() => null)) as { items?: OutboxItem[] } | null;
  if (!Array.isArray(body?.items)) return Response.json({ error: "Pedido inválido" }, { status: 400, headers });
  const results = await syncOutbox(eventId, body.items.slice(0, MAX_SYNC));
  if (results) return Response.json({ results }, { headers });
  const event = await getEventById(eventId);
  const error = event && event.status !== "live" ? "O evento não está ao vivo. Mostre esta tela à organização." : "Entre de novo com o código da mesa para enviar.";
  return Response.json({ error }, { status: 403, headers });
}
