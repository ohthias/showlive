import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ConductText } from "@/components/conduct/ConductText";
import { EventWhen } from "@/components/hub/EventWhen";
import { LocalTime } from "@/components/judging/shared";
import { Logo } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";
import { readableOn } from "@/lib/live/themes";
import type { PublicEvent } from "@/lib/page/store";

/** O mesmo endereço do convite ao resultado: só a chamada principal muda com a fase. */
export function EventLanding({ e }: { e: PublicEvent }) {
  const [bg, accent, text] = e.colors;
  const ink = readableOn(bg, text);
  const call = e.liveCode
    ? { href: `/e/${e.liveCode}`, label: "Acompanhar ao vivo" }
    : e.registration
      ? { href: `/inscricao/${e.registration.slug}`, label: "Inscrever equipe" }
      : e.scheduleSlug
        ? { href: `/programacao/${e.scheduleSlug}`, label: "Ver a programação" }
        : null;
  const facts = !!(e.organizer || e.contact || e.mapUrl || e.links.length || (e.scheduleSlug && call?.href !== `/programacao/${e.scheduleSlug}`));

  return (
    <div data-texture="off" className="min-h-dvh bg-base-100">
      <header style={{ background: bg, color: ink }}>
        <div
          className={`mx-auto grid max-w-5xl gap-8 px-5 pb-10 pt-8 sm:pb-14 sm:pt-12 ${e.cover ? "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-center" : ""}`}
        >
          <div className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo em endereço externo, escolhido pela organização */}
            {e.logoUrl && <img src={e.logoUrl} alt="" className="mb-6 h-12 w-auto max-w-[60%] object-contain object-left" />}
            {e.status !== "draft" && <p className="mb-2 text-sm font-bold">{e.status === "live" ? "Acontecendo agora" : "Evento encerrado"}</p>}
            <h1 className="stage-display text-balance break-words text-4xl leading-[1.05] sm:text-6xl">{e.name}</h1>
            {e.tagline && <p className="mt-4 max-w-xl text-pretty text-lg leading-snug">{e.tagline}</p>}
            <EventWhen startsAt={e.startsAt} location={e.location} relative={e.status === "draft"} inherit className="mt-5 text-[15px] font-medium" />
            {call && (
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link
                  href={call.href}
                  className="inline-flex min-h-12 items-center gap-2 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm px-6 py-3 font-bold transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-current motion-reduce:transform-none"
                  style={{ background: accent, color: readableOn(accent, bg) }}
                >
                  {call.label} <ArrowRight size={18} aria-hidden />
                </Link>
                {e.registration?.closesAt && !e.liveCode && (
                  <p className="text-sm">
                    Até <LocalTime iso={e.registration.closesAt} withDay />
                  </p>
                )}
              </div>
            )}
          </div>
          {e.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- imagem externa: o next/image exigiria liberar qualquer domínio
            <img src={e.cover} alt={e.coverAlt} className="aspect-[4/3] w-full rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md object-cover" />
          )}
        </div>
      </header>

      <main
        id="conteudo"
        tabIndex={-1}
        className={`mx-auto grid max-w-5xl gap-x-14 gap-y-10 px-5 py-10 sm:py-14 ${facts ? "md:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}
      >
        <div className="min-w-0 space-y-12">
          {e.result.length > 0 && (
            <section aria-labelledby="resultado">
              <h2 id="resultado" className="text-2xl font-black tracking-tight">
                Resultado
              </h2>
              <ol className="mt-4 divide-y divide-base-300 border-y border-base-300">
                {e.result.map((r, i) => (
                  <li key={r.name} className="flex items-baseline gap-4 py-3">
                    <span className="w-9 font-mono text-lg font-bold">{i + 1}º</span>
                    <span className={`min-w-0 flex-1 break-words font-bold ${i ? "text-lg" : "text-2xl"}`}>{r.name}</span>
                    <span className="font-mono tabular-nums">{r.value}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {e.about && (
            <section aria-labelledby="sobre">
              <h2 id="sobre" className="text-2xl font-black tracking-tight">
                Sobre
              </h2>
              <p className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed">{e.about}</p>
            </section>
          )}
          {e.faq.length > 0 && (
            <section aria-labelledby="duvidas">
              <h2 id="duvidas" className="text-2xl font-black tracking-tight">
                Dúvidas
              </h2>
              <div className="mt-3 divide-y divide-base-300 border-y border-base-300">
                {e.faq.map((x) => (
                  <details key={x.q} className="group">
                    <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-3 font-semibold hover:text-primary">
                      {x.q}
                      <span aria-hidden className="font-mono text-lg transition-transform group-open:rotate-45 motion-reduce:transition-none">
                        +
                      </span>
                    </summary>
                    <p className="max-w-prose whitespace-pre-line pb-4 leading-relaxed text-base-content/80">{x.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
          {e.teams.length > 0 && (
            <section aria-labelledby="equipes">
              <h2 id="equipes" className="text-2xl font-black tracking-tight">
                Equipes <span className="font-mono text-base font-medium text-base-content/60">{e.teams.length}</span>
              </h2>
              <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
                {e.teams.map((t) => (
                  <li key={t.id} className="flex min-w-0 items-baseline gap-3 border-b border-base-300 py-2.5">
                    {t.number && <span className="shrink-0 font-mono text-xs text-base-content/60">{t.number}</span>}
                    <span className="min-w-0">
                      <span className="block break-words font-semibold">{t.name}</span>
                      {t.organization && <span className="block break-words text-sm text-base-content/65">{t.organization}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {e.conduct && (
            <section aria-labelledby="conduta">
              <h2 id="conduta" className="text-2xl font-black tracking-tight">
                Código de conduta
              </h2>
              <details className="mt-3 border-y border-base-300">
                <summary className="flex min-h-12 cursor-pointer items-center py-3 font-semibold hover:text-primary">
                  Ler o que vale para todos no evento
                </summary>
                <div className="pb-5">
                  <ConductText body={e.conduct.body} contact={e.conduct.contact} />
                </div>
              </details>
            </section>
          )}
        </div>

        {facts && (
          <aside className="min-w-0 space-y-5 text-[15px] max-md:order-first md:pt-2">
            {(e.mapUrl || e.scheduleSlug || e.links.length > 0) && (
              <ul className="divide-y divide-base-300 border-y border-base-300">
                {e.mapUrl && <Side href={e.mapUrl} label="Como chegar" external />}
                {e.scheduleSlug && <Side href={`/programacao/${e.scheduleSlug}`} label="Programação" />}
                {e.links.map((l) => (
                  <Side key={l.url + l.label} href={l.url} label={l.label} external />
                ))}
              </ul>
            )}
            {(e.organizer || e.contact) && (
              <dl className="space-y-3">
                {e.organizer && (
                  <div>
                    <dt className="text-sm text-base-content/65">Organização</dt>
                    <dd className="break-words font-semibold">{e.organizer}</dd>
                  </div>
                )}
                {e.contact && (
                  <div>
                    <dt className="text-sm text-base-content/65">Contato</dt>
                    <dd className="break-words font-semibold">{e.contact}</dd>
                  </div>
                )}
              </dl>
            )}
          </aside>
        )}
      </main>

      {e.sponsors.length > 0 && (
        <section aria-label="Patrocinadores" className="border-t border-base-300">
          <ul className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-10 gap-y-5 px-5 py-8">
            {e.sponsors.map((s, i) => {
              // eslint-disable-next-line @next/next/no-img-element -- logo externo
              const mark = s.image ? (
                <img src={s.image} alt={s.name} className="h-10 w-auto max-w-40 object-contain" />
              ) : (
                <span className="font-bold">{s.name}</span>
              );
              return (
                <li key={i}>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer sponsored">
                      {mark}
                    </a>
                  ) : (
                    mark
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <footer className="border-t border-base-300">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
          <Logo size="text-base" />
          <ThemeController />
        </div>
      </footer>
    </div>
  );
}

function Side({ href, label, external = false }: { href: string; label: string; external?: boolean }) {
  return (
    <li>
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer nofollow" } : {})}
        className="flex min-h-12 items-center justify-between gap-3 py-2 font-semibold hover:text-primary"
      >
        <span className="min-w-0 break-words">{label}</span>
        <ArrowRight size={16} aria-hidden className="shrink-0" />
      </a>
    </li>
  );
}
