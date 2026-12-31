import { EventRecap } from "@/components/recap/EventRecap";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadRecap } from "@/lib/recap/load";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resumo do evento" };

export default async function RecapPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId, "admin");
  const data = await loadRecap(event);
  return <EventRecap eventId={event.id} eventName={event.name} finished={event.status === "finished"} {...data} />;
}
