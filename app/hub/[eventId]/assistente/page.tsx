import { Assistant } from "@/components/ops/Assistant";
import { hasRole } from "@/lib/auth/access";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadOps } from "@/lib/ops/load";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assistente" };

export default async function AssistantPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event, role } = await loadHubEvent((await params).eventId);
  const isAdmin = hasRole(role, "admin");
  return <Assistant initial={await loadOps(event, isAdmin)} isAdmin={isAdmin} />;
}
