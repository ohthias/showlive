"use client";

import Link from "next/link";
import { useServerClock } from "@/hooks/useLiveEvent";
import type { ScreenSchedule } from "@/lib/schedule/public";
import { shownStatuses, upNext } from "@/lib/schedule/schedule";
import { hhmm } from "@/lib/schedule/time";

/**
 * Faixa "agora / a seguir" do telão. Só recebe o que já é público
 * (lib/schedule/data.ts → loadScreenSchedule) e some quando não há nada.
 */
export function ScheduleStrip({ schedule, clockOffset, colors, phone = false }: { schedule: ScreenSchedule | null | undefined; clockOffset: number; colors: [string, string, string]; phone?: boolean }) {
  const now = useServerClock(clockOffset, 5000);
  if (!schedule) return null;
  const status = shownStatuses(schedule.items, now, schedule.flow);
  const running = schedule.items.filter((i) => status.get(i.id) === "running");
  const next = upNext(schedule.items, now);
  if (!running.length && !next.length) return null;
  const [bg, accent, text] = colors;

  const cell = (label: string, list: typeof running, when: (i: (typeof running)[number]) => string) =>
    list.length > 0 && (
      <div className="flex min-w-0 flex-1 basis-64 items-baseline gap-3 px-4 py-2.5 md:px-6 md:py-3">
        <span className="shrink-0 font-mono text-[11px] font-bold tracking-[0.14em] md:text-sm" style={{ color: `color-mix(in oklab, ${accent} 55%, ${text})` }}>
          {label}
        </span>
        <p className={`min-w-0 font-bold leading-snug ${phone ? "text-sm" : "text-base md:text-2xl"}`}>
          {list[0].title}
          <span className="ml-2 font-mono text-[0.8em] font-normal opacity-75">
            {when(list[0])}
            {list[0].venues.length > 0 && ` · ${list[0].venues.slice(0, 2).join(", ")}`}
            {list.length > 1 && ` · +${list.length - 1}`}
          </span>
        </p>
      </div>
    );

  return (
    <section
      aria-label="Programação"
      className={`tv-r-lg flex flex-wrap divide-x divide-current/15 border border-current/15 ${phone ? "" : "mt-5"}`}
      style={{ background: `color-mix(in oklab, ${text} 7%, ${bg})`, color: text }}
    >
      {cell("AGORA", running, (i) => `até ${hhmm(i.start + Math.round((i.to - i.from) / 60_000))}`)}
      {cell("A SEGUIR", next, (i) => (i.delay > 0 ? `${hhmm(i.start)} (era ${hhmm(i.start - i.delay)})` : hhmm(i.start)))}
      {phone && (
        <Link href={`/programacao/${schedule.slug}`} className="px-4 py-2.5 text-sm font-semibold underline">
          Ver programação
        </Link>
      )}
    </section>
  );
}
