import { redirect } from "next/navigation";
import { PrintSchedule } from "@/components/schedule/PrintSchedule";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadSchedule } from "@/lib/schedule/data";
import { publicSchedule } from "@/lib/schedule/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Imprimir cronograma" };

export default async function PrintSchedulePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId);
  const data = await loadSchedule(event);
  if (!data) redirect(`/hub/${event.id}/cronograma`);
  return (
    <PrintSchedule
      eventId={event.id}
      eventName={event.name}
      publicView={publicSchedule(data.state, [], data.updatedAt, null)}
      fullView={publicSchedule(data.state, [], data.updatedAt, null, true)}
    />
  );
}
