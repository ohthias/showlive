import { AwardsTabs } from "@/components/prizes/AwardsTabs";
import { PrizeManager } from "@/components/prizes/PrizeManager";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadPrizeRoom } from "@/lib/prizes/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prêmios" };

export default async function PrizesPage({ params }: { params: Promise<{ eventId: string }> }) {
  // Só admins: a página tem classificação, fichas e vencedoras.
  const { event } = await loadHubEvent((await params).eventId, "admin");
  return (
    <>
      <AwardsTabs eventId={event.id} active="premios" />
      <PrizeManager eventId={event.id} room={await loadPrizeRoom(event)} />
    </>
  );
}
