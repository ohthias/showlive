import { auth } from "@clerk/nextjs/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { events } from "@/db/schema";
import { apiCatalog, toApiEvent } from "@/lib/api/events";
import { getIdentity } from "@/lib/auth/access";
import { createEventFor, CreateEventError } from "@/lib/events/create";
import { loadReadyTemplates } from "@/lib/events/ready-templates";
import { loadEventTemplates, summarizeTemplate } from "@/lib/events/templates";
import type { CreateEventInput } from "@/lib/events/input";
import { listMyEvents, loadPrefs, loadTemplates } from "@/lib/live/hub-data";

/**
 * API para o painel do RoboStage, chamada de servidor para servidor com o
 * token de sessão do Clerk da pessoa. Contrato em lib/api/events.ts.
 */
export const dynamic = "force-dynamic";

const MAX_BODY = 100_000;
const MAX_PER_HOUR = 20;
const site = () => (process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? "https://showlive.robostage.com.br").replace(/\/$/, "");
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status: number) => json({ error }, status);

/** Exige o token no cabeçalho: só o cookie não basta, para outro site não agir em nome da pessoa. */
async function bearerUser(req: Request) {
  if (!/^Bearer \S+$/i.test(req.headers.get("authorization") ?? "")) return null;
  return (await auth()).userId;
}

export async function GET(req: Request) {
  const userId = await bearerUser(req);
  if (!userId) return fail("Sua sessão não foi aceita pelo ShowLive. Saia e entre de novo.", 401);
  try {
    const db = await getDb();
    const [list, prefs, templates, eventTemplates] = await Promise.all([listMyEvents(userId), loadPrefs(userId), loadTemplates(userId), loadEventTemplates(db, userId)]);
    return json({ events: list.map((e) => toApiEvent(e, site())), catalog: apiCatalog(prefs, templates, [...eventTemplates, ...(await loadReadyTemplates(db, prefs))].map(summarizeTemplate)), hubUrl: `${site()}/hub` });
  } catch (err) {
    console.error("[api/v1/events]", err);
    return fail("Não foi possível carregar seus eventos agora.", 500);
  }
}

export async function POST(req: Request) {
  const userId = await bearerUser(req);
  if (!userId) return fail("Sua sessão não foi aceita pelo ShowLive. Saia e entre de novo.", 401);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return fail("Pedido grande demais.", 413);
  let input: CreateEventInput;
  try {
    input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
  } catch {
    return fail("Pedido inválido.", 400);
  }

  try {
    const db = await getDb();
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(events)
      .where(and(eq(events.ownerId, userId), gt(events.createdAt, new Date(Date.now() - 3_600_000))));
    if (n >= MAX_PER_HOUR) return fail("Muitos eventos criados na última hora. Tente de novo mais tarde.", 429);

    const me = await getIdentity();
    const { id, format, created } = await createEventFor(db, { userId, email: me?.email, name: me?.name }, input);
    return json({ id, format, hubUrl: `${site()}/hub/${id}` }, created ? 201 : 200);
  } catch (err) {
    if (err instanceof CreateEventError) return fail(err.message, 422);
    console.error("[api/v1/events]", err);
    return fail("Não foi possível criar o evento agora.", 500);
  }
}
