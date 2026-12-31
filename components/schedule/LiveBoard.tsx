"use client";

import { Check, ClockAlert, Pause, Play, RotateCcw } from "lucide-react";
import { Panel, ToolButton, ToolEmpty } from "@/components/stage";
import { byTime, range } from "@/lib/schedule/schedule";
import { shortDate } from "@/lib/schedule/time";
import type { Entry, ShownStatus, StoredStatus } from "@/lib/schedule/types";
import { KindIcon, StatusBadge, VenueText } from "./parts";
import type { ScheduleStore } from "./useSchedule";

const minutes = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m} min`;
};

/** Acompanhamento: o que está acontecendo, o que vem e o que atrasou. */
export function LiveBoard({ store, entries, canProgress, canEdit, onOpen, onDelay }: { store: ScheduleStore; entries: Entry[]; canProgress: boolean; canEdit: boolean; onOpen: (e: Entry) => void; onDelay: (e: Entry) => void }) {
  const clock = new Map(store.clocks.map((c) => [c.id, c]));
  const dayDate = new Map(store.data.state.config.days.map((d) => [d.id, d.date]));
  const today = entries.filter((e) => e.type !== "block" && clock.get(e.id)?.from !== null);
  const of = (s: ShownStatus) => today.filter((e) => store.status.get(e.id) === s).sort((a, b) => clock.get(a.id)!.from! - clock.get(b.id)!.from! || byTime(a, b));
  const running = of("running");
  const late = of("late");
  const next = of("next");
  const suspended = of("suspended");
  const after = of("scheduled")
    .filter((e) => clock.get(e.id)!.from! - store.now < 3 * 3_600_000 && clock.get(e.id)!.from! > store.now)
    .slice(0, 12);

  const set = (e: Entry, status: StoredStatus, msg: string) => void store.edit({ op: "status", id: e.id, status }, msg);

  const row = (e: Entry) => {
    const c = clock.get(e.id)!;
    const status = store.status.get(e.id) ?? "scheduled";
    const pct = status === "running" ? Math.round(Math.min(100, Math.max(0, ((store.now - c.from!) / (c.to! - c.from!)) * 100))) : null;
    const over = status === "running" && store.now > c.to!;
    const when = over ? `passou ${minutes(store.now - c.to!)} do previsto` : status === "running" ? `termina em ${minutes(c.to! - store.now)}` : c.from! > store.now ? `em ${minutes(c.from! - store.now)}` : `previsto há ${minutes(store.now - c.from!)}`;
    const own = e.source !== "match" && canProgress;
    return (
      <li key={e.id} className="px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <KindIcon kind={e.kind} type={e.type} />
          <div className="min-w-0 flex-1 basis-48">
            <button type="button" onClick={() => onOpen(e)} className="max-w-full text-left font-semibold leading-snug hover:underline">
              {e.title}
            </button>
            <p className="flex flex-wrap gap-x-3 text-xs text-base-content/70">
              <span className="font-mono">
                {dayDate.size > 1 && `${shortDate(dayDate.get(e.dayId!)!)} `}
                {range(e)}
              </span>
              <span className={over ? "font-semibold text-error" : undefined}>{when}</span>
              <VenueText names={e.venues.map((v) => store.venueName.get(v) ?? "Local removido")} />
              {e.statusNote && <span>{e.statusNote}</span>}
            </p>
          </div>
          <StatusBadge status={status} />
          <div className="flex flex-wrap gap-1">
            {own && status !== "running" && (
              <ToolButton size="xs" icon={<Play />} disabled={store.busy} onClick={() => set(e, "running", "Em andamento.")}>
                Iniciar
              </ToolButton>
            )}
            {own && status !== "scheduled" && status !== "next" && (
              <ToolButton size="xs" icon={<Check />} disabled={store.busy} onClick={() => set(e, "done", "Concluída.")}>
                Concluir
              </ToolButton>
            )}
            {own && e.source === "item" && status !== "suspended" && (
              <ToolButton size="xs" icon={<Pause />} disabled={store.busy} onClick={() => set(e, "suspended", "Suspensa.")}>
                Suspender
              </ToolButton>
            )}
            {own && (status === "suspended" || e.status === "running") && (
              <ToolButton size="xs" icon={<RotateCcw />} disabled={store.busy} onClick={() => set(e, "scheduled", "Voltou para agendada.")}>
                Voltar
              </ToolButton>
            )}
            {canEdit && (
              <ToolButton size="xs" icon={<ClockAlert />} disabled={store.busy} onClick={() => onDelay(e)}>
                Atraso
              </ToolButton>
            )}
          </div>
        </div>
        {pct !== null && (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-base-300" aria-hidden>
            <div className={over ? "h-full bg-error" : "h-full bg-success"} style={{ width: `${pct}%` }} />
          </div>
        )}
      </li>
    );
  };
  const section = (title: string, list: Entry[]) =>
    list.length > 0 && (
      <Panel title={`${title} (${list.length})`} padded={false}>
        <ul className="divide-y divide-base-300">{list.map(row)}</ul>
      </Panel>
    );

  if (!running.length && !late.length && !next.length && !suspended.length)
    return <ToolEmpty title="Nada acontecendo e nada por vir" description="As atividades aparecem aqui conforme o relógio do evento." />;
  return (
    <div className="space-y-4">
      {section("Atrasadas", late)}
      {section("Agora", running)}
      {section("Suspensas", suspended)}
      {section("A seguir", next)}
      {section("Próximas 3 horas", after)}
    </div>
  );
}
