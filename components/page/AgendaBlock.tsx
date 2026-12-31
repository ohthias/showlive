"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { LivePart } from "@/lib/page/store";
import { shownStatuses } from "@/lib/schedule/schedule";
import type { ShownStatus } from "@/lib/schedule/types";

type Agenda = NonNullable<LivePart["agenda"]>;
type Item = Agenda["items"][number];

const label: Partial<Record<ShownStatus, string>> = { running: "Agora", late: "Atrasada", cancelled: "Cancelada", suspended: "Suspensa" };

/** O dia pela equipe de quem abriu a página. A escolha fica no aparelho. */
export function AgendaBlock({ agenda, now, scheduleSlug, storeKey, onTeam }: { agenda: Agenda; now: number; scheduleSlug: string | null; storeKey: string | null; onTeam?: (label: string) => void }) {
  const [team, setTeam] = useState("");
  const teams = useMemo(() => [...new Set(agenda.items.flatMap((i) => i.teams))].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })), [agenda]);
  useEffect(() => {
    if (!storeKey) return;
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) {
        setTeam(saved);
        onTeam?.(saved);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [storeKey]);
  const chosen = teams.includes(team) ? team : "";
  const status = useMemo(() => shownStatuses(agenda.items, now, agenda.flow), [agenda, now]);
  const day = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: agenda.timezone });
  const hour = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: agenda.timezone });
  // Atividade sem equipe marcada é de todos.
  const mine = agenda.items.filter((i) => status.get(i.id) !== "done" && (!chosen || !i.teams.length || i.teams.includes(chosen)));
  const running = mine.filter((i) => status.get(i.id) === "running");
  const next = mine.filter((i) => status.get(i.id) !== "running").slice(0, chosen ? 6 : 5);
  const today = day.format(now);

  const row = (i: Item) => {
    const st = status.get(i.id)!;
    const own = !!chosen && i.teams.includes(chosen);
    return (
      <li key={i.id} className="flex items-baseline gap-4 py-3">
        <span className="w-14 shrink-0 font-mono font-semibold tabular-nums">{hour.format(i.from)}</span>
        <span className="min-w-0 flex-1">
          <span className={`block break-words leading-snug ${own ? "text-lg font-bold" : "font-semibold"}`}>{i.title}</span>
          <span className="block break-words text-sm text-base-content/70">
            {[day.format(i.from) !== today && day.format(i.from), i.venues.join(", "), !chosen && i.teams.length > 0 && i.teams.length <= 4 && i.teams.join(", ")].filter(Boolean).join(". ")}
          </span>
          {i.statusNote && <span className="block break-words text-sm">{i.statusNote}</span>}
        </span>
        {label[st] && <span className={`shrink-0 text-sm font-bold ${st === "running" ? "text-success" : "text-error"}`}>{label[st]}</span>}
      </li>
    );
  };

  return (
    <div className="mt-4">
      {teams.length > 0 && (
        <label className="block max-w-sm">
          <span className="text-sm font-medium">Sua equipe</span>
          <select
            className="select select-bordered mt-1 w-full"
            value={chosen}
            onChange={(e) => {
              setTeam(e.target.value);
              onTeam?.(e.target.value);
              try {
                if (storeKey) localStorage.setItem(storeKey, e.target.value);
              } catch {}
            }}
          >
            <option value="">Todas</option>
            {teams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      {running.length > 0 && (
        <>
          <h3 className="mt-5 font-bold">Acontecendo</h3>
          <ul className="mt-1 divide-y divide-base-300 border-y border-base-300">{running.slice(0, 6).map(row)}</ul>
        </>
      )}
      {next.length > 0 && (
        <>
          <h3 className="mt-5 font-bold">A seguir</h3>
          <ul className="mt-1 divide-y divide-base-300 border-y border-base-300">{next.map(row)}</ul>
        </>
      )}
      {!mine.length && <p className="mt-4">{chosen ? "Não há mais horários marcados para esta equipe." : "Não há mais nada marcado."}</p>}
      {scheduleSlug && (
        <Link href={`/programacao/${scheduleSlug}`} className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold hover:text-primary">
          Programação completa <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </div>
  );
}
