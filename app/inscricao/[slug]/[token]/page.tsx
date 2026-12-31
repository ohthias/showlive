import { notFound } from "next/navigation";
import { EventHead, EventInfo } from "@/components/registration/EventHead";
import { RegistrationReceipt } from "@/components/registration/RegistrationReceipt";
import { getDb } from "@/db/client";
import { publicRegistration, registrationByToken } from "@/lib/registration/store";

export const dynamic = "force-dynamic";

/** Acompanhamento da equipe: só quem se inscreveu tem este endereço. */
export default async function ReceiptPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  const db = await getDb();
  const [page, reg] = await Promise.all([publicRegistration(db, slug), registrationByToken(db, slug, token)]);
  if (!page || !reg) notFound();
  return (
    <>
      <EventHead page={page} />
      <RegistrationReceipt slug={slug} token={token} name={reg.name} status={reg.status} removed={reg.status === "approved" && !reg.teamId} />
      <EventInfo page={page} />
    </>
  );
}
