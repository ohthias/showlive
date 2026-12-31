import { getDb } from "@/db/client";
import { loadReading } from "@/lib/speeches/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/discurso/:slug — o que o link pode mostrar agora. Sem cache: recolher o link vale na hora. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  const data = await loadReading(await getDb(), (await ctx.params).slug);
  return data ? Response.json(data, { headers }) : Response.json({ error: "Discurso não encontrado" }, { status: 404, headers });
}
