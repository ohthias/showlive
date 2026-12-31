"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { cn, IconButton, ToolEmpty, ToolSelect } from "@/components/stage";
import { byTime, range, timed } from "@/lib/schedule/schedule";
import { duration, hhmm, toWall } from "@/lib/schedule/time";
import { STATUS_LABEL, type Entry } from "@/lib/schedule/types";
import { entryTone, KIND_ICON, STATUS_META } from "./parts";
import { issueMap, type ViewProps } from "./views";

type Lanes = "venue" | "team" | "category" | "track";
type Timed = Entry & { dayId: string; start: number; end: number };
interface Lane {
  id: string;
  name: string;
  rows: Timed[][];
}
interface Drag {
  id: string;
  lane: string;
  mode: "move" | "resize";
  x: number;
  start: number;
  end: number;
  /** Prévia enquanto arrasta. */
  to: { start: number; end: number; lane: string };
}

const SNAP = 5;
const ROW = 40;
const ZOOMS = [0.9, 1.5, 2.5, 4, 7];
const NONE = "none";

/** Empilha o que se sobrepõe em linhas separadas da mesma faixa. */
function stack(list: Timed[]): Timed[][] {
  const rows: Timed[][] = [];
  for (const e of [...list].sort(byTime)) {
    const row = rows.find((r) => r.at(-1)!.end <= e.start);
    if (row) row.push(e);
    else rows.push([e]);
  }
  return rows.length ? rows : [[]];
}

/**
 * Linha do tempo do dia: uma faixa por local, equipe, categoria ou cronograma.
 * Com mouse ou caneta, arrastar muda o horário e o local (ou a equipe); a borda direita muda
 * a duração. No teclado, Alt + setas. No toque, tocar abre a edição (arrastar
 * com o dedo é rolagem).
 */
export function TimelineView({ store, day, entries, canEdit, onOpen, onAdd }: ViewProps) {
  const [by, setBy] = useState<Lanes>("venue");
  const [zoom, setZoom] = useState(2);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const issues = useMemo(() => issueMap(store.issues), [store.issues]);
  const px = ZOOMS[zoom];

  const list = useMemo(() => entries.filter((e): e is Timed => timed(e) && e.dayId === day?.id), [entries, day?.id]);
  const breaks = list.filter((e) => e.type === "break" && e.status !== "cancelled");
  const general = breaks.filter((b) => b.scope?.mode !== "some");

  const lanes: Lane[] = useMemo(() => {
    const groups = new Map<string, { name: string; items: Timed[] }>();
    const add = (id: string, name: string, e?: Timed) => {
      const g = groups.get(id) ?? { name, items: [] };
      if (e) g.items.push(e);
      groups.set(id, g);
    };
    // Por local, mostra também os vazios: é neles que cabe mais programação.
    if (by === "venue") for (const v of store.venues) add(v.id, v.name);
    if (by === "team") for (const t of store.data.state.teams) add(t.id, t.name);
    const rest: Timed[] = [];
    for (const e of list) {
      if (e.type === "block" || (e.type === "break" && e.scope?.mode !== "some")) continue;
      if (by === "venue") {
        const places = e.type === "break" ? [...new Set([...e.venues, ...(e.scope?.venues ?? [])])] : e.venues;
        if (!places.length) rest.push(e);
        for (const v of places) add(v, store.venueName.get(v) ?? "Local removido", e);
      } else if (by === "team") {
        if (!e.teamIds.length) rest.push(e);
        for (const t of e.teamIds) add(t, store.teamName.get(t) ?? "Equipe removida", e);
      } else if (by === "category") {
        if (e.category) add(e.category, e.category, e);
        else rest.push(e);
      } else add(e.trackId, store.data.state.config.tracks.find((t) => t.id === e.trackId)?.name ?? "Outros", e);
    }
    const out = [...groups].map(([id, g]) => ({ id, name: g.name, rows: stack(g.items) }));
    if (by !== "venue") out.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
    if (rest.length) out.push({ id: NONE, name: { venue: "Sem local", team: "Todas as equipes", category: "Sem categoria", track: "Outros" }[by], rows: stack(rest) });
    const blocks = list.filter((e) => e.type === "block");
    if (blocks.length) out.unshift({ id: "blocks", name: "Blocos", rows: stack(blocks) });
    if (general.length) out.unshift({ id: "breaks", name: "Pausas gerais", rows: stack(general) });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, by, store.venues, store.venueName, store.teamName, store.data.state.config.tracks, store.data.state.teams]);

  const from = day ? Math.floor(Math.min(day.open, ...list.map((e) => e.start)) / 60) * 60 : 0;
  const to = day ? Math.min(1440, Math.ceil(Math.max(day.close, ...list.map((e) => e.end)) / 60) * 60) : 60;
  const wall = toWall(store.now, store.data.state.config.timezone);
  const nowMin = day && wall.date === day.date && wall.min >= from && wall.min <= to ? wall.min : null;

  // Abre já no horário atual (ou no começo das atividades).
  useEffect(() => {
    const el = scroller.current;
    if (!el || !day) return;
    el.scrollLeft = Math.max(0, ((nowMin ?? day.start) - from) * px - 80);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day?.id, px]);

  if (!day) return <ToolEmpty title="Escolha um dia do evento" description="A linha do tempo mostra um dia por vez." />;

  const commit = async (e: Timed, next: { start: number; end: number }, lane: { from: string; to: string }) => {
    const venue = by === "venue" && lane.from !== lane.to ? { from: lane.from === NONE ? null : lane.from, to: lane.to === NONE ? null : lane.to } : undefined;
    const team = by === "team" && lane.from !== lane.to ? { from: lane.from === NONE ? null : lane.from, to: lane.to === NONE ? null : lane.to } : undefined;
    if (next.start === e.start && next.end === e.end && !venue && !team) return;
    const ok = await store.edit({ op: "move", id: e.id, dayId: day.id, ...next, venue, team });
    setSaid(ok ? `${e.title}: ${hhmm(next.start)} a ${hhmm(next.end)}${venue ? `, ${venue.to ? store.venueName.get(venue.to) : "sem local"}` : ""}${team ? `, ${team.to ? store.teamName.get(team.to) : "todas as equipes"}` : ""}.` : `${e.title} não foi alterada.`);
  };
  // Trocar de faixa muda o local ou a equipe; nas outras visões só o horário muda.
  const swappable = by === "venue" || by === "team";
  const movable = (id: string) => id !== "blocks" && id !== "breaks";

  const onDown = (ev: React.PointerEvent, e: Timed, lane: string, mode: Drag["mode"]) => {
    if (!canEdit || ev.button !== 0 || ev.pointerType === "touch" || store.busy) return;
    ev.stopPropagation();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    setDrag({ id: e.id, lane, mode, x: ev.clientX, start: e.start, end: e.end, to: { start: e.start, end: e.end, lane } });
  };
  const onMove = (ev: React.PointerEvent) => {
    if (!drag) return;
    const d = Math.round((ev.clientX - drag.x) / px / SNAP) * SNAP;
    let { start, end } = drag;
    let lane = drag.lane;
    if (drag.mode === "resize") end = Math.min(1440, Math.max(start + SNAP, end + d));
    else {
      const shift = Math.max(-start, Math.min(1440 - end, d));
      start += shift;
      end += shift;
      if (swappable && movable(drag.lane)) {
        const hit = Array.from(lanesRef.current?.querySelectorAll<HTMLElement>("[data-lane]") ?? []).find((el) => {
          const r = el.getBoundingClientRect();
          return ev.clientY >= r.top && ev.clientY < r.bottom;
        });
        if (hit && movable(hit.dataset.lane!)) lane = hit.dataset.lane!;
      }
    }
    if (start !== drag.to.start || end !== drag.to.end || lane !== drag.to.lane) setDrag({ ...drag, to: { start, end, lane } });
  };
  const onUp = async (e: Timed) => {
    if (!drag) return;
    const d = drag;
    const moved = d.to.start !== e.start || d.to.end !== e.end || d.to.lane !== d.lane;
    if (!moved) {
      setDrag(null);
      return onOpen(e);
    }
    // Mantém a prévia no lugar até o servidor responder.
    await commit(e, { start: d.to.start, end: d.to.end }, { from: d.lane, to: d.to.lane });
    setDrag(null);
  };
  const onKey = (ev: React.KeyboardEvent, e: Timed, lane: string) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      return onOpen(e);
    }
    if (ev.key === "Escape" && drag) return setDrag(null);
    if (!canEdit || !ev.altKey || store.busy) return;
    const h = ev.key === "ArrowRight" ? SNAP : ev.key === "ArrowLeft" ? -SNAP : 0;
    if (h) {
      ev.preventDefault();
      const next = ev.shiftKey ? { start: e.start, end: e.end + h } : { start: e.start + h, end: e.end + h };
      if (next.start >= 0 && next.end <= 1440 && next.end > next.start) void commit(e, next, { from: lane, to: lane });
      return;
    }
    const v = ev.key === "ArrowDown" ? 1 : ev.key === "ArrowUp" ? -1 : 0;
    if (v && swappable && movable(lane)) {
      ev.preventDefault();
      const ids = lanes.map((l) => l.id).filter(movable);
      const target = ids[ids.indexOf(lane) + v];
      if (target) void commit(e, { start: e.start, end: e.end }, { from: lane, to: target });
    }
  };

  const width = (to - from) * px;
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  const dragged = drag && list.find((e) => e.id === drag.id);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-44">
          <ToolSelect aria-label="Uma faixa por" value={by} onChange={(e) => setBy(e.target.value as Lanes)}>
            <option value="venue">Faixas por local</option>
            <option value="team">Faixas por equipe</option>
            <option value="category">Faixas por categoria</option>
            <option value="track">Faixas por cronograma</option>
          </ToolSelect>
        </span>
        <IconButton label="Diminuir" icon={<ZoomOut />} disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} />
        <IconButton label="Aumentar" icon={<ZoomIn />} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)} />
        {canEdit && (
          <p id="sched-help" className="hidden text-xs text-base-content/60 md:block">
            Arraste para mudar o horário{by === "venue" ? " e o local" : by === "team" ? " e a equipe" : ""}. Teclado: Alt + setas; com Shift, muda a duração.
          </p>
        )}
      </div>
      <p className="sr-only" role="status">
        {said}
      </p>

      <div ref={scroller} className="overflow-x-auto rounded-lg border border-base-300 bg-base-100" tabIndex={0} role="region" aria-label="Linha do tempo do dia">
        <div className="relative" style={{ width: `calc(9rem + ${width}px)` }}>
          <div className="sticky top-0 z-20 flex h-7 border-b border-base-300 bg-base-200">
            <div className="sticky left-0 z-10 w-36 shrink-0 border-r border-base-300 bg-base-200" />
            <div className="relative" style={{ width }} aria-hidden>
              {hours.map((h) => (
                <span key={h} className="absolute top-1.5 font-mono text-[11px] text-base-content/70" style={{ left: (h - from) * px + 4 }}>
                  {h < to && hhmm(h)}
                </span>
              ))}
            </div>
          </div>

          <div ref={lanesRef} className="relative">
            {/* Fundo: fora do funcionamento, pausas gerais e o agora. */}
            <div className="pointer-events-none absolute inset-y-0 left-36 z-[1]" style={{ width }} aria-hidden>
              {day.open > from && <span className="sched-closed absolute inset-y-0 left-0" style={{ width: (day.open - from) * px }} />}
              {day.close < to && <span className="sched-closed absolute inset-y-0" style={{ left: (day.close - from) * px, right: 0 }} />}
              {general.map((b) => (
                <span key={b.id} className="sched-pause-band absolute inset-y-0 border-x border-dashed border-base-content/30" style={{ left: (b.start - from) * px, width: (b.end - b.start) * px }} />
              ))}
              {nowMin !== null && <span className="absolute inset-y-0 z-10 w-0.5 bg-primary" style={{ left: (nowMin - from) * px }} />}
            </div>

            {lanes.map((lane) => (
              <div key={lane.id} data-lane={lane.id} className={cn("flex border-b border-base-300 last:border-0", drag?.to.lane === lane.id && drag.lane !== lane.id && "bg-primary/10")}>
                <div className="sticky left-0 z-10 flex w-36 shrink-0 items-center border-r border-base-300 bg-base-100 px-2.5 py-1 text-xs font-semibold">
                  <span className="line-clamp-2">{lane.name}</span>
                </div>
                <div
                  className="sched-grid relative"
                  style={{ width, height: lane.rows.length * ROW + 6, ["--hour" as string]: `${60 * px}px` }}
                  onDoubleClick={(ev) => {
                    if (!canEdit || !movable(lane.id) || ev.target !== ev.currentTarget) return;
                    const at = from + Math.floor((ev.clientX - ev.currentTarget.getBoundingClientRect().left) / px / 15) * 15;
                    onAdd(day.id, at, null, by === "venue" && lane.id !== NONE ? lane.id : undefined);
                  }}
                >
                  {lane.rows.map((row, r) =>
                    row.map((e) => {
                      const mine = drag?.id === e.id;
                      const start = mine ? drag.to.start : e.start;
                      const end = mine ? drag.to.end : e.end;
                      const shown = store.status.get(e.id) ?? "scheduled";
                      const bad = issues.get(e.id);
                      const Icon = KIND_ICON[e.kind];
                      const StatusIcon = STATUS_META[shown].icon;
                      const w = Math.max(6, (end - start) * px - 2);
                      return (
                        <div
                          key={e.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`${e.title}, ${range(e)}, ${duration(e.end - e.start)}, ${lane.name}. ${STATUS_LABEL[shown]}.${bad ? ` Conflito: ${bad.map((i) => i.message).join(" ")}` : ""}`}
                          aria-describedby={canEdit ? "sched-help" : undefined}
                          title={`${e.title}\n${range(e)}${bad ? `\n${bad.map((i) => i.message).join("\n")}` : ""}`}
                          onPointerDown={(ev) => onDown(ev, e, lane.id, "move")}
                          onPointerMove={onMove}
                          onPointerUp={() => void onUp(e)}
                          onPointerCancel={() => setDrag(null)}
                          onClick={() => !canEdit && onOpen(e)}
                          onClickCapture={(ev) => {
                            // Mouse e caneta abrem no pointerup. Toque e leitor de tela chegam só como clique.
                            const via = (ev.nativeEvent as PointerEvent).pointerType;
                            if (canEdit && via !== "mouse" && via !== "pen") onOpen(e);
                          }}
                          onKeyDown={(ev) => onKey(ev, e, lane.id)}
                          className={cn(
                            "absolute z-[2] flex select-none flex-col justify-center overflow-hidden rounded-md border px-1.5 text-[11px] leading-tight focus-visible:z-10",
                            entryTone(e),
                            canEdit && "cursor-grab active:cursor-grabbing",
                            bad?.some((i) => i.severity === "block") && "border-2 border-error",
                            shown === "running" && "ring-2 ring-success",
                            (shown === "done" || shown === "cancelled") && "opacity-60",
                            shown === "cancelled" && "line-through",
                            mine && "z-20 opacity-90 shadow-lg",
                          )}
                          style={{ left: (start - from) * px + 1, width: w, top: r * ROW + 4, height: ROW - 4 }}
                        >
                          {w > 26 && (
                            <span className="flex items-center gap-1 font-semibold">
                              <Icon size={11} className="shrink-0" aria-hidden />
                              <span className="truncate">{e.source === "session" ? (store.teamName.get(e.teamIds[0]) ?? e.title) : e.title}</span>
                            </span>
                          )}
                          {w > 64 && (
                            <span className="flex items-center gap-1 truncate font-mono text-[10px] opacity-80">
                              {shown !== "scheduled" && <StatusIcon size={10} className="shrink-0" aria-hidden />}
                              {hhmm(start)}–{hhmm(end)}
                            </span>
                          )}
                          {canEdit && w > 18 && <span aria-hidden onPointerDown={(ev) => onDown(ev, e, lane.id, "resize")} className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize hover:bg-base-content/25" />}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>
            ))}
            {!lanes.length && <p className="px-4 py-10 text-center text-base-content/60">Nada marcado neste dia.</p>}
          </div>
        </div>
      </div>
      {drag && dragged && (
        <p className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md bg-base-content px-3 py-1.5 font-mono text-xs text-base-100 shadow-lg">
          {hhmm(drag.to.start)}–{hhmm(drag.to.end)} · {duration(drag.to.end - drag.to.start)}
          {drag.to.lane !== drag.lane && ` · ${lanes.find((l) => l.id === drag.to.lane)?.name}`}
        </p>
      )}
    </div>
  );
}
