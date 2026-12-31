import { CalendarDays } from "lucide-react";
import { ScheduleManager } from "@/components/schedule/ScheduleManager";
import { ScheduleSetup } from "@/components/schedule/ScheduleSetup";
import { EmptyState } from "@/components/ui/brand";
import { hasRole } from "@/lib/auth/access";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadSchedule, scheduleSuggestion } from "@/lib/schedule/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cronograma" };

export default async function SchedulePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, role } = await loadHubEvent(eventId);
  const isAdmin = hasRole(role, "admin");
  const data = await loadSchedule(event);
  if (data) return <ScheduleManager eventId={event.id} initial={data} isAdmin={isAdmin} live={event.status === "live"} site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? ""} />;
  if (!isAdmin) return <EmptyState icon={<CalendarDays size={22} />} title="Cronograma ainda não montado" text="A organização ainda não definiu os dias e horários deste evento." />;
  return <ScheduleSetup eventId={event.id} suggestion={await scheduleSuggestion(event)} />;
}
