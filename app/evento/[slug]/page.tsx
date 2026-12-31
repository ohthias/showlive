import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventLanding } from "@/components/page/EventLanding";
import { getDb } from "@/db/client";
import { pageLoaders } from "@/lib/page/loaders";
import { loadPublicEvent } from "@/lib/page/store";

export const dynamic = "force-dynamic";

/** Título e página usam a mesma leitura. */
const load = cache(async (slug: string) => loadPublicEvent(await getDb(), slug, pageLoaders));
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await load((await params).slug);
  if (!e) return { title: "Evento", robots: { index: false } };
  const description = e.tagline || e.about.slice(0, 160) || "Evento de robótica no ShowLive.";
  return {
    title: e.name,
    description,
    robots: { index: false },
    openGraph: { title: e.name, description, images: e.cover ? [{ url: e.cover, alt: e.coverAlt }] : undefined },
  };
}

/** Página pública do evento, sem conta: /evento/SLUG */
export default async function PublicEventPage({ params }: Props) {
  const { slug } = await params;
  const event = await load(slug);
  if (!event) notFound();
  return <EventLanding e={event} slug={slug} />;
}
