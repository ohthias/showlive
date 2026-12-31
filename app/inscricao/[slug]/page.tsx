import { notFound } from "next/navigation";
import { EventHead, EventInfo } from "@/components/registration/EventHead";
import { RegistrationForm } from "@/components/registration/RegistrationForm";
import { getDb } from "@/db/client";
import { publicRegistration } from "@/lib/registration/store";

export const dynamic = "force-dynamic";

const CLOSED = {
  off: "As inscrições não estão abertas agora.",
  deadline: "O prazo de inscrição terminou.",
  event: "As inscrições terminaram: o evento já começou ou foi encerrado.",
} as const;

/** Inscrição de equipe, sem conta: /inscricao/SLUG */
export default async function RegistrationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await publicRegistration(await getDb(), slug);
  if (!page) notFound();
  return (
    <>
      <EventHead page={page} />
      <EventInfo page={page} />
      {page.closed ? (
        <p role="status" className="mt-6 rounded-md border border-base-300 bg-base-100 px-4 py-3 font-medium">
          {CLOSED[page.closed]}
        </p>
      ) : (
        <RegistrationForm slug={slug} eventName={page.name} config={page.form} conduct={page.conduct} vacancies={page.vacancies} closesAt={page.closesAt} />
      )}
    </>
  );
}
