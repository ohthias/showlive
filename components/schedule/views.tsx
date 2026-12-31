"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight, EyeOff, Plus, StickyNote } from "lucide-react";
import { cn, IconButton, Segmented, ToolButton, ToolEmpty } from "@/components/stage";
import { byTime, DAY_STATE_LABEL, daySummary, freeSlots, nested, range, timed } from "@/lib/schedule/schedule";
import { addDays, duration, hhmm, longDate, monthName, PERIODS, shortDate, weekday } from "@/lib/schedule/time";
import { KINDS, type Entry, type EventDay, type Issue } from "@/lib/schedule/types";
import { entryTone, KindIcon, StatusBadge, VenueText } from "./parts";
import type { ScheduleStore } from "./useSchedule";

export interface ViewProps {
  store: ScheduleStore;
  day: EventDay | null;
  /** Já filtradas, de todos os dias. */
  entries: Entry[];
  canEdit: boolean;
  onOpen: (e: Entry) => void;
  onAdd: (dayId: string | null, start: number | null, end: number | null, venueId?: string) => void;
  selected: Set<string>;
  onSelect: (ids: string[], on: boolean) => void;
}

/** Conflitos por linha, para marcar quem está envolvido. */
export function issueMap(issues: Issue[]) {
  const m = new Map<string, Issue[]>();
  for (const i of issues) if (i.severity !== "info" && !i.excused) for (const id of i.ids) m.set(id, [...(m.get(id) ?? []), i]);
  return m;
}

function IssueMark({ list }: { list: Issue[] | undefined }) {
  if (!list?.length) return null;
  const block = list.some((i) => i.severity === "block");
  return (
    <span title={list.map((i) => i.message).join("\n")} className={cn("inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold", block ? "text-error" : "text-warning")}>
      <AlertTriangle size={13} aria-hidden />
      {block ? "Conflito" : "Atenção"}
      <span className="sr-only">: {list.map((i) => i.message).join(" ")}</span>
    </span>
  );
}

const ALL_TEAMS = "Todas as equipes";
const teamLabel = (t: { name: string; number: string | null }) => (t.number ? `${t.name} · ${t.number}` : t.name);

const teamsText = (e: Entry, names: Map<string, string>, max = 3) => {
  const n = e.teamIds.flatMap((t) => names.get(t) ?? []);
  return n.length > max ? `${n.slice(0, max - 1).join(", ")} e mais ${n.length - max + 1}` : n.join(", ");
};

/* --------------------------------------------------------------- linha */

export function EntryRow({ entry, depth = 0, view, issues, showDay, compact }: { entry: Entry; depth?: number; view: ViewProps; issues: Map<string, Issue[]>; showDay?: string; compact?: boolean }) {
  const { store, canEdit, selected, onSelect, onOpen } = view;
  const status = store.status.get(entry.id) ?? "scheduled";
  const off = entry.status === "cancelled";
  const round = entry.roundId ? store.data.rounds.find((r) => r.id === entry.roundId) : null;
  // O título da sessão já traz a equipe.
  const meta = [entry.category, entry.source === "session" ? "" : teamsText(entry, store.teamName), entry.people.map((p) => p.name).join(", ")].filter(Boolean).join(" · ");
  return (
    <li
      className={cn("flex items-start gap-2.5 px-3 py-2 sm:gap-3", entry.type === "break" && "sched-pause", entry.type === "block" && "bg-base-200/70", status === "running" && "shadow-[inset_3px_0_0_var(--color-success)]")}
      style={depth ? { paddingLeft: `${0.75 + depth * 1.25}rem` } : undefined}
    >
      {canEdit && !compact && (
        <input type="checkbox" className="checkbox checkbox-xs mt-1.5" aria-label={`Selecionar ${entry.title}, ${range(entry)}`} checked={selected.has(entry.id)} onChange={(e) => onSelect([entry.id], e.target.checked)} />
      )}
      <div className="w-[5.6rem] shrink-0 pt-0.5 font-mono text-[13px] tabular-nums">
        {entry.start === null ? <span className="text-xs text-base-content/60">Sem horário</span> : <b>{range(entry)}</b>}
        {showDay && <span className="block text-[11px] text-base-content/60">{showDay}</span>}
        {entry.delay > 0 && entry.start !== null && <span className="block text-[11px] text-base-content/70">era {hhmm(entry.start - entry.delay)}</span>}
      </div>
      <KindIcon kind={entry.kind} type={entry.type} className="hidden sm:grid" />
      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onOpen(entry)} className={cn("max-w-full text-left text-[13px] font-semibold leading-snug hover:underline", off && "line-through opacity-70")}>
          {entry.title}
        </button>
        <div className="flex flex-wrap items-center gap-x-3 text-xs text-base-content/70">
          <VenueText names={entry.venues.map((v) => store.venueName.get(v) ?? "Local removido")} />
          {meta && <span className="min-w-0 break-words">{meta}</span>}
          {round && (
            <span>
              {round.done}/{store.data.state.teams.length} com nota
            </span>
          )}
          {!entry.public && (
            <span className="inline-flex items-center gap-1">
              <EyeOff size={12} aria-hidden /> Interna
            </span>
          )}
          {entry.notes && (
            <span className="inline-flex items-center gap-1" title={entry.notes}>
              <StickyNote size={12} aria-hidden /> <span className="sr-only">Tem observação interna</span>
            </span>
          )}
          {entry.statusNote && <span>{entry.statusNote}</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
        <IssueMark list={issues.get(entry.id)} />
        {(entry.type !== "block" || status !== "scheduled") && <StatusBadge status={status} />}
      </div>
    </li>
  );
}

function GapRow({ slot, onAdd }: { slot: { start: number; end: number }; onAdd?: () => void }) {
  return (
    <li className="flex items-center gap-3 px-3 py-1 text-xs text-base-content/60">
      <span className="w-[5.6rem] shrink-0 font-mono sm:ml-0">
        {hhmm(slot.start)}–{hhmm(slot.end)}
      </span>
      <span className="flex-1 border-t border-dashed border-base-content/20" aria-hidden />
      <span>Livre por {duration(slot.end - slot.start)}</span>
      {onAdd && <IconButton size="xs" label={`Adicionar atividade às ${hhmm(slot.start)}`} icon={<Plus />} onClick={onAdd} />}
    </li>
  );
}

const Marker = ({ time, text }: { time: number; text: string }) => (
  <li className="flex items-center gap-3 bg-base-200/50 px-3 py-1.5 text-xs font-semibold">
    <span className="w-[5.6rem] shrink-0 font-mono">{hhmm(time)}</span>
    {text}
  </li>
);

/* --------------------------------------------------------------- lista */

export type ListSort = "time" | "team" | "venue" | "category" | "track";

export function ListView(props: ViewProps & { filtered: boolean }) {
  const { store, day, entries, canEdit, onAdd, filtered } = props;
  const [sort, setSort] = useState<ListSort>("time");
  const issues = useMemo(() => issueMap(store.issues), [store.issues]);
  const list = entries.filter((e) => (day ? e.dayId === day.id : e.dayId === null)).sort(byTime);

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 px-3 py-2">
      <Segmented
        size="xs"
        label="Organizar por"
        value={sort}
        onChange={setSort}
        options={[
          { value: "time", label: "Horário" },
          { value: "team", label: "Equipe" },
          { value: "venue", label: "Local" },
          { value: "category", label: "Categoria" },
          { value: "track", label: "Cronograma" },
        ]}
      />
      {canEdit && list.length > 0 && (
        <ToolButton size="xs" variant="ghost" onClick={() => props.onSelect(list.map((e) => e.id), !list.every((e) => props.selected.has(e.id)))}>
          {list.every((e) => props.selected.has(e.id)) ? "Limpar seleção" : `Selecionar ${list.length}`}
        </ToolButton>
      )}
    </div>
  );

  if (!list.length)
    return (
      <ToolEmpty
        title={filtered ? "Nada com esses filtros neste dia" : day ? "Este dia ainda não tem programação" : "Nada sem dia definido"}
        description={filtered ? undefined : day ? "Comece pelas pausas (almoço, cerimônias) e depois distribua as atividades em volta delas." : undefined}
        action={
          !filtered && canEdit && day ? (
            <ToolButton variant="primary" icon={<Plus />} onClick={() => onAdd(day.id, day.start, null)}>
              Adicionar atividade
            </ToolButton>
          ) : undefined
        }
      />
    );

  let body: React.ReactNode;
  if (sort === "time") {
    const rows = nested(list);
    const gaps = day && !filtered ? daySummary(day, entries).gaps : [];
    const untimed = rows.filter((r) => r.entry.start === null);
    body = (
      <>
        {day && !filtered && <ul>{<Marker time={day.open} text={day.start > day.open ? `Abertura · atividades a partir das ${hhmm(day.start)}` : "Abertura"} />}</ul>}
        {PERIODS.map((p) => {
          // Quem está dentro de um bloco fica com ele, mesmo que comece no período seguinte.
          let top = 0;
          const inPeriod = rows.filter((r) => {
            if (r.depth === 0) top = r.entry.start ?? -1;
            return top >= p.from && top < p.to;
          });
          const free = gaps.filter((g) => g.start >= p.from && g.start < p.to);
          if (!inPeriod.length && !free.length) return null;
          const merged = [...inPeriod.map((r) => ({ at: r.depth ? -1 : r.entry.start!, r })), ...free.map((g) => ({ at: g.start, g }))];
          // Encaixa os períodos livres entre as linhas de primeiro nível.
          const out: typeof merged = [];
          const pending = [...free];
          for (const m of merged) {
            if ("g" in m) continue;
            if (m.r.depth === 0) while (pending.length && pending[0].start <= m.at) out.push({ at: pending[0].start, g: pending.shift()! });
            out.push(m);
          }
          for (const g of pending) out.push({ at: g.start, g });
          return (
            <section key={p.id} aria-label={p.label}>
              <h3 className="border-y border-base-300 bg-base-200/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-base-content/60">{p.label}</h3>
              <ul className="divide-y divide-base-300/70">
                {out.map((m) =>
                  "g" in m ? (
                    <GapRow key={`g${m.g.start}`} slot={m.g} onAdd={canEdit && day ? () => onAdd(day.id, m.g.start, null) : undefined} />
                  ) : (
                    <EntryRow key={m.r.entry.id} entry={m.r.entry} depth={m.r.depth} view={props} issues={issues} />
                  ),
                )}
              </ul>
            </section>
          );
        })}
        {untimed.length > 0 && (
          <section aria-label="Sem horário">
            <h3 className="border-y border-base-300 bg-base-200/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-base-content/60">Sem horário</h3>
            <ul className="divide-y divide-base-300/70">
              {untimed.map((r) => (
                <EntryRow key={r.entry.id} entry={r.entry} view={props} issues={issues} />
              ))}
            </ul>
          </section>
        )}
        {day && !filtered && <ul className="border-t border-base-300">{<Marker time={day.close} text="Encerramento" />}</ul>}
      </>
    );
  } else {
    const groups = new Map<string, Entry[]>();
    const put = (k: string, e?: Entry) => groups.set(k, [...(groups.get(k) ?? []), ...(e ? [e] : [])]);
    // Por equipe, quem não tem nada no dia também aparece: é quem falta encaixar.
    if (sort === "team") {
      put(ALL_TEAMS);
      if (!filtered) for (const t of store.data.state.teams) put(teamLabel(t));
    }
    for (const e of list) {
      if (sort === "team") {
        const own = store.data.state.teams.filter((t) => e.teamIds.includes(t.id));
        if (own.length) own.forEach((t) => put(teamLabel(t), e));
        else put(ALL_TEAMS, e);
      } else if (sort === "venue") (e.venues.length ? e.venues.map((v) => store.venueName.get(v) ?? "Local removido") : ["Sem local"]).forEach((k) => put(k, e));
      else if (sort === "category") put(e.category ?? "Sem categoria", e);
      else put(store.data.state.config.tracks.find((t) => t.id === e.trackId)?.name ?? "Outros", e);
    }
    body = [...groups]
      .filter(([name, items]) => items.length || name !== ALL_TEAMS)
      .sort((a, b) => Number(b[0] === ALL_TEAMS) - Number(a[0] === ALL_TEAMS) || Number(a[0].startsWith("Sem ")) - Number(b[0].startsWith("Sem ")) || a[0].localeCompare(b[0], "pt-BR", { numeric: true }))
      .map(([name, items]) => (
        <section key={name} aria-label={name}>
          <h3 className="flex justify-between border-y border-base-300 bg-base-200/60 px-3 py-1 text-xs font-semibold">
            {name} <span className="font-normal text-base-content/60">{items.length}</span>
          </h3>
          <ul className="divide-y divide-base-300/70">
            {items.map((e) => (
              <EntryRow key={e.id} entry={e} view={props} issues={issues} />
            ))}
            {!items.length && <li className="px-3 py-2 text-xs text-base-content/60">Nenhum compromisso próprio neste dia</li>}
          </ul>
        </section>
      ));
  }
  return (
    <div className="overflow-hidden rounded-lg border border-base-300 bg-base-100">
      {header}
      {body}
    </div>
  );
}

/* ---------------------------------------------------------- calendário */

const GROUPED = new Set(["match", "judging", "practice", "presentation"]);
/** Junta linhas seguidas do mesmo tipo: "Partidas (24) 09:00–12:00". */
function condense(list: Entry[]) {
  const out: { key: string; title: string; count: number; start: number; end: number; entry: Entry }[] = [];
  for (const e of list.filter(timed).sort(byTime)) {
    if (e.type === "block") continue;
    const last = [...out].reverse().find((o) => GROUPED.has(e.kind) && o.entry.kind === e.kind && o.entry.trackId === e.trackId && o.entry.category === e.category && e.start - o.end <= 30);
    if (last) {
      last.count++;
      last.end = Math.max(last.end, e.end);
    } else out.push({ key: e.id, title: e.title, count: 1, start: e.start, end: e.end, entry: e });
  }
  return out.map((o) => (o.count > 1 ? { ...o, title: `${KINDS[o.entry.kind].label} (${o.count})` } : o));
}

export function CalendarView({ store, entries, onOpen, onDay }: Pick<ViewProps, "store" | "entries" | "onOpen"> & { onDay: (id: string) => void }) {
  const { days } = store.data.state.config;
  const span = days.length ? (Date.parse(days.at(-1)!.date) - Date.parse(days[0].date)) / 86_400_000 : 0;
  const [mode, setMode] = useState<"days" | "month">(days.length > 7 ? "month" : "days");
  const monday = (date: string) => addDays(date, -((weekday(date) + 6) % 7));
  const [cursor, setCursor] = useState(days[0]?.date ?? "");
  // Até 7 dias cabem juntos; acima disso, uma semana por vez.
  const weekly = days.length > 7;
  const shown = weekly ? days.filter((d) => monday(d.date) === monday(cursor)) : days;
  const step = (n: number) => {
    if (mode === "days") return setCursor(addDays(monday(cursor), n * 7));
    const [y, m] = cursor.split("-").map(Number);
    setCursor(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10));
  };
  const byDate = new Map(days.map((d) => [d.date, d]));
  const summary = new Map(days.map((d) => [d.id, daySummary(d, entries)]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(mode === "month" || weekly) && (
            <>
              <IconButton label={mode === "month" ? "Mês anterior" : "Semana anterior"} icon={<ChevronLeft />} onClick={() => step(-1)} />
              <IconButton label={mode === "month" ? "Próximo mês" : "Próxima semana"} icon={<ChevronRight />} onClick={() => step(1)} />
            </>
          )}
          <h2 className="px-1 font-bold first-letter:uppercase" aria-live="polite">
            {mode === "month" ? monthName(cursor) : weekly ? `Semana de ${shortDate(monday(cursor))}` : `${days.length} dia(s) de evento${span + 1 > days.length ? ", não consecutivos" : ""}`}
          </h2>
        </div>
        <Segmented
          label="Período"
          value={mode}
          onChange={setMode}
          options={[
            { value: "days", label: weekly ? "Semana" : "Evento" },
            { value: "month", label: "Mês" },
          ]}
        />
      </div>

      {mode === "days" ? (
        shown.length === 0 ? (
          <ToolEmpty title="Nenhum dia de evento nesta semana" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-base-300 bg-base-100">
            <div className="grid min-w-fit divide-x divide-base-300" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(12.5rem, 1fr))` }}>
              {shown.map((d) => {
                const s = summary.get(d.id)!;
                const rows = condense(entries.filter((e) => e.dayId === d.id));
                return (
                  <section key={d.id} aria-label={longDate(d.date)} className="flex min-w-0 flex-col">
                    <button type="button" onClick={() => onDay(d.id)} className="border-b border-base-300 bg-base-200/50 px-3 py-2 text-left hover:bg-base-200">
                      <span className="block font-bold first-letter:uppercase">{shortDate(d.date)}</span>
                      <span className="block truncate text-xs text-base-content/70">{d.label || " "}</span>
                      <span className="mt-0.5 block font-mono text-[11px] text-base-content/60">
                        {hhmm(d.open)}–{hhmm(d.close)}
                      </span>
                    </button>
                    <ol className="flex-1 space-y-1 p-2">
                      {rows.map((r) => (
                        <li key={r.key}>
                          <button type="button" onClick={() => (r.count > 1 ? onDay(d.id) : onOpen(r.entry))} className={cn("w-full rounded-md border px-2 py-1 text-left text-xs", entryTone(r.entry), r.entry.status === "cancelled" && "line-through opacity-60")}>
                            <span className="block font-mono text-[11px] tabular-nums">
                              {hhmm(r.start)}–{hhmm(r.end)}
                            </span>
                            <span className="line-clamp-2 font-semibold">{r.title}</span>
                          </button>
                        </li>
                      ))}
                      {!rows.length && <li className="px-1 py-3 text-xs text-base-content/60">Sem programação</li>}
                    </ol>
                    <p className="border-t border-base-300 px-3 py-1.5 text-[11px] text-base-content/60">
                      {DAY_STATE_LABEL[s.state]}
                      {s.gaps.length > 0 && s.state !== "empty" ? ` · ${duration(s.gaps.reduce((n, g) => n + g.end - g.start, 0))} livres` : ""}
                    </p>
                  </section>
                );
              })}
            </div>
          </div>
        )
      ) : (
        <MonthGrid cursor={cursor} byDate={byDate} summary={summary} onDay={onDay} />
      )}
    </div>
  );
}

function MonthGrid({ cursor, byDate, summary, onDay }: { cursor: string; byDate: Map<string, EventDay>; summary: Map<string, ReturnType<typeof daySummary>>; onDay: (id: string) => void }) {
  const first = `${cursor.slice(0, 7)}-01`;
  const start = addDays(first, -((weekday(first) + 6) % 7));
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const row = Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i));
    if (w > 0 && row[0].slice(0, 7) !== first.slice(0, 7)) break;
    weeks.push(row);
  }
  return (
    <table className="w-full table-fixed border-collapse overflow-hidden rounded-lg border border-base-300 bg-base-100 text-xs">
      <thead>
        <tr>
          {["seg.", "ter.", "qua.", "qui.", "sex.", "sáb.", "dom."].map((d) => (
            <th key={d} scope="col" className="border border-base-300 bg-base-200/60 py-1 font-semibold text-base-content/60">
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((row) => (
          <tr key={row[0]}>
            {row.map((date) => {
              const day = byDate.get(date);
              const s = day && summary.get(day.id);
              const out = date.slice(0, 7) !== first.slice(0, 7);
              return (
                <td key={date} className={cn("h-20 border border-base-300 p-0 align-top", out && "bg-base-200/40")}>
                  {day && s ? (
                    <button type="button" onClick={() => onDay(day.id)} aria-label={`${longDate(date)}: ${s.activities} atividades. ${DAY_STATE_LABEL[s.state]}`} className="flex size-full min-h-20 flex-col gap-0.5 bg-primary/10 p-1.5 text-left hover:bg-primary/15">
                      <span className="font-mono font-bold text-primary">{Number(date.slice(8))}</span>
                      <span className="line-clamp-1 font-semibold">{day.label || "Evento"}</span>
                      <span className="hidden text-[11px] text-base-content/70 sm:block">{s.state === "empty" ? "Sem programação" : `${s.activities} atividade(s)`}</span>
                    </button>
                  ) : (
                    <span className={cn("block p-1.5 font-mono", out ? "text-base-content/40" : "text-base-content/70")}>{Number(date.slice(8))}</span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* --------------------------------------------------- por local / equipe */

export function AgendaView(props: ViewProps & { by: "venue" | "team"; onBy: (b: "venue" | "team") => void }) {
  const { store, entries, by, onBy, canEdit, onAdd } = props;
  const [pick, setPick] = useState<string | null>(null);
  const issues = useMemo(() => issueMap(store.issues), [store.issues]);
  const { days } = store.data.state.config;
  const options = by === "venue" ? store.venues.map((v) => ({ id: v.id, name: v.name })) : store.data.state.teams.map((t) => ({ id: t.id, name: t.number ? `${t.number} · ${t.name}` : t.name }));
  const of = (id: string) => entries.filter((e) => e.status !== "cancelled" && e.type !== "block" && (by === "venue" ? e.venues.includes(id) : e.teamIds.includes(id)));
  const current = options.find((o) => o.id === pick);
  const minGap = store.data.state.config.minGap;

  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Agenda por"
        value={by}
        onChange={(b) => (setPick(null), onBy(b))}
        options={[
          { value: "venue", label: "Locais" },
          { value: "team", label: "Equipes" },
        ]}
      />
      {current && (
        <ToolButton variant="ghost" icon={<ArrowLeft />} onClick={() => setPick(null)}>
          {by === "venue" ? "Todos os locais" : "Todas as equipes"}
        </ToolButton>
      )}
      {current && <h2 className="font-bold">{current.name}</h2>}
    </div>
  );

  if (!options.length) return <div className="space-y-3">{head}<ToolEmpty title={by === "venue" ? "Nenhum local cadastrado" : "Nenhuma equipe cadastrada"} description={by === "venue" ? "Cadastre em Ajustes › Locais." : "Cadastre em Equipes."} /></div>;

  if (!current) {
    return (
      <div className="space-y-3">
        {head}
        <div className="overflow-x-auto rounded-lg border border-base-300 bg-base-100">
          <table className="w-full min-w-[34rem] border-collapse text-[13px]">
            <thead>
              <tr className="bg-base-200/60 text-left text-[11px] uppercase tracking-wider text-base-content/60">
                <th scope="col" className="px-3 py-2">{by === "venue" ? "Local" : "Equipe"}</th>
                <th scope="col" className="px-3 py-2">{by === "venue" ? "Atividades" : "Compromissos"}</th>
                <th scope="col" className="px-3 py-2">Tempo ocupado</th>
                <th scope="col" className="px-3 py-2">{by === "venue" ? "Próxima" : "Próximo"}</th>
                <th scope="col" className="px-3 py-2">Situação</th>
              </tr>
            </thead>
            <tbody>
              {options.map((o) => {
                const list = of(o.id).filter(timed);
                const busy = list.reduce((n, e) => n + e.end - e.start, 0);
                const next = store.clocks.filter((c) => c.from !== null && c.from > store.now && list.some((e) => e.id === c.id)).sort((a, b) => a.from! - b.from!)[0];
                const n = next && store.byId.get(next.id);
                const bad = new Set(list.flatMap((e) => (issues.get(e.id) ?? []).filter((i) => (by === "venue" ? i.rule === "venue_overlap" : i.rule === "team_overlap" || i.rule === "short_gap")).filter((i) => i.ids.every((id) => list.some((x) => x.id === id))).map((i) => i.key)));
                return (
                  <tr key={o.id} className="border-t border-base-300/70">
                    <th scope="row" className="px-3 py-2 text-left">
                      <button type="button" onClick={() => setPick(o.id)} className="font-semibold hover:underline">
                        {o.name}
                      </button>
                    </th>
                    <td className="px-3 py-2 tabular-nums">{list.length}</td>
                    <td className="px-3 py-2 tabular-nums">{busy ? duration(busy) : "—"}</td>
                    <td className="px-3 py-2">{n ? `${shortDate(days.find((d) => d.id === n.dayId)!.date)} ${hhmm(n.start)}` : "—"}</td>
                    <td className="px-3 py-2">
                      {bad.size ? (
                        <span className="inline-flex items-center gap-1 text-error">
                          <AlertTriangle size={13} aria-hidden /> {bad.size} a resolver
                        </span>
                      ) : list.length ? (
                        "Em ordem"
                      ) : by === "team" ? (
                        "Sem compromissos"
                      ) : (
                        "Livre"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const mine = of(current.id);
  return (
    <div className="space-y-3">
      {head}
      {days.map((d) => {
        // Pausas gerais também tomam o horário do local e da equipe.
        const general = entries.filter((e) => e.type === "break" && e.dayId === d.id && e.status !== "cancelled" && !mine.includes(e) && (e.scope?.mode !== "some" || (by === "venue" && e.scope.venues.includes(current.id))));
        const list = [...mine.filter((e) => e.dayId === d.id), ...general].sort(byTime);
        const at = list.filter(timed);
        const free = freeSlots(at, d.start, d.close, by === "venue" ? 15 : Math.max(15, minGap));
        const rows = [...list.map((e) => ({ at: e.start ?? 9999, e })), ...free.map((g) => ({ at: g.start, g }))].sort((a, b) => a.at - b.at);
        return (
          <section key={d.id} className="overflow-hidden rounded-lg border border-base-300 bg-base-100" aria-label={longDate(d.date)}>
            <h3 className="flex flex-wrap justify-between gap-2 border-b border-base-300 bg-base-200/60 px-3 py-1.5 text-xs font-semibold">
              <span className="first-letter:uppercase">
                {longDate(d.date)}
                {d.label && ` · ${d.label}`}
              </span>
              <span className="font-mono font-normal text-base-content/60">
                {hhmm(d.open)}–{hhmm(d.close)}
              </span>
            </h3>
            <ul className="divide-y divide-base-300/70">
              {rows.map((r) =>
                "g" in r ? (
                  <GapRow key={`g${r.g.start}`} slot={r.g} onAdd={canEdit && by === "venue" ? () => onAdd(d.id, r.g.start, null, current.id) : undefined} />
                ) : (
                  <EntryRow key={r.e.id} entry={r.e} view={props} issues={issues} compact />
                ),
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

