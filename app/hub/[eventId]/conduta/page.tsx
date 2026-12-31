import { asc, eq } from "drizzle-orm";
import { ConductManager } from "@/components/conduct/ConductManager";
import { getDb } from "@/db/client";
import { teams } from "@/db/schema";
import { listReports, loadConduct } from "@/lib/conduct/store";
import { loadHubEvent } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conduta" };

export default async function ConductPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId, "admin");
  const db = await getDb();
  const [code, reports, teamRows] = await Promise.all([
    loadConduct(db, event.id),
    listReports(db, event.id),
    db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, event.id)).orderBy(asc(teams.name)),
  ]);
  return (
    <ConductManager
      key={code.version}
      eventId={event.id}
      code={{ enabled: code.enabled, body: code.body, contact: code.contact, version: code.version }}
      teams={teamRows}
      reports={reports.map((r) => ({
        id: r.id,
        teamId: r.teamId,
        about: r.about,
        kind: r.kind,
        action: r.action,
        note: r.note,
        by: r.byLabel,
        at: r.createdAt.toISOString(),
      }))}
    />
  );
}
