import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { eventSettings, rounds, scores, teams } from "@/db/schema";
import { EventSettingsForm } from "@/components/hub/EventSettingsForm";
import { SaveEventTemplateButton } from "@/components/hub/SaveEventTemplateButton";
import { loadEventTemplates } from "@/lib/events/templates";
import { loadHubEvent } from "@/lib/live/hub-data";
import { toLiveSettings } from "@/lib/live/snapshot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Configurações" };

export default async function SettingsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, role, userId } = await loadHubEvent(eventId, "admin");
  const db = await getDb();
  const [roundRows, [settings], [{ n: teamCount }], templates] = await Promise.all([
    db
      .select({
        id: rounds.id,
        name: rounds.name,
        kind: rounds.kind,
        meta: rounds.meta,
        scores: sql<number>`(select count(*)::int from ${scores} where ${scores.roundId} = ${rounds.id})`,
      })
      .from(rounds)
      .where(eq(rounds.eventId, event.id))
      .orderBy(asc(rounds.position)),
    db.select().from(eventSettings).where(eq(eventSettings.eventId, event.id)).limit(1),
    db.select({ n: sql<number>`count(*)::int` }).from(teams).where(eq(teams.eventId, event.id)),
    loadEventTemplates(db, userId),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-base-content/65">
          Valem só para este evento. O padrão dos próximos fica em{" "}
          <Link href="/hub/configuracoes" className="link">
            Configurações gerais
          </Link>
          .
        </p>
        <SaveEventTemplateButton size="sm" eventId={event.id} name={event.name} templates={templates.map(({ id, name }) => ({ id, name }))} />
      </div>
      <EventSettingsForm
        event={{ id: event.id, name: event.name, season: event.season, format: event.format, challengeName: event.challenge?.name ?? null, startsAt: event.startsAt?.toISOString() ?? null, location: event.location }}
        rounds={roundRows.map(({ meta, ...r }) => ({ ...r, arena: meta?.arenaId ? (event.league?.arenas.find((a) => a.id === meta.arenaId)?.name ?? null) : null }))}
        settings={toLiveSettings(settings, event.challenge?.scoring.direction ?? "higher")}
        teamCount={teamCount}
        isOwner={role === "owner"}
      />
    </div>
  );
}
