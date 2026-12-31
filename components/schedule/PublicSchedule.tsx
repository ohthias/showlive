"use client";

import "@/app/schedule.css";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Megaphone, Printer, Search, Tv, WifiOff } from "lucide-react";
import { cn, Segmented, ToolButton, ToolEmpty, ToolInput, ToolSelect } from "@/components/stage";
import { Logo } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";
import { toolLinkClass } from "@/components/ui/tool";
import { useServerClock } from "@/hooks/useLiveEvent";
import { arrowNav } from "@/lib/a11y/keyboard";
import type { PublicPage } from "@/lib/schedule/data";
import type { PublicItem } from "@/lib/schedule/public";
import { shownStatuses, upNext } from "@/lib/schedule/schedule";
import { hhmm, longDate, PERIODS, shortDate, toWall } from "@/lib/schedule/time";
import type { ShownStatus } from "@/lib/schedule/types";
import { KindIcon, StatusBadge, VenueText } from "./parts";
import { ofTeam, ScheduleSheet } from "./ScheduleSheet";

const POLL_MS = 20_000;

/** Programação pública: /programacao/SLUG. Feita primeiro para o celular. */
export function PublicSchedule({ slug, initial, initialTrack, serverNow }: { slug: string; initial: PublicPage; initialTrack: string; serverNow: number }) {
  const [page, setPage] = useState(initial);
  const [state, setState] = useState<"ok" | "offline" | "gone">("ok");
  // O relógio do aparelho pode estar errado: vale o do servidor.
  const [offset] = useState(() => serverNow - Date.now());
  const now = useServerClock(offset, 15_000);
  const { event, schedule: s } = page;
  const today = toWall(now, s.timezone).date;
  const [dayId, setDayId] = useState(() => (s.days.find((d) => d.date === today) ?? s.days.find((d) => d.date > today) ?? s.days[0])?.id ?? "");
  const [f, setF] = useState({ q: "", track: s.tracks.some((t) => t.id === initialTrack) ? initialTrack : "", team: "", venue: "" });
  const [by, setBy] = useState<"time" | "team">("time");
  const [showPast, setShowPast] = useState(false);
  const latest = useRef(initial.schedule.updatedAt);

  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/programacao/${slug}`);
        if (r.status === 404) return setState("gone");
        if (!r.ok) throw new Error();
        const next: PublicPage = await r.json();
        setState("ok");
        // A CDN pode devolver uma cópia anterior à que veio com a página.
        if (next.schedule.updatedAt < latest.current) return;
        latest.current = next.schedule.updatedAt;
        setPage(next);
      } catch {
        setState("offline");
      }
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [slug]);

  const status = useMemo(() => shownStatuses(s.items, now, s.flow), [s, now]);
  const uniq = (l: string[]) => [...new Set(l)].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  const teams = useMemo(() => uniq(s.items.flatMap((i) => i.teams)), [s.items]);
  const venues = useMemo(() => uniq(s.items.flatMap((i) => i.venues)), [s.items]);
  const q = f.q.trim().toLowerCase();
  const items = s.items.filter(
    (i) =>
      (!f.track || i.trackId === f.track) &&
      // Sem equipe marcada, a atividade é de todos.
      (!f.team || !i.teams.length || i.teams.includes(f.team)) &&
      (!f.venue || i.venues.includes(f.venue)) &&
      (!q || [i.title, i.description, i.category, ...i.venues, ...i.teams].some((t) => t?.toLowerCase().includes(q))),
  );
  const day = s.days.find((d) => d.id === dayId) ?? s.days[0];
  const list = items.filter((i) => i.dayId === day?.id);
  const running = items.filter((i) => i.type !== "block" && status.get(i.id) === "running");
  const next = upNext(items, now);
  // No dia de hoje, o que já passou fica recolhido: quem abre quer saber o que falta.
  const past = day?.date === today ? list.filter((i) => status.get(i.id) === "done") : [];
  const byTeam = by === "team" && teams.length > 0;
  const teamRows = byTeam ? teams.filter((t) => (!f.team || t === f.team) && list.some((i) => i.teams.includes(t))) : [];
  const fold = !byTeam && past.length > 3 && past.length < list.length && !showPast;
  const shown = fold ? list.filter((i) => !past.includes(i)) : list;
  const stamp = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: s.timezone }).format(s.updatedAt);
  const ics = new URLSearchParams(Object.entries({ equipe: f.team, local: f.venue, cronograma: f.track }).filter(([, v]) => v)).toString();

  if (state === "gone")
    return (
      <main id="conteudo" className="mx-auto max-w-xl px-4 py-20">
        <ToolEmpty title="Esta programação saiu do ar" description="A organização retirou a página ou trocou o link. Peça o endereço atual." />
      </main>
    );

  return (
    <div data-texture="off" className="stage-tool min-h-dvh bg-base-200/40 text-sm">
      <header className="border-b border-base-300 bg-base-100 print:hidden">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
          <Logo size="text-base" />
          <span className="flex-1" />
          {event.code && (
            <Link href={`/e/${event.code}`} className={toolLinkClass("outline")}>
              <Tv size={15} /> Ao vivo
            </Link>
          )}
          <ThemeController />
        </div>
      </header>

      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-4xl space-y-5 px-4 py-6 print:hidden">
        <div>
          <div className="flex items-center gap-3">
            {event.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={event.logoUrl} alt="" className="h-12 w-auto" />
            )}
            <h1 className="stage-display text-2xl leading-tight sm:text-3xl">{event.name}</h1>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-base-content/70">
            <span>Programação atualizada em {stamp}</span>
            {state === "offline" && (
              <span className="inline-flex items-center gap-1" role="status">
                <WifiOff size={12} aria-hidden /> Sem conexão, mostrando a última versão
              </span>
            )}
          </p>
        </div>

        {s.changes.length > 0 && (
          <section aria-label="Mudanças recentes" aria-live="polite" className="rounded-lg border border-warning/50 bg-warning/10 px-3 py-2.5">
            <h2 className="flex items-center gap-1.5 font-bold">
              <Megaphone size={15} aria-hidden /> Mudou na programação
            </h2>
            <ul className="mt-1 space-y-0.5 text-[13px]">
              {s.changes.slice(0, 5).map((c) => (
                <li key={`${c.at}${c.title}`}>
                  <b>{c.title}</b> {c.text}
                </li>
              ))}
            </ul>
          </section>
        )}

        {(running.length > 0 || next.length > 0) && (
          <section aria-label="Agora e a seguir" className="grid gap-px overflow-hidden rounded-lg border border-base-300 bg-base-300 sm:grid-cols-2">
            <NowList title="Agora" items={running} empty="Nada em andamento" showEnd />
            <NowList title="A seguir" items={next} empty="Nada marcado" today={today} days={s.days} />
          </section>
        )}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ToolInput className="col-span-2 sm:col-span-1" icon={<Search />} aria-label="Buscar na programação" placeholder="Buscar" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          {teams.length > 0 && <Pick label="Todas as equipes" value={f.team} options={teams.map((t) => [t, t])} onChange={(team) => setF({ ...f, team })} />}
          {venues.length > 0 && <Pick label="Todos os locais" value={f.venue} options={venues.map((t) => [t, t])} onChange={(venue) => setF({ ...f, venue })} />}
          {s.tracks.length > 1 && <Pick label="Tudo" value={f.track} options={s.tracks.map((t) => [t.id, t.name])} onChange={(track) => setF({ ...f, track })} />}
        </div>

        {s.days.length > 1 && (
          <div role="tablist" aria-label="Dias" onKeyDown={arrowNav} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
            {s.days.map((d) => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === day?.id}
                onClick={() => setDayId(d.id)}
                className={cn("min-h-11 shrink-0 rounded-lg border px-3 py-1.5 text-left", d.id === day?.id ? "border-primary bg-primary/10" : "border-base-300 bg-base-100")}
              >
                <b className="block first-letter:uppercase">{shortDate(d.date)}</b>
                {d.label && <span className="block text-xs text-base-content/70">{d.label}</span>}
              </button>
            ))}
          </div>
        )}

        {day && (
          <section aria-label={longDate(day.date)}>
            <h2 className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-lg font-bold first-letter:uppercase">
                {longDate(day.date)}
                {day.label && <span className="font-normal text-base-content/70"> · {day.label}</span>}
              </span>
              <span className="font-mono text-xs text-base-content/70">
                aberto das {hhmm(day.open)} às {hhmm(day.close)}
              </span>
            </h2>
            {teams.length > 0 && (
              <Segmented
                className="mb-3"
                label="Organizar por"
                value={by}
                onChange={setBy}
                options={[
                  { value: "time", label: "Por horário" },
                  { value: "team", label: "Por equipe" },
                ]}
              />
            )}
            {!byTeam && past.length > 3 && past.length < list.length && (
              <ToolButton size="md" className="mb-3 w-full" aria-expanded={!fold} onClick={() => setShowPast(!showPast)}>
                {fold ? `Mostrar as ${past.length} já concluídas` : "Recolher as já concluídas"}
              </ToolButton>
            )}
            {list.length === 0 ? (
              <ToolEmpty title={q || f.team || f.venue || f.track ? "Nada com esses filtros neste dia" : "Nada publicado para este dia"} />
            ) : byTeam ? (
              <TeamList key={day.id} teams={teamRows} items={list} status={status} open={teamRows.length === 1} />
            ) : (
              PERIODS.map((p) => {
                const rows = shown.filter((i) => i.start >= p.from && i.start < p.to);
                if (!rows.length) return null;
                return (
                  <div key={p.id} className="mb-4">
                    <h3 className="mb-1 text-xs font-semibold text-base-content/60">{p.label}</h3>
                    <ol className="divide-y divide-base-300 overflow-hidden rounded-lg border border-base-300 bg-base-100">
                      {rows.map((i) => (
                        <Row key={i.id} item={i} status={status.get(i.id) ?? "scheduled"} />
                      ))}
                    </ol>
                  </div>
                );
              })
            )}
          </section>
        )}

        <div className="flex flex-wrap gap-2 border-t border-base-300 pt-4">
          <a href={`/api/programacao/${slug}/calendario${ics ? `?${ics}` : ""}`} className={toolLinkClass("outline")}>
            <CalendarPlus size={15} /> Baixar para a agenda
          </a>
          <ToolButton icon={<Printer />} onClick={() => window.print()}>
            Imprimir ou salvar PDF
          </ToolButton>
        </div>
      </main>

      <div className="hidden print:block">
        <ScheduleSheet eventName={event.name} schedule={s} items={items} subtitle={[f.team, f.venue].filter(Boolean).join(" · ")} />
      </div>
    </div>
  );
}

/** Uma linha por equipe; abrir mostra o dia dela, com o que é de todos. */
function TeamList({ teams, items, status, open }: { teams: string[]; items: PublicItem[]; status: Map<string, ShownStatus>; open: boolean }) {
  if (!teams.length) return <ToolEmpty title="Nenhuma equipe com atividade própria neste dia" description="Em “Por horário” aparece o que é de todas." />;
  return (
    <div className="divide-y divide-base-300 overflow-hidden rounded-lg border border-base-300 bg-base-100">
      {teams.map((t) => {
        const own = items.filter((i) => i.teams.includes(t) && i.status !== "cancelled");
        const next = own.find((i) => !["done", "running"].includes(status.get(i.id) ?? ""));
        return (
          <details key={t} open={open}>
            <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 px-3 py-2 hover:bg-base-200/60">
              <b>{t}</b>
              <span className="text-xs text-base-content/70">
                {own.length} atividade{own.length === 1 ? "" : "s"}
                {next && ` · próxima às ${hhmm(next.start)}`}
              </span>
            </summary>
            <ol className="divide-y divide-base-300 border-t border-base-300">
              {ofTeam(items, t).map((i) => (
                <Row key={i.id} item={i} status={status.get(i.id) ?? "scheduled"} />
              ))}
            </ol>
          </details>
        );
      })}
    </div>
  );
}

function Pick({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <ToolSelect aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </ToolSelect>
  );
}

function NowList({ title, items, empty, showEnd, today, days }: { title: string; items: PublicItem[]; empty: string; showEnd?: boolean; today?: string; days?: { id: string; date: string }[] }) {
  return (
    <div className="bg-base-100 px-4 py-3">
      <h2 className="text-xs font-semibold text-base-content/60">{title}</h2>
      {!items.length && <p className="mt-1">{empty}</p>}
      <ul className="mt-1 space-y-1.5">
        {items.slice(0, 4).map((i) => {
          const date = days?.find((d) => d.id === i.dayId)?.date;
          return (
            <li key={i.id}>
              <p className="text-base font-bold leading-snug">{i.title}</p>
              <p className="flex flex-wrap gap-x-3 text-xs text-base-content/70">
                <span className="font-mono">{showEnd ? `até ${hhmm(i.end)}` : `${date && date !== today ? `${shortDate(date)} ` : ""}${hhmm(i.start)}`}</span>
                <VenueText names={i.venues} />
              </p>
            </li>
          );
        })}
        {items.length > 4 && <li className="text-xs text-base-content/60">e mais {items.length - 4}</li>}
      </ul>
    </div>
  );
}

function Row({ item: i, status }: { item: PublicItem; status: ShownStatus }) {
  return (
    <li className={cn("flex gap-3 px-3 py-2.5", i.type === "break" && "sched-pause", i.type === "block" && "bg-base-200/70", status === "running" && "shadow-[inset_4px_0_0_var(--color-success)]", status === "done" && "opacity-65")}>
      <div className="w-12 shrink-0 font-mono text-[13px] leading-tight tabular-nums">
        <b>{hhmm(i.start)}</b>
        <span className="block text-xs text-base-content/70">{hhmm(i.end)}</span>
      </div>
      <KindIcon kind={i.kind} type={i.type} className="hidden sm:grid" />
      <div className="min-w-0 flex-1">
        <p className={cn("font-semibold leading-snug", i.status === "cancelled" && "line-through")}>{i.title}</p>
        <div className="flex flex-wrap gap-x-3 text-xs text-base-content/70">
          <VenueText names={i.venues} />
          {i.category && <span>{i.category}</span>}
          {i.delay > 0 && <span>era às {hhmm(i.start - i.delay)}</span>}
        </div>
        {i.teams.length > 0 && <p className="mt-0.5 text-xs">{i.teams.join(", ")}</p>}
        {i.description && <p className="mt-0.5 whitespace-pre-line text-xs text-base-content/70">{i.description}</p>}
        {i.statusNote && <p className="mt-0.5 text-xs font-medium">{i.statusNote}</p>}
      </div>
      {status !== "scheduled" && !(i.type === "block" && status === "done") && <StatusBadge status={status} className="mt-0.5" />}
    </li>
  );
}
