import { eq } from "drizzle-orm";
import { Creator } from "@/components/creator/Creator";
import { TABS, type TabId } from "@/components/creator/tabs";
import { getDb } from "@/db/client";
import { eventSettings } from "@/db/schema";
import { loadHubEvent } from "@/lib/live/hub-data";
import { sanitizeMobile } from "@/lib/live/mobile";
import { toLiveSettings } from "@/lib/live/snapshot";
import { sanitizeTheme } from "@/lib/live/themes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Creator" };

export default async function CreatorPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ aba?: string }> }) {
  const { eventId } = await params;
  const { aba } = await searchParams;
  const { event } = await loadHubEvent(eventId, "admin");
  const db = await getDb();
  const [row] = await db.select().from(eventSettings).where(eq(eventSettings.eventId, event.id)).limit(1);
  const settings = toLiveSettings(row);
  return (
    <Creator
      eventId={event.id}
      eventName={event.name}
      code={event.code}
      live={event.status === "live"}
      settings={settings}
      initial={{ theme: sanitizeTheme(event.theme, event.theme), mobile: sanitizeMobile(event.theme.mobile, settings), scenes: settings.scenes }}
      initialTab={TABS.some((t) => t.id === aba) ? (aba as TabId) : "visual"}
    />
  );
}
