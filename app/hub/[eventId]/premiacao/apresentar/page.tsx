import { redirect } from "next/navigation";
import { Presenter } from "@/components/awards/Presenter";
import { loadCeremony } from "@/lib/awards/data";
import { loadHubEvent } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apresentar premiação" };

export default async function PresentPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId, "admin");
  const c = await loadCeremony(event);
  if (!c.deck.slides.length) redirect(`/hub/${event.id}/premiacao`);
  return <Presenter eventId={event.id} eventName={event.name} eventLive={event.status === "live"} deck={c.deck} version={c.version} initialLive={c.live} teams={c.teams} theme={c.theme} showDetails={c.showDetails} />;
}
