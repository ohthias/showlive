import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Telao } from "@/components/live/Telao";
import { normalizeCode } from "@/lib/codes/codes";
import { getSnapshot } from "@/lib/live/live-hub";
import { getEventByCode } from "@/lib/live/snapshot";

export const dynamic = "force-dynamic";

/** Título e página usam o mesmo evento: uma consulta por requisição. */
const loadEvent = cache((code: string) => getEventByCode(normalizeCode(code)));

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const event = await loadEvent(code);
  return { title: event ? `${event.name} · ao vivo` : "Evento", robots: { index: false } };
}

/** Telão público: /e/CODIGO */
export default async function TelaoPage({ params }: Props) {
  const { code } = await params;
  const event = await loadEvent(code);
  if (!event) notFound();
  // Mesmo snapshot memoizado do stream: 300 pessoas abrindo juntas = 1 montagem por instância.
  const snapshot = await getSnapshot(event.id, "public", event.revision);
  if (!snapshot) notFound();
  return <Telao initial={{ ...snapshot, serverNow: Date.now() }} />;
}
