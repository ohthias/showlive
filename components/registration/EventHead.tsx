import Link from "next/link";
import { EventWhen } from "@/components/hub/EventWhen";
import type { PublicRegistration } from "@/lib/registration/store";

export function EventHead({ page }: { page: PublicRegistration }) {
  return (
    <div>
      <h1 className="stage-display break-words text-3xl sm:text-4xl">{page.name}</h1>
      <EventWhen startsAt={page.startsAt} location={page.location} className="mt-2 text-sm" />
      {page.pageSlug && (
        <Link href={`/evento/${page.pageSlug}`} className="link mt-2 inline-block text-sm font-semibold">
          Conhecer o evento
        </Link>
      )}
    </div>
  );
}

export function EventInfo({ page }: { page: PublicRegistration }) {
  if (!page.info && !page.rulesUrl && !page.contact) return null;
  return (
    <div className="mt-5 max-w-prose space-y-2 text-[15px] leading-relaxed">
      {page.info && <p className="whitespace-pre-line break-words">{page.info}</p>}
      {page.rulesUrl && (
        <p>
          <a href={page.rulesUrl} target="_blank" rel="noreferrer nofollow" className="link font-semibold">
            Ler o regulamento
          </a>
        </p>
      )}
      {page.contact && <p className="text-base-content/70">Dúvidas: {page.contact}</p>}
    </div>
  );
}
