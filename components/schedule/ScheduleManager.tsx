"use client";

import "@/app/schedule.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, ChevronDown, Coffee, FolderPlus, Globe, History, Info, Lock, Plus, Printer, Search, Settings2, Trash2, WifiOff, X } from "lucide-react";
import { cn, IconButton, InlineAlert, ToolBadge, ToolButton, ToolDialog, ToolInput, ToolSelect, ToolTabs } from "@/components/stage";
import { useConfirm } from "@/components/ui/Confirm";
import { toolLinkClass } from "@/components/ui/tool";
import { arrowNav } from "@/lib/a11y/keyboard";
import type { ScheduleData } from "@/lib/schedule/data";
import type { BulkAction } from "@/lib/schedule/ops";
import { DAY_STATE_LABEL, daySummary, range } from "@/lib/schedule/schedule";
import { hhmm, longDate, shortDate, toWall } from "@/lib/schedule/time";
import { kindInfo, KINDS, RULE_LABEL, STATUS_LABEL, type Entry, type Issue, type ShownStatus, type StoredStatus } from "@/lib/schedule/types";
import { ConflictDialog, DelayDialog, HistoryDialog, PublishDialog, SettingsDialog, type SettingsTab } from "./dialogs";
import { ItemDialog, type ItemDraft } from "./ItemDialog";
import { LiveBoard } from "./LiveBoard";
import { StatusBadge, VenueText } from "./parts";
import { TimelineView } from "./TimelineView";
import { useSchedule, type ScheduleStore } from "./useSchedule";
import { AgendaView, CalendarView, ListView, type ViewProps } from "./views";

type View = "live" | "list" | "timeline" | "calendar" | "agenda";
const NO_DAY = "none";

export function ScheduleManager({ eventId, initial, isAdmin, live, site }: { eventId: string; initial: ScheduleData; isAdmin: boolean; live: boolean; site: string }) {
  const store = useSchedule(eventId, initial);
  const { data, entries } = store;
  const { config } = data.state;
  const today = toWall(initial.serverNow, config.timezone).date;
  const [dayId, setDayId] = useState<string>(() => (config.days.find((d) => d.date === today) ?? config.days.find((d) => d.date > today) ?? config.days[0])?.id ?? NO_DAY);
  const [view, setView] = useState<View>(() => (config.days.some((d) => d.date === today) && entries.length ? "live" : "list"));
  const [agendaBy, setAgendaBy] = useState<"venue" | "team">("venue");
  const [filter, setFilter] = useState({ q: "", track: "", venue: "", team: "", category: "", status: "" });
  const [showFilter, setShowFilter] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [item, setItem] = useState<{ entry: Entry | null; draft: ItemDraft | null; n: number } | null>(null);
  const [delay, setDelay] = useState<Entry | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"publish" | "history" | SettingsTab | null>(null);
  const canProgress = isAdmin || config.scorersCanUpdate;

  const day = config.days.find((d) => d.id === dayId) ?? (dayId === NO_DAY ? null : (config.days[0] ?? null));
  const orphans = entries.filter((e) => e.dayId === null).length;
  const filtered = Object.values(filter).some(Boolean);
  const categories = useMemo(() => [...new Set(entries.flatMap((e) => e.category ?? []))].sort(), [entries]);
  const visible = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (!filter.track || e.trackId === filter.track) &&
        (!filter.venue || e.venues.includes(filter.venue)) &&
        (!filter.team || e.teamIds.includes(filter.team)) &&
        (!filter.category || e.category === filter.category) &&
        (!filter.status || store.status.get(e.id) === filter.status) &&
        (!q || [e.title, e.description, e.category, ...e.teamIds.map((t) => store.teamName.get(t)), ...e.venues.map((v) => store.venueName.get(v)), ...e.people.map((p) => p.name)].some((t) => t?.toLowerCase().includes(q))),
    );
  }, [entries, filter, store.status, store.teamName, store.venueName]);

  const nonce = () => Date.now();
  const open = (e: Entry) => {
    if (!isAdmin || e.source !== "item") return setViewing(e.id);
    setItem({ entry: e, draft: null, n: nonce() });
  };
  const add = (d: string | null, start: number | null, end: number | null, venueId?: string) =>
    setItem({ entry: null, draft: { type: "activity", kind: "other", dayId: d, start, end: end ?? (start !== null ? Math.min(1440, start + 30) : null), venues: venueId ? [venueId] : [] }, n: nonce() });
  const addType = (type: ItemDraft["type"]) => {
    const kind = type === "break" ? "lunch" : type === "block" ? "session" : "other";
    const info = kindInfo(kind);
    const start = type === "break" ? 720 : (day?.start ?? 480);
    setItem({ entry: null, draft: { type, kind, dayId: day?.id ?? null, start, end: Math.min(1440, start + info.min) }, n: nonce() });
  };
  const select = (ids: string[], on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      for (const id of ids) if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const views: ViewProps = { store, day, entries: visible, canEdit: isAdmin, onOpen: open, onAdd: add, selected, onSelect: select };
  const chosen = [...selected].flatMap((id) => store.byId.get(id) ?? []);
  const viewed = viewing ? store.byId.get(viewing) : null;
  const needsDay = view === "list" || view === "timeline";

  return (
    <div className="space-y-4 pb-20">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-lg font-black tracking-tight">Cronograma</h2>
        <ToolBadge tone={data.published ? "success" : "ink"}>
          {data.published ? <Globe size={12} aria-hidden /> : <Lock size={12} aria-hidden />} {data.published ? (data.pendingPublish ? "Público com mudanças pendentes" : "Público") : "Só a organização vê"}
        </ToolBadge>
        {store.offline && (
          <ToolBadge tone="warning">
            <WifiOff size={12} aria-hidden /> Sem conexão, tentando de novo
          </ToolBadge>
        )}
        <span className="flex-1" />
        {isAdmin && (
          <>
            <AddMenu onPick={addType} />
            <ToolButton icon={<Globe />} onClick={() => setDialog("publish")}>
              {data.published ? "Publicação" : "Publicar"}
            </ToolButton>
          </>
        )}
        <Link href={`/hub/${eventId}/cronograma/imprimir`} className={toolLinkClass("outline")} aria-label="Imprimir ou salvar em PDF" title="Imprimir ou salvar em PDF">
          <Printer size={15} />
        </Link>
        <IconButton variant="outline" label="Histórico de alterações" icon={<History />} onClick={() => setDialog("history")} />
        {isAdmin && <IconButton variant="outline" label="Ajustes: dias, cronogramas, locais e regras" icon={<Settings2 />} onClick={() => setDialog("days")} />}
      </header>

      <IssuesBar store={store} isAdmin={isAdmin} onOpen={open} onDay={(d) => (setDayId(d ?? NO_DAY), setView("list"))} />

      <div className="overflow-x-auto">
        <ToolTabs
          className="min-w-max"
          value={view}
          onChange={setView}
          tabs={[
            { value: "live", label: "Ao vivo" },
            { value: "list", label: "Lista" },
            { value: "timeline", label: "Linha do tempo" },
            { value: "calendar", label: "Calendário" },
            { value: "agenda", label: "Locais e equipes" },
          ]}
        />
      </div>

      {needsDay && (
        <>
          <nav aria-label="Dias do evento" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5" role="tablist" onKeyDown={arrowNav}>
            {config.days.map((d) => {
              const s = daySummary(d, entries);
              const on = day?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setDayId(d.id)}
                  className={cn("min-w-36 shrink-0 rounded-lg border px-3 py-2 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-base-300 bg-base-100 hover:border-base-content/30")}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <b className="first-letter:uppercase">{shortDate(d.date)}</b>
                    <span className="font-mono text-[11px] text-base-content/70">
                      {hhmm(d.open)}–{hhmm(d.close)}
                    </span>
                  </span>
                  <span className="block truncate text-xs text-base-content/70">{[d.label, s.state === "full" ? null : DAY_STATE_LABEL[s.state].toLowerCase()].filter(Boolean).join(" · ") || "programação completa"}</span>
                </button>
              );
            })}
            {orphans > 0 && (
              <button type="button" role="tab" aria-selected={!day} onClick={() => (setDayId(NO_DAY), setView("list"))} className={cn("shrink-0 rounded-lg border border-dashed px-3 py-2 text-left", !day ? "border-primary bg-primary/10" : "border-base-content/30 bg-base-100")}>
                <b>Sem dia</b>
                <span className="block text-xs text-base-content/70">{orphans} para encaixar</span>
              </button>
            )}
            {isAdmin && (
              <button type="button" onClick={() => setDialog("days")} className="grid min-w-11 shrink-0 place-items-center rounded-lg border border-dashed border-base-content/30 hover:bg-base-200" aria-label="Gerenciar os dias do evento" title="Gerenciar dias">
                <CalendarPlus size={16} />
              </button>
            )}
          </nav>
          {day && <DayFacts store={store} dayId={day.id} />}
        </>
      )}

      {view !== "agenda" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <ToolInput icon={<Search />} aria-label="Buscar no cronograma" placeholder="Buscar atividade, equipe, local…" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
            <ToolButton aria-expanded={showFilter} iconRight={<ChevronDown className={showFilter ? "rotate-180" : ""} />} onClick={() => setShowFilter(!showFilter)}>
              Filtros
            </ToolButton>
            {filtered && <IconButton label="Limpar filtros" icon={<X />} onClick={() => setFilter({ q: "", track: "", venue: "", team: "", category: "", status: "" })} />}
          </div>
          {showFilter && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(
                [
                  ["track", "Todos os cronogramas", config.tracks.map((t) => [t.id, t.name])],
                  ["venue", "Todos os locais", store.venues.map((v) => [v.id, v.name])],
                  ["team", "Todas as equipes", data.state.teams.map((t) => [t.id, t.name])],
                  ["category", "Todas as categorias", categories.map((c) => [c, c])],
                  ["status", "Todos os andamentos", Object.entries(STATUS_LABEL)],
                ] as [keyof typeof filter, string, string[][]][]
              ).map(([k, all, options]) => (
                <ToolSelect key={k} aria-label={all} value={filter[k]} onChange={(e) => setFilter({ ...filter, [k]: e.target.value })}>
                  <option value="">{all}</option>
                  {options.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </ToolSelect>
              ))}
            </div>
          )}
        </div>
      )}

      {view === "live" && <LiveBoard store={store} entries={visible} canProgress={canProgress} canEdit={isAdmin} onOpen={open} onDelay={setDelay} />}
      {view === "list" && <ListView {...views} filtered={filtered} />}
      {view === "timeline" && <TimelineView {...views} />}
      {view === "calendar" && <CalendarView store={store} entries={visible} onOpen={open} onDay={(id) => (setDayId(id), setView("list"))} />}
      {view === "agenda" && <AgendaView {...views} entries={entries} by={agendaBy} onBy={setAgendaBy} />}

      {isAdmin && chosen.length > 0 && <BulkBar store={store} chosen={chosen} onClear={() => setSelected(new Set())} />}

      {item && <ItemDialog key={item.n} store={store} entry={item.entry && (store.byId.get(item.entry.id)?.version === item.entry.version ? store.byId.get(item.entry.id)! : item.entry)} draft={item.draft} hidden={!!store.conflict} onClose={() => setItem(null)} />}
      {viewed && <DetailsDialog store={store} entry={viewed} eventId={eventId} canProgress={canProgress} isAdmin={isAdmin} onDelay={() => (setDelay(viewed), setViewing(null))} onClose={() => setViewing(null)} />}
      {delay && <DelayDialog store={store} entry={delay} shown={store.status.get(delay.id) ?? "scheduled"} eventId={eventId} live={live} onClose={() => setDelay(null)} />}
      {dialog === "publish" && <PublishDialog store={store} eventId={eventId} site={site} onClose={() => setDialog(null)} />}
      {dialog === "history" && <HistoryDialog store={store} eventId={eventId} onClose={() => setDialog(null)} />}
      {(dialog === "days" || dialog === "tracks" || dialog === "venues" || dialog === "rules") && <SettingsDialog store={store} tab={dialog} onClose={() => setDialog(null)} />}
      {store.conflict && <ConflictDialog conflict={store.conflict} busy={store.busy} />}
    </div>
  );
}

/* --------------------------------------------------------------- partes */

function AddMenu({ onPick }: { onPick: (t: ItemDraft["type"]) => void }) {
  return (
    <div className="flex" role="group" aria-label="Adicionar ao cronograma">
      <ToolButton variant="primary" className="rounded-r-none" icon={<Plus />} onClick={() => onPick("activity")}>
        Atividade
      </ToolButton>
      <ToolButton className="rounded-none border-l-0" icon={<Coffee />} onClick={() => onPick("break")}>
        Pausa
      </ToolButton>
      <ToolButton className="rounded-l-none border-l-0" icon={<FolderPlus />} onClick={() => onPick("block")}>
        Bloco
      </ToolButton>
    </div>
  );
}

/** Abertura, primeira e última atividade, pausas e encerramento do dia. */
function DayFacts({ store, dayId }: { store: ScheduleStore; dayId: string }) {
  const day = store.data.state.config.days.find((d) => d.id === dayId)!;
  const s = daySummary(day, store.entries);
  const facts: [string, string][] = [
    ["Abertura", hhmm(day.open)],
    ["Primeira atividade", s.first ? `${hhmm(s.first.start)} ${s.first.title}` : "—"],
    ["Pausas", s.breaks.map((b) => `${hhmm(b.start)} ${b.title}`).join(", ") || "Nenhuma"],
    ["Última atividade", s.last ? `até ${hhmm(s.last.end)} ${s.last.title}` : "—"],
    ["Encerramento", hhmm(day.close)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-[auto_1fr_1.4fr_1fr_auto]" aria-label={`Resumo de ${longDate(day.date)}`}>
      {facts.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-base-content/60">{k}</dt>
          <dd className="line-clamp-2 font-semibold" title={v}>
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function IssuesBar({ store, isAdmin, onOpen, onDay }: { store: ScheduleStore; isAdmin: boolean; onOpen: (e: Entry) => void; onDay: (id: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [excuse, setExcuse] = useState<{ key: string; reason: string } | null>(null);
  const { issues } = store;
  if (!issues.length) return null;
  const blocks = issues.filter((i) => i.severity === "block" && !i.excused);
  const warns = issues.filter((i) => i.severity === "warn");
  const infos = issues.filter((i) => i.severity === "info");
  const excused = issues.filter((i) => i.excused);
  const parts = [
    blocks.length && `${blocks.length} conflito${blocks.length > 1 ? "s" : ""}`,
    warns.length && `${warns.length} aviso${warns.length > 1 ? "s" : ""}`,
    infos.length && `${infos.length} sugest${infos.length > 1 ? "ões" : "ão"}`,
    excused.length && `${excused.length} exceç${excused.length > 1 ? "ões justificadas" : "ão justificada"}`,
  ].filter(Boolean);

  const line = (i: Issue) => (
    <li key={i.key} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-3 py-2">
      <span className={cn("w-40 shrink-0 text-xs font-semibold", i.severity === "block" && !i.excused ? "text-error" : i.severity === "warn" ? "text-warning" : "text-base-content/70")}>{RULE_LABEL[i.rule]}</span>
      <div className="min-w-0 flex-1 basis-60">
        <p>{i.message}</p>
        {i.excused && (
          <p className="text-xs text-base-content/60">
            Aceito por {i.excused.by}: {i.excused.reason}
          </p>
        )}
        {excuse?.key === i.key && (
          <form
            className="mt-1.5 flex gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await store.edit({ op: "exception", key: i.key, reason: excuse.reason }, "Exceção registrada.")) setExcuse(null);
            }}
          >
            <ToolInput autoFocus aria-label="Justificativa" placeholder="Por que está certo assim?" maxLength={200} value={excuse.reason} onChange={(e) => setExcuse({ ...excuse, reason: e.target.value })} />
            <ToolButton type="submit" variant="primary" disabled={store.busy || excuse.reason.trim().length < 3}>
              Aceitar
            </ToolButton>
            <IconButton label="Cancelar" icon={<X />} onClick={() => setExcuse(null)} />
          </form>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {i.ids.map((id) => {
          const e = store.byId.get(id);
          return (
            e && (
              <ToolButton key={id} size="xs" onClick={() => (e.dayId !== null && onDay(e.dayId), onOpen(e))}>
                <span className="max-w-32 truncate">{isAdmin ? "Ajustar" : "Ver"} {e.title}</span>
              </ToolButton>
            )
          );
        })}
        {isAdmin && i.severity === "block" && (
          <ToolButton size="xs" variant="ghost" disabled={store.busy} onClick={() => (i.excused ? void store.edit({ op: "exception", key: i.key, reason: null }, "Exceção retirada.") : setExcuse({ key: i.key, reason: "" }))}>
            {i.excused ? "Retirar exceção" : "Justificar"}
          </ToolButton>
        )}
      </div>
    </li>
  );

  return (
    <section aria-label="Conferência da programação" className={cn("rounded-lg border bg-base-100", blocks.length ? "border-error/50" : "border-base-300")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] font-semibold">
        {blocks.length ? <AlertTriangle size={15} className="text-error" aria-hidden /> : <Info size={15} className="text-base-content/60" aria-hidden />}
        <span className="flex-1" aria-live="polite">
          {parts.join(" · ")}
        </span>
        <ChevronDown size={15} className={cn("transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && <ul className="max-h-96 divide-y divide-base-300 overflow-y-auto border-t border-base-300 text-[13px]">{[...blocks, ...warns, ...infos, ...excused].slice(0, 100).map(line)}</ul>}
    </section>
  );
}

/** Partidas e sessões (e tudo, para quem só acompanha): ver e agir sem editar. */
function DetailsDialog({ store, entry, eventId, canProgress, isAdmin, onDelay, onClose }: { store: ScheduleStore; entry: Entry; eventId: string; canProgress: boolean; isAdmin: boolean; onDelay: () => void; onClose: () => void }) {
  const day = store.data.state.config.days.find((d) => d.id === entry.dayId);
  const shown: ShownStatus = store.status.get(entry.id) ?? "scheduled";
  const teams = entry.teamIds.flatMap((t) => store.teamName.get(t) ?? []);
  const issues = store.issues.filter((i) => i.ids.includes(entry.id) && i.severity !== "info");
  const actions: [StoredStatus, string][] = [["running", "Iniciar"], ["done", "Concluir"], ["cancelled", entry.source === "session" ? "Equipe ausente" : "Cancelar atividade"], ["scheduled", "Voltar para agendada"]];
  const href = entry.source === "match" ? "partidas" : "avaliacao";
  return (
    <ToolDialog open={!store.conflict} onClose={onClose} size="md" title={entry.title} description={KINDS[entry.kind].label}>
      <div className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={shown} />
          <span className="font-mono">
            {day ? shortDate(day.date) : "Sem dia"} · {range(entry)}
          </span>
          <VenueText names={entry.venues.map((v) => store.venueName.get(v) ?? "Local removido")} />
        </div>
        {teams.length > 0 && <p>Equipes: {teams.join(", ")}</p>}
        {entry.people.length > 0 && <p>Responsáveis: {entry.people.map((p) => p.name).join(", ")}</p>}
        {entry.description && <p className="whitespace-pre-line">{entry.description}</p>}
        {entry.notes && (
          <InlineAlert type="info" title="Observação interna">
            <span className="whitespace-pre-line">{entry.notes}</span>
          </InlineAlert>
        )}
        {issues.map((i) => (
          <InlineAlert key={i.key} type={i.severity === "block" && !i.excused ? "error" : "warning"}>
            {i.message}
          </InlineAlert>
        ))}
        <div className="flex flex-wrap gap-1.5">
          {canProgress &&
            entry.source !== "match" &&
            actions
              .filter(([s]) => s !== entry.status)
              .map(([s, l]) => (
                <ToolButton key={s} size="xs" disabled={store.busy} onClick={() => void store.edit({ op: "status", id: entry.id, status: s }, "Andamento atualizado.")}>
                  {l}
                </ToolButton>
              ))}
          {isAdmin && entry.dayId && entry.start !== null && (
            <ToolButton size="xs" onClick={onDelay}>
              Mudar horário
            </ToolButton>
          )}
        </div>
        {entry.source !== "item" && (
          <p className="text-xs text-base-content/60">
            {entry.source === "match" ? "O andamento vem do resultado da partida." : "Equipe e sala são editadas na avaliação."}{" "}
            <Link href={`/hub/${eventId}/${href}`} className="link">
              Abrir {entry.source === "match" ? "Partidas" : "Avaliação"}
            </Link>
          </p>
        )}
      </div>
    </ToolDialog>
  );
}

function BulkBar({ store, chosen, onClear }: { store: ScheduleStore; chosen: Entry[]; onClear: () => void }) {
  const [min, setMin] = useState(5);
  const [copyTo, setCopyTo] = useState<string[] | null>(null);
  const confirm = useConfirm();
  const { config } = store.data.state;
  const own = chosen.every((e) => e.source === "item");
  const run = async (action: BulkAction, msg: string, keep = true) => {
    if ((await store.edit({ op: "bulk", ids: chosen.map((e) => e.id), action }, msg)) && !keep) onClear();
  };
  const pick = (label: string, options: [string, string][], fn: (v: string) => BulkAction, disabled = !own) => (
    <span className="w-32">
      <ToolSelect
        aria-label={`Mudar: ${label.toLowerCase()}`}
        value=""
        disabled={disabled || store.busy}
        onChange={(e) => {
          const v = e.target.value;
          if (v) void run(fn(v === "-" ? "" : v), "Selecionadas atualizadas.");
        }}
      >
        <option value="">{label}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </ToolSelect>
    </span>
  );
  return (
    <div role="region" aria-label="Ações para as selecionadas" className="fixed inset-x-0 bottom-0 z-40 border-t border-base-300 bg-base-100 shadow-[0_-8px_24px_-16px_rgb(0_0_0/.4)]" data-action-bar>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6">
        <b className="mr-1" aria-live="polite">
          {chosen.length} selecionada{chosen.length > 1 ? "s" : ""}
        </b>
        <span className="flex items-center gap-1">
          <ToolButton disabled={store.busy} onClick={() => void run({ kind: "shift", min: -Math.abs(min) }, "Horários adiantados.")}>
            −{Math.abs(min)}
          </ToolButton>
          <input type="number" min={1} max={600} aria-label="Minutos para mover" value={min} onChange={(e) => setMin(Math.max(1, Number(e.target.value) || 1))} className="input input-bordered input-sm w-16 text-center" />
          <ToolButton disabled={store.busy} onClick={() => void run({ kind: "shift", min: Math.abs(min) }, "Horários adiados.")}>
            +{Math.abs(min)} min
          </ToolButton>
        </span>
        {pick("Dia", config.days.map((d) => [d.id, shortDate(d.date)]), (dayId) => ({ kind: "day", dayId }), false)}
        {pick("Local", [["-", "Sem local"], ...store.venues.map((v): [string, string] => [v.id, v.name])], (v) => ({ kind: "venue", venueId: v || null }))}
        {pick("Cronograma", config.tracks.filter((t) => t.source === "manual").map((t) => [t.id, t.name]), (trackId) => ({ kind: "track", trackId }))}
        {pick("Andamento", (["scheduled", "running", "done", "suspended", "cancelled"] as const).map((s) => [s, STATUS_LABEL[s]]), (s) => ({ kind: "status", status: s as StoredStatus }))}
        {pick("Visibilidade", [["1", "Pública"], ["0", "Interna"]], (v) => ({ kind: "public", value: v === "1" }))}
        <ToolButton disabled={!own || store.busy} onClick={() => void run({ kind: "duplicate" }, "Cópias criadas.", false)}>
          Duplicar
        </ToolButton>
        {config.days.length > 1 && (
          <ToolButton disabled={!own || store.busy} aria-expanded={!!copyTo} onClick={() => setCopyTo(copyTo ? null : [])}>
            Copiar para outros dias
          </ToolButton>
        )}
        <IconButton
          variant="danger"
          label="Excluir selecionadas"
          icon={<Trash2 />}
          disabled={!own || store.busy}
          onClick={async () => {
            const ok = await confirm({ title: `Excluir ${chosen.length} linha(s)?`, message: "O histórico registra o que foi excluído, mas não há como desfazer.", confirmLabel: "Excluir", danger: true });
            if (ok !== false) await run({ kind: "delete" }, "Excluídas.", false);
          }}
        />
        <span className="flex-1" />
        <ToolButton variant="ghost" icon={<X />} onClick={onClear}>
          Limpar
        </ToolButton>
        {!own && <p className="basis-full text-xs text-base-content/60">Há partidas ou avaliações na seleção: para elas, só dá para mudar horário e dia.</p>}
        {copyTo && (
          <div className="flex basis-full flex-wrap items-center gap-1.5">
            {config.days.map((d) => (
              <ToolButton key={d.id} size="xs" active={copyTo.includes(d.id)} onClick={() => setCopyTo(copyTo.includes(d.id) ? copyTo.filter((x) => x !== d.id) : [...copyTo, d.id])}>
                {shortDate(d.date)}
              </ToolButton>
            ))}
            <ToolButton size="xs" variant="primary" disabled={!copyTo.length || store.busy} onClick={() => void run({ kind: "copy", dayIds: copyTo }, "Copiadas.", false).then(() => setCopyTo(null))}>
              Copiar
            </ToolButton>
          </div>
        )}
      </div>
    </div>
  );
}
