import { SmartQueue } from "@/components/ops/SmartQueue";
import { hasRole } from "@/lib/auth/access";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadOps } from "@/lib/ops/load";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fila" };

export default async function QueuePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event, role } = await loadHubEvent((await params).eventId);
  const isAdmin = hasRole(role, "admin");
  return <SmartQueue initial={await loadOps(event, isAdmin)} isAdmin={isAdmin} />;
}
