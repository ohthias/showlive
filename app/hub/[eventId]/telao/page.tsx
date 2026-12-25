import { redirect } from "next/navigation";

/** Endereço antigo: o estilo do telão agora fica no Creator. */
export default async function TelaoSettingsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/hub/${eventId}/creator`);
}
