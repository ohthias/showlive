import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpeechReader } from "@/components/speeches/SpeechReader";
import { getDb } from "@/db/client";
import { loadReading } from "@/lib/speeches/store";

export const dynamic = "force-dynamic";

const load = cache(async (slug: string) => loadReading(await getDb(), slug));
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).slug);
  return { title: data ? (data.list ? `Discursos · ${data.event}` : data.speeches[0].title) : "Discurso", robots: { index: false, follow: false } };
}

/** Leitura por link: /discurso/SLUG (um discurso, ou a lista do evento). */
export default async function SpeechReadingPage({ params }: Props) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  return <SpeechReader slug={slug} initial={data} />;
}
