import { getDb } from "@/db/client";
import { eventOfSlug, loadCheckin } from "@/lib/checkin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/credenciamento/:slug — lista do link aberto. Sem cache: desativar vale na hora. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const db = await getDb();
  const eventId = await eventOfSlug(db, (await ctx.params).slug);
  const data = eventId ? await loadCheckin(db, eventId) : null;
  return Response.json(data ?? { error: "Link desativado" }, { status: data ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
}
