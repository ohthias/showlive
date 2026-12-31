import { ProjectionWindow } from "@/components/awards/ProjectionWindow";
import { loadHubEvent } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Projeção da premiação" };

export default async function ProjectionPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId, "admin");
  return <ProjectionWindow eventId={event.id} theme={event.theme} />;
}
