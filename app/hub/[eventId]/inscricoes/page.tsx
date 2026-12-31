import { count, eq } from "drizzle-orm";
import { RegistrationManager } from "@/components/registration/RegistrationManager";
import { getDb } from "@/db/client";
import { teams } from "@/db/schema";
import { loadHubEvent } from "@/lib/live/hub-data";
import { publicConduct } from "@/lib/conduct/store";
import { listRegistrations, loadRegistration } from "@/lib/registration/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inscrições" };

export default async function RegistrationsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, role } = await loadHubEvent(eventId, "admin");
  const db = await getDb();
  const [r, rows, conduct, [{ n }]] = await Promise.all([
    loadRegistration(db, event.id),
    listRegistrations(db, event.id),
    publicConduct(db, event.id),
    db.select({ n: count() }).from(teams).where(eq(teams.eventId, event.id)),
  ]);
  return (
    <RegistrationManager
      key={`${r.slug}:${r.open}`}
      eventId={event.id}
      eventName={event.name}
      draft={event.status === "draft"}
      isOwner={role === "owner"}
      site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? ""}
      slug={r.slug}
      settings={{
        open: r.open,
        autoApprove: r.autoApprove,
        maxTeams: r.maxTeams,
        closesAt: r.closesAt?.toISOString() ?? null,
        info: r.info,
        rulesUrl: r.rulesUrl,
        contact: r.contact,
      }}
      form={r.form}
      conduct={conduct}
      teams={n}
      rows={rows.map(({ token: _t, eventId: _e, createdAt, decidedAt: _d, ...x }) => ({ ...x, createdAt: createdAt.toISOString() }))}
    />
  );
}
