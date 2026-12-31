import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckinBoard } from "@/components/checkin/CheckinBoard";
import { Logo } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";
import { getDb } from "@/db/client";
import { eventOfSlug, loadCheckin } from "@/lib/checkin/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Credenciamento", robots: { index: false, follow: false } };

/** Credenciamento por link, sem conta: /credenciamento/SLUG */
export default async function CheckinLinkPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = await getDb();
  const eventId = await eventOfSlug(db, slug);
  const data = eventId ? await loadCheckin(db, eventId) : null;
  if (!data) notFound();
  return (
    <div data-texture="off" className="stage-tool min-h-dvh bg-base-200/40">
      <header className="border-b border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <Logo size="text-base" href={null} />
          <ThemeController />
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-3xl space-y-4 px-4 py-5">
        <div>
          <h1 className="stage-display text-2xl">Credenciamento</h1>
          <p className="text-sm text-base-content/70">{data.event}</p>
        </div>
        <CheckinBoard source={{ slug }} initial={data} />
      </main>
    </div>
  );
}
