import { SpeechesManager } from "@/components/speeches/SpeechesManager";
import { getDb } from "@/db/client";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadSpeeches } from "@/lib/speeches/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Discursos" };

export default async function SpeechesPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  // Só admins: os discursos de prêmio guardam a vencedora.
  const { event } = await loadHubEvent(eventId, "admin");
  return <SpeechesManager eventId={event.id} format={event.format} data={await loadSpeeches(await getDb(), event)} site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? ""} />;
}
