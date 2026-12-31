import { CommandCenter } from "@/components/ops/CommandCenter";
import { getDb } from "@/db/client";
import { hasRole, scorerCanEdit } from "@/lib/auth/access";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadOps } from "@/lib/ops/load";
import { loadMap } from "@/lib/venue/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Central" };

export default async function CentralPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, role } = await loadHubEvent(eventId);
  const isAdmin = hasRole(role, "admin");
  const [ops, map, canEdit] = await Promise.all([loadOps(event, isAdmin), loadMap(await getDb(), event.id), isAdmin || scorerCanEdit(event.id)]);
  // Sem nenhuma peça ligada a um local, a planta não informa nada aqui.
  const useful = map.config?.floors.filter((f) => f.items.some((i) => i.venueId)) ?? [];
  return <CommandCenter initial={ops} map={useful.length ? { floors: useful } : null} canEditScores={canEdit} />;
}
