import { PagePreview } from "@/components/page/PagePreview";
import { getDb } from "@/db/client";
import { loadHubEvent } from "@/lib/live/hub-data";
import { pageLoaders } from "@/lib/page/loaders";
import { loadPagePreview } from "@/lib/page/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prévia da página" };

/** O que a página do evento vai mostrar, com o rascunho do editor. Aberta num iframe por /pagina. */
export default async function PagePreviewRoute({ params }: { params: Promise<{ eventId: string }> }) {
  const { event } = await loadHubEvent((await params).eventId, "admin");
  const { data, config } = await loadPagePreview(await getDb(), event, pageLoaders);
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-base-100">
      <PagePreview data={data} config={config} />
    </div>
  );
}
