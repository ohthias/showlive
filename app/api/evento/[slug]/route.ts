import { getDb } from "@/db/client";
import { pageLoaders } from "@/lib/page/loaders";
import { loadPublicLive } from "@/lib/page/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/evento/:slug — avisos, chamadas e agenda da página pública. O cache curto da CDN segura o público inteiro. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const data = await loadPublicLive(await getDb(), (await ctx.params).slug, pageLoaders);
  if (!data) return Response.json({ error: "Página fora do ar" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=0, s-maxage=8, stale-while-revalidate=20" } });
}
