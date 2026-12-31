import { MapEditor } from "@/components/venue/MapEditor";
import { getDb } from "@/db/client";
import { loadHubEvent } from "@/lib/live/hub-data";
import { loadPageSettings } from "@/lib/page/store";
import { allVenues } from "@/lib/schedule/schedule";
import { loadSources, loadState } from "@/lib/schedule/store";
import { loadMap } from "@/lib/venue/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Planta" };

export default async function MapPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event } = await loadHubEvent((await params).eventId, "admin");
  const db = await getDb();
  const [map, page, loaded] = await Promise.all([loadMap(db, event.id), loadPageSettings(db, event.id), loadState(db, event)]);
  const src = loaded?.state ?? (await loadSources(db, event, []));
  return (
    <MapEditor
      eventId={event.id}
      format={event.format}
      saved={map.config}
      isPublic={map.public}
      version={map.version}
      venues={loaded ? allVenues(loaded.state) : src.eventVenues}
      teams={src.teams.map((t) => ({ id: t.id, name: t.name }))}
      pageOn={page.published}
    />
  );
}
