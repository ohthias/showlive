import { HelpQueue } from "@/components/help/HelpQueue";
import { getDb } from "@/db/client";
import { activeCalls, closedCalls } from "@/lib/help/store";
import { loadHubEvent } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chamados" };

export default async function HelpPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId);
  const db = await getDb();
  const [active, closed] = await Promise.all([activeCalls(db, event.id), closedCalls(db, event.id)]);
  return <HelpQueue eventId={event.id} live={event.status === "live"} initial={{ active, closed, serverNow: Date.now() }} />;
}
