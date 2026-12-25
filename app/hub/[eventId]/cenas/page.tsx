import { redirect } from "next/navigation";

/** Endereço antigo: as cenas agora ficam no Creator. */
export default async function ScenesPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/hub/${eventId}/creator?aba=cenas`);
}
