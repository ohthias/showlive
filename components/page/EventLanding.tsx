"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BellRing, CalendarPlus, Megaphone, Share2 } from "lucide-react";
import { ConductText } from "@/components/conduct/ConductText";
import { EventWhen } from "@/components/hub/EventWhen";
import { LocalTime } from "@/components/judging/shared";
import { Logo } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";
import { readableOn } from "@/lib/live/themes";
import { VenueMap } from "@/components/venue/VenueMap";
import { useToast } from "@/components/ui/Toast";
import type { PageBlock } from "@/lib/page/page";
import type { PublicEvent } from "@/lib/page/store";
import { AgendaBlock } from "./AgendaBlock";
import { useLivePage } from "./useLivePage";

/** O mesmo endereço do convite ao resultado: só a chamada principal muda com a fase. */
export function EventLanding({ e, slug }: { e: PublicEvent; /** null na prévia do editor. */ slug: string | null }) {
  const [bg, accent, text] = e.colors;
  const ink = readableOn(bg, text);
  const { live, notices, now } = useLivePage(slug, e.live, e.notices);
  const [team, setTeam] = useState("");
  const { addToast } = useToast();
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: live.agenda?.timezone });
  const call = live.liveCode
    ? { href: `/e/${live.liveCode}`, label: "Acompanhar ao vivo" }
    : e.registration
      ? { href: `/inscricao/${e.registration.slug}`, label: "Inscrever equipe" }
      : e.scheduleSlug
        ? { href: `/programacao/${e.scheduleSlug}`, label: "Ver a programação" }
        : null;
  // Com o bloco de horários na página, o link para a programação já está nele.
  const sideSchedule = !live.agenda?.items.length && call?.href !== `/programacao/${e.scheduleSlug}` ? e.scheduleSlug : null;
  const facts = !!(e.organizer || e.contact || e.mapUrl || e.links.length || sideSchedule);
  // A programação identifica a equipe por "Nome #123"; a planta, pelo id.
  const teamId = team && e.map ? (Object.entries(e.map.teams).find(([, name]) => team === name || team.startsWith(`${name} #`))?.[0] ?? null) : null;
  const happening = (venueId: string) => {
    const place = e.map?.places[venueId];
    const list = place && live.agenda ? live.agenda.items.filter((i) => i.venues.includes(place) && i.status !== "cancelled" && i.status !== "done") : [];
    const say = (i: (typeof list)[number]) => [i.title, i.teams.slice(0, 4).join(", ")].filter(Boolean).join(": ");
    const cur = list.find((i) => i.from <= now && i.to > now);
    const next = list.find((i) => i.from > now);
    return cur || next ? { now: cur ? say(cur) : null, next: next ? `${time.format(next.from)}, ${say(next)}` : null } : null;
  };
  const share = async () => {
    const data = { title: e.name, url: window.location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(data.url);
        addToast("Endereço copiado.", "success");
      }
    } catch {
      // A pessoa fechou a janela de compartilhar.
    }
  };

  const blocks: Record<PageBlock, { title: ReactNode; nav: string; body: ReactNode } | null> = {
    agenda: live.agenda?.items.length
      ? { nav: "Horários", title: live.status === "live" ? "Agora e a seguir" : "Horários", body: <AgendaBlock agenda={live.agenda} now={now} scheduleSlug={e.scheduleSlug} storeKey={slug && `showlive:equipe:${slug}`} onTeam={setTeam} /> }
      : null,
    result:
      e.result.length || e.winners.length || e.prizes.length
        ? {
            nav: e.result.length || e.winners.length ? "Resultado" : "Prêmios",
            title: e.result.length || e.winners.length ? "Resultado" : "Prêmios em disputa",
            body: (
              <>
                {e.result.length > 0 && (
                  <ol className="mt-4 divide-y divide-base-300 border-y border-base-300">
                    {e.result.map((r, i) => (
                      <li key={r.name} className="flex items-baseline gap-4 py-3">
                        <span className="w-9 font-mono text-lg font-bold">{i + 1}º</span>
                        <span className={`min-w-0 flex-1 break-words font-bold ${i ? "text-lg" : "text-2xl"}`}>{r.name}</span>
                        <span className="font-mono tabular-nums">{r.value}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {e.winners.length > 0 && (
                  <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                    {e.winners.map((p) => (
                      <div key={p.title} className="min-w-0">
                        <dt className="break-words text-base-content/70">{p.title}</dt>
                        {p.winners.map((w) => (
                          <dd key={w.name} className="break-words text-lg font-bold leading-snug">
                            {p.winners.length > 1 && <span className="font-mono text-base">{w.place}º </span>}
                            {w.name}
                          </dd>
                        ))}
                      </div>
                    ))}
                  </dl>
                )}
                {!e.winners.length && e.prizes.length > 0 && (
                  <ul className={`divide-y divide-base-300 border-y border-base-300 ${e.result.length ? "mt-8" : "mt-4"}`}>
                    {e.prizes.map((p) => (
                      <li key={p.title} className="py-3">
                        <p className="break-words font-bold">{p.title}</p>
                        {p.description && <p className="max-w-prose break-words">{p.description}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ),
          }
        : null,
    about: e.about ? { nav: "Sobre", title: "Sobre", body: <p className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed">{e.about}</p> } : null,
    info: e.info.length
      ? {
          nav: "Bom saber",
          title: "Bom saber",
          body: (
            <dl className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2">
              {e.info.map((x) => (
                <div key={x.label} className="min-w-0 border-t border-base-300 pt-3">
                  <dt className="break-words font-bold">{x.label}</dt>
                  <dd className="mt-0.5 whitespace-pre-line break-words">{x.text}</dd>
                </div>
              ))}
            </dl>
          ),
        }
      : null,
    map: e.map ? { nav: "Planta", title: "Onde fica cada coisa", body: <div className="mt-4"><VenueMap map={e.map.config} teams={e.map.teams} happening={happening} highlight={teamId} /></div> } : null,
    gallery: e.gallery.length
      ? {
          nav: "Fotos",
          title: "Fotos",
          body: (
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-6 sm:gap-3">
              {e.gallery.map((g, i) => (
                // A primeira abre a galeria maior; as outras completam a grade.
                <li key={g.url} className={i === 0 ? "col-span-2 sm:col-span-4 sm:row-span-2" : "sm:col-span-2"}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- imagem externa escolhida pela organização */}
                  <img src={g.url} alt={g.alt} loading="lazy" className={`size-full rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md object-cover ${i === 0 ? "aspect-[3/2]" : "aspect-square sm:aspect-[4/3]"}`} />
                </li>
              ))}
            </ul>
          ),
        }
      : null,
    faq: e.faq.length
      ? {
          nav: "Dúvidas",
          title: "Dúvidas",
          body: (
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
          ),
        }
      : null,
    teams: e.teams.length
      ? {
          nav: "Equipes",
          title: (
            <>
              Equipes <span className="font-mono text-base font-medium text-base-content/70">{e.teams.length}</span>
            </>
          ),
          body: (
            <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {e.teams.map((t) => (
                <li key={t.id} className="flex min-w-0 items-baseline gap-3 border-b border-base-300 py-2.5">
                  {t.number && <span className="shrink-0 font-mono text-xs text-base-content/70">{t.number}</span>}
                  <span className="min-w-0">
                    <span className="block break-words font-semibold">{t.name}</span>
                    {t.organization && <span className="block break-words text-sm text-base-content/70">{t.organization}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ),
        }
      : null,
    conduct: e.conduct
      ? {
          nav: "Conduta",
          title: "Código de conduta",
          body: (
            <details className="mt-3 border-y border-base-300">
              <summary className="flex min-h-12 cursor-pointer items-center py-3 font-semibold hover:text-primary">Ler o que vale para todos no evento</summary>
              <div className="pb-5">
                <ConductText body={e.conduct.body} contact={e.conduct.contact} />
              </div>
            </details>
          ),
        }
      : null,
  };
  const shown = e.order.flatMap((id) => (blocks[id] ? [{ id, ...blocks[id] }] : []));

  return (
    <div data-texture="off" className="min-h-dvh bg-base-100">
      <header style={{ background: bg, color: ink }}>
        <div
          className={`mx-auto grid max-w-5xl gap-8 px-5 pb-10 pt-8 sm:pb-14 sm:pt-12 ${e.cover ? "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-center" : ""}`}
        >
          <div className="min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo em endereço externo, escolhido pela organização */}
            {e.logoUrl && <img src={e.logoUrl} alt="" className="mb-6 h-12 w-auto max-w-[60%] object-contain object-left" />}
            {live.status !== "draft" && <p className="mb-2 text-sm font-bold">{live.status === "live" ? "Acontecendo agora" : "Evento encerrado"}</p>}
            <h1 className="stage-display text-balance break-words text-4xl leading-[1.05] sm:text-6xl">{e.name}</h1>
            {e.tagline && <p className="mt-4 max-w-xl text-pretty text-lg leading-snug">{e.tagline}</p>}
            <EventWhen startsAt={e.startsAt} location={e.location} relative={live.status === "draft"} inherit className="mt-5 text-[15px] font-medium" />
            {call && (
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link
                  href={call.href}
                  className="inline-flex min-h-12 items-center gap-2 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm px-6 py-3 font-bold transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-current motion-reduce:transform-none"
                  style={{ background: accent, color: readableOn(accent, bg) }}
                >
                  {call.label} <ArrowRight size={18} aria-hidden />
                </Link>
                {e.registration?.closesAt && !live.liveCode && (
                  <p className="text-sm">
                    Até <LocalTime iso={e.registration.closesAt} withDay />
                  </p>
                )}
              </div>
            )}
            {slug && (
              <div className="mt-4 flex flex-wrap gap-x-5 text-[15px] font-semibold">
                {e.startsAt && live.status === "draft" && (
                  <a href={`/api/evento/${slug}/calendario`} className="inline-flex min-h-11 items-center gap-2 hover:underline">
                    <CalendarPlus size={17} aria-hidden /> Salvar na agenda
                  </a>
                )}
                <button type="button" onClick={share} className="inline-flex min-h-11 items-center gap-2 hover:underline">
                  <Share2 size={17} aria-hidden /> Compartilhar
                </button>
              </div>
            )}
          </div>
          {e.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- imagem externa: o next/image exigiria liberar qualquer domínio
            <img src={e.cover} alt={e.coverAlt} className="aspect-[4/3] w-full rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md object-cover" />
          )}
        </div>
      </header>

      {(notices.length > 0 || live.calls.length > 0) && (
        <div className="border-b border-base-300 bg-base-200/60">
          <div className="mx-auto max-w-5xl space-y-4 px-5 py-5" aria-live="polite">
            {live.calls.length > 0 && (
              <section aria-label="Equipes chamadas">
                <h2 className="flex items-center gap-2 font-bold">
                  <BellRing size={18} aria-hidden /> Chamadas agora
                </h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {live.calls.map((c) => (
                    <li key={`${c.teamId}${c.title}`} className={`rounded-tl-lg rounded-br-lg border bg-base-100 px-3 py-2 leading-snug ${team === c.team || team.startsWith(`${c.team} #`) ? "border-2 border-primary" : "border-base-300"}`}>
                      <b className="break-words">{c.team}</b>
                      <span className="block text-sm">
                        {c.place || c.title}, às {time.format(c.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {notices.map((n) => (
              <p key={n.id} className="flex items-start gap-3">
                <Megaphone size={18} aria-hidden className="mt-1 shrink-0" />
                <span className="min-w-0 break-words">
                  {n.text}{" "}
                  <span className="whitespace-nowrap text-sm text-base-content/70">
                    <LocalTime iso={new Date(n.at).toISOString()} withDay={now - n.at > 12 * 3_600_000} />
                  </span>
                </span>
              </p>
            ))}
          </div>
        </div>
      )}
      {shown.length > 3 && (
        <nav aria-label="Nesta página" className="sticky top-0 z-20 border-b border-base-300 bg-base-100">
          <ul className="no-scrollbar mx-auto flex max-w-5xl gap-6 overflow-x-auto px-5">
            {shown.map((x) => (
              <li key={x.id} className="shrink-0">
                <a href={`#${x.id}`} className="inline-flex min-h-12 items-center font-semibold hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                  {x.nav}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <main
        id="conteudo"
        tabIndex={-1}
        className={`mx-auto grid max-w-5xl gap-x-14 gap-y-10 px-5 py-10 sm:py-14 ${facts ? "md:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}
      >
        <div className="min-w-0 space-y-12">
          {shown.map((x) => (
            <section key={x.id} id={x.id} aria-labelledby={`${x.id}-t`} className="scroll-mt-16">
              <h2 id={`${x.id}-t`} className="text-2xl font-black tracking-tight">
                {x.title}
              </h2>
              {x.body}
            </section>
          ))}
        </div>

        {facts && (
          <aside className="min-w-0 space-y-5 text-[15px] max-md:order-first md:pt-2">
            {(e.mapUrl || sideSchedule || e.links.length > 0) && (
              <ul className="divide-y divide-base-300 border-y border-base-300">
                {e.mapUrl && <Side href={e.mapUrl} label="Como chegar" external />}
                {sideSchedule && <Side href={`/programacao/${sideSchedule}`} label="Programação" />}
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
