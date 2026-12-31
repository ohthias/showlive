import { loadPublicPage } from "@/lib/schedule/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/programacao/:slug — programação publicada, em JSON. A CDN responde
 * por 10 s, então centenas de celulares abertos viram poucas leituras do banco.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const page = await loadPublicPage((await ctx.params).slug);
  if (!page) return Response.json({ error: "Programação não encontrada" }, { status: 404, headers: { "Cache-Control": "public, max-age=0, s-maxage=5" } });
  return Response.json(page, { headers: { "Cache-Control": "public, max-age=0, s-maxage=10, stale-while-revalidate=20", "Access-Control-Allow-Origin": "*" } });
}
