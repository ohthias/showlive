import { getDb } from "@/db/client";
import { cleanText } from "@/lib/auth/action";
import { getCaller } from "@/lib/help/caller";
import { getEventById } from "@/lib/live/snapshot";
import { beat } from "@/lib/ops/store";
import { sameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — sinal de vida da mesa ou da sala, a cada 30 s, com o evento ao vivo. */
export async function POST(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;
  const no = (status: number) => new Response(null, { status });
  if (!sameOrigin(req) || !/^[0-9a-f-]{36}$/i.test(eventId)) return no(403);
  const b = (await req.json().catch(() => null)) as { como?: string; busy?: boolean; detail?: string; queued?: number } | null;
  if (b?.como !== "mesa" && b?.como !== "banca") return no(400);
  const event = await getEventById(eventId);
  if (event?.status !== "live") return no(204);
  const who = await getCaller(event, b.como);
  if (!who) return no(403);
  const queued = Math.min(999, Math.max(0, Math.trunc(Number(b.queued)) || 0));
  await beat(await getDb(), eventId, who, b.como, { busy: b.busy === true, detail: cleanText(b.detail, 80), queued });
  return no(204);
}
