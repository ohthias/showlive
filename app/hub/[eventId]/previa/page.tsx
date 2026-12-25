import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { eventSettings } from "@/db/schema";
import { Telao } from "@/components/live/Telao";
import { loadHubEvent } from "@/lib/live/hub-data";
import { sanitizeScenes } from "@/lib/live/scenes";
import { buildSnapshot } from "@/lib/live/snapshot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prévia do telão" };

/**
 * Prévia do telão para a organização — funciona mesmo fora do ar (sem código).
 * `?scene=<id>` mostra uma cena específica; `?scene=auto`, o modo automático.
 * O Creator manda o rascunho inteiro por postMessage. Em tela estreita, a mesma página mostra o celular.
 */
export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ scene?: string }>;
}) {
  const { eventId } = await params;
  const { scene } = await searchParams;
  const { event } = await loadHubEvent(eventId, "scorer");
  const snapshot = await buildSnapshot(event, "public");
  // O telão público só recebe a cena no ar; a prévia da organização precisa de todas.
  const db = await getDb();
  const [row] = await db.select({ scenes: eventSettings.scenes }).from(eventSettings).where(eq(eventSettings.eventId, event.id)).limit(1);
  snapshot.settings.scenes = sanitizeScenes(row?.scenes);
  const forceScene = scene && /^(auto|[a-z0-9]{4,16})$/.test(scene) ? scene : undefined;
  return (
    <div className="fixed inset-0 z-50 overflow-auto">
      <Telao initial={snapshot} preview forceScene={forceScene} />
    </div>
  );
}
