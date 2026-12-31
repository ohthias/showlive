import { CheckinAdmin } from "@/components/checkin/CheckinAdmin";
import { CheckinBoard } from "@/components/checkin/CheckinBoard";
import { getDb } from "@/db/client";
import { hasRole } from "@/lib/auth/access";
import { loadCheckin, loadSettings } from "@/lib/checkin/store";
import { loadHubEvent } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Credenciamento" };

export default async function CheckinPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, role } = await loadHubEvent(eventId);
  const db = await getDb();
  const [data, settings] = await Promise.all([loadCheckin(db, event.id), loadSettings(db, event.id)]);
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-black tracking-tight">Credenciamento</h2>
      {hasRole(role, "admin") && <CheckinAdmin key={JSON.stringify(settings.steps)} eventId={event.id} {...settings} site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? ""} />}
      <CheckinBoard source={{ eventId: event.id }} initial={data!} />
    </div>
  );
}
