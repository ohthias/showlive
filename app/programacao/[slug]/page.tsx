import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicSchedule } from "@/components/schedule/PublicSchedule";
import { loadPublicPage } from "@/lib/schedule/data";

export const dynamic = "force-dynamic";

/** Título e página usam a mesma leitura. */
const load = cache(loadPublicPage);

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ cronograma?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load((await params).slug);
  return { title: page ? `Programação · ${page.event.name}` : "Programação", robots: { index: false } };
}

/** Programação pública: /programacao/SLUG[?cronograma=<id>] */
export default async function PublicSchedulePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { cronograma = "" } = await searchParams;
  const page = await load(slug);
  if (!page) notFound();
  return <PublicSchedule slug={slug} initial={page} initialTrack={cronograma} serverNow={Date.now()} />;
}
