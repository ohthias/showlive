import { loadPublicPage } from "@/lib/schedule/data";
import { toIcs } from "@/lib/schedule/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/programacao/:slug/calendario[?equipe=&local=&cronograma=] — arquivo .ics. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const page = await loadPublicPage(slug);
  if (!page) return new Response("Programação não encontrada", { status: 404 });
  const q = new URL(req.url).searchParams;
  const [team, venue, track] = [q.get("equipe"), q.get("local"), q.get("cronograma")];
  const site = process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? "https://showlive.robostage.com.br";
  const body = toIcs(
    page.schedule,
    page.event.name,
    `${site}/programacao/${slug}`,
    // Sem equipe marcada, a atividade é de todos: entra na agenda de qualquer equipe.
    (i) => (!team || !i.teams.length || i.teams.includes(team)) && (!venue || i.venues.includes(venue)) && (!track || i.trackId === track),
  );
  return new Response(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="programacao.ics"', "Cache-Control": "public, max-age=0, s-maxage=30" },
  });
}
