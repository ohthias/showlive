import { AwardsEditor } from "@/components/awards/AwardsEditor";
import { AwardsTabs } from "@/components/prizes/AwardsTabs";
import { loadCeremony } from "@/lib/awards/data";
import { loadHubEvent } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Premiação" };

export default async function AwardsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  // Só admins: a página tem as vencedoras.
  const { event } = await loadHubEvent(eventId, "admin");
  const c = await loadCeremony(event);
  return (
    <>
      <AwardsTabs eventId={event.id} active="cerimonia" />
      <AwardsEditor eventId={event.id} eventName={event.name} onAir={!!c.live} initial={c.deck} version={c.version} teams={c.teams} theme={c.theme} showDetails={c.showDetails} sources={c.sources} season={event.season} />
    </>
  );
}
