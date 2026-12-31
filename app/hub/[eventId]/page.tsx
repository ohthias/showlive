import { auth } from "@clerk/nextjs/server";
import { Overview } from "@/components/hub/Overview";
import { hasRole } from "@/lib/auth/access";
import { loadHubFacts } from "@/lib/hub/facts";
import { activeFunctions } from "@/lib/hub/functions";
import { loadHubEvent, loadPrefs, refereeCodes } from "@/lib/live/hub-data";
import { buildSnapshot } from "@/lib/live/snapshot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visão geral" };

export default async function EventOverview({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, role } = await loadHubEvent(eventId);
  const { userId } = await auth();
  const [snapshot, codes, facts, prefs] = await Promise.all([buildSnapshot(event, "staff"), refereeCodes(event.id), loadHubFacts(event), loadPrefs(userId!)]);
  return (
    <Overview
      initial={snapshot}
      facts={facts}
      codes={codes}
      role={role}
      functions={activeFunctions(role, prefs.hubFunctions, facts.judging.rubrics > 0)}
      isAdmin={hasRole(role, "admin")}
      canEditScores={hasRole(role, "admin") || (role === "scorer" && snapshot.settings.scorersCanEdit)}
      site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? "https://showlive.robostage.com.br"}
    />
  );
}
