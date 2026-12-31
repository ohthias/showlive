import { PageEditor } from "@/components/page/PageEditor";
import { getDb } from "@/db/client";
import { loadConduct } from "@/lib/conduct/store";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadPageSettings } from "@/lib/page/store";
import { loadMap } from "@/lib/venue/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Página do evento" };

export default async function EventPageSettings({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await loadHubEvent(eventId, "admin");
  const db = await getDb();
  const [page, conduct, map] = await Promise.all([loadPageSettings(db, event.id), loadConduct(db, event.id), loadMap(db, event.id)]);
  return (
    <PageEditor
      eventId={event.id}
      eventName={event.name}
      slug={page.slug}
      published={page.published}
      saved={page.config}
      site={process.env.NEXT_PUBLIC_SHOWLIVE_URL ?? ""}
      conductOn={conduct.enabled}
      sponsors={event.theme.mobile?.sponsors.length ?? 0}
      map={!map.config?.floors.length ? "none" : map.public ? "public" : "internal"}
      hasWhen={!!event.startsAt && !!event.location}
    />
  );
}
