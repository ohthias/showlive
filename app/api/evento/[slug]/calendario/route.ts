import { getDb } from "@/db/client";
import { pageLoaders } from "@/lib/page/loaders";
import { loadPublicEvent } from "@/lib/page/store";
import { fold, icsDate, icsText } from "@/lib/schedule/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — o evento como compromisso, para a agenda do celular. Sem hora de término: o ShowLive não a conhece. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const e = await loadPublicEvent(await getDb(), slug, pageLoaders);
  if (!e?.startsAt) return new Response("Sem data", { status: 404 });
  const site = process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? "https://showlive.robostage.com.br";
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RoboStage//ShowLive//PT-BR",
    "BEGIN:VEVENT",
    `UID:evento-${slug}@showlive.robostage.com.br`,
    `DTSTAMP:${icsDate(Date.now())}`,
    `DTSTART:${icsDate(Date.parse(e.startsAt))}`,
    `SUMMARY:${icsText(e.name)}`,
    ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
    ...(e.tagline ? [`DESCRIPTION:${icsText(e.tagline)}`] : []),
    `URL:${site}/evento/${slug}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return new Response(body.map(fold).join("\r\n") + "\r\n", { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="evento.ics"` } });
}
