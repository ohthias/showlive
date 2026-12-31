"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Map as MapIcon, MousePointer2, PencilLine, Plus, Redo2, RotateCw, Spline, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { saveMap } from "@/app/actions/ops";
import { useHistory } from "@/components/creator/useHistory";
import { cornerBtn, EmptyState, Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import {
  addItem,
  addPits,
  ARENA_ART,
  fit,
  freeSpot,
  layerOf,
  MAP_ARTS,
  MAP_GROUPS,
  MAP_KINDS,
  MAP_LIMITS,
  mapId,
  newFloor,
  resize,
  starterMap,
  type MapConfig,
  type MapFloor,
  type MapItem,
  type MapKind,
} from "@/lib/venue/map";
import { half, inside, pathOf, rebox, simplify, toShape, type Point } from "@/lib/venue/shape";
import { WALLED } from "./art";
import { MapThumb, MapView } from "./MapView";

interface Props {
  eventId: string;
  format: string;
  saved: MapConfig | null;
  isPublic: boolean;
  version: number;
  venues: { id: string; name: string; kind: string }[];
  teams: { id: string; name: string }[];
  /** A página do evento está no ar? A planta aparece dentro dela. */
  pageOn: boolean;
}
type Tool = "select" | "points" | "free" | "wall";
const TOOLS: { id: Tool; label: string; icon: typeof Spline; hint: string }[] = [
  { id: "select", label: "Selecionar", icon: MousePointer2, hint: "Arraste para mover. As setas movem a peça escolhida; Shift e as setas mudam o tamanho." },
  { id: "points", label: "Área por pontos", icon: Spline, hint: "Toque em cada canto. Para fechar, toque no primeiro ponto ou em Concluir." },
  { id: "free", label: "Área à mão livre", icon: PencilLine, hint: "Segure e contorne a área. Ao soltar, ela fecha sozinha e dá para ajustar os vértices." },
  { id: "wall", label: "Parede", icon: Spline, hint: "Toque nos cantos da parede e depois em Concluir." },
];
/** Quem está dentro de uma área vai junto quando ela é arrastada. */
const within = (z: MapItem, i: MapItem) => {
  const c: Point = [i.x + i.w / 2 - z.x, i.y + i.h / 2 - z.y];
  return i.id !== z.id && i.w * i.h < z.w * z.h && (z.points ? inside(c, z.points) : c[0] >= 0 && c[1] >= 0 && c[0] <= z.w && c[1] <= z.h);
};

export function MapEditor({ eventId, format, saved, isPublic, version: v0, venues, teams, pageOn }: Props) {
  const h = useHistory<MapConfig>(saved ?? { floors: [] });
  const map = h.now;
  const [base, setBase] = useState(saved ?? { floors: [] });
  const [pub, setPub] = useState(isPublic);
  const [basePub, setBasePub] = useState(isPublic);
  const [version, setVersion] = useState(v0);
  const [floorId, setFloorId] = useState(saved?.floors[0]?.id ?? "");
  const [sel, setSel] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<Tool>("select");
  const [draft, setDraft] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [together, setTogether] = useState(true);
  const [pending, start] = useTransition();
  const svg = useRef<SVGSVGElement>(null);
  const { addToast } = useToast();
  const confirm = useConfirm();
  const router = useRouter();

  const floor = map.floors.find((f) => f.id === floorId) ?? map.floors[0];
  const item = floor?.items.find((i) => i.id === sel) ?? null;
  const total = map.floors.reduce((n, f) => n + f.items.length, 0);
  const dirty = pub !== basePub || JSON.stringify(map) !== JSON.stringify(base);

  useEffect(() => {
    if (!dirty) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [dirty]);

  const setFloor = useCallback(
    (id: string, fn: (f: MapFloor) => MapFloor, tag: string) => h.set((m) => ({ floors: m.floors.map((f) => (f.id === id ? fn(f) : f)) }), tag),
    [h.set],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (id: string, fn: (i: MapItem, f: MapFloor) => MapItem, tag: string) =>
    floor && setFloor(floor.id, (f) => ({ ...f, items: f.items.map((i) => (i.id === id ? fn(i, f) : i)) }), tag);
  const patch = (id: string, p: Partial<MapItem>, tag = `campo:${id}:${Object.keys(p)}`) => change(id, (i, f) => fit({ ...i, ...p }, f), tag);
  const size = (i: MapItem, w: number, hh: number, tag: string) => change(i.id, (x, f) => resize(x, Math.min(w, f.w - x.x), Math.min(hh, f.h - x.y), f), tag);

  const push = (kind: MapKind, over: Partial<MapItem> = {}) => {
    if (!floor) return;
    if (total >= MAP_LIMITS.items) return addToast(`Limite de ${MAP_LIMITS.items} peças na planta.`, "warning");
    const next = addItem(floor, { kind, ...(kind === "arena" ? { art: ARENA_ART[format] ?? "fll" } : {}), ...over });
    setFloor(floor.id, () => next, `add:${mapId()}`);
    setSel(next.items.at(-1)!.id);
  };
  const remove = (id: string) => {
    if (floor) setFloor(floor.id, (f) => ({ ...f, items: f.items.filter((x) => x.id !== id) }), `del:${id}`);
    setSel(null);
  };

  /* ------------------------------------------------------- ponteiro */

  /** Ponto da planta sob o ponteiro, em células. */
  const spot = (e: { clientX: number; clientY: number }, snap = true): Point => {
    const b = svg.current!.getBoundingClientRect();
    const x = Math.min(floor!.w, Math.max(0, ((e.clientX - b.left) / b.width) * floor!.w));
    const y = Math.min(floor!.h, Math.max(0, ((e.clientY - b.top) / b.height) * floor!.h));
    return snap ? [half(x), half(y)] : [x, y];
  };
  const cellPx = () => svg.current!.getBoundingClientRect().width / floor!.w;
  /** Acompanha o ponteiro até soltar. `move` recebe o deslocamento em meias células. */
  const track = (e: React.PointerEvent, move: (dx: number, dy: number) => void, end?: () => void) => {
    const el = e.currentTarget as Element;
    const from = spot(e, false);
    el.setPointerCapture(e.pointerId);
    let last = "";
    const on = (ev: Event) => {
      const p = spot(ev as PointerEvent, false);
      const [dx, dy] = [half(p[0] - from[0]), half(p[1] - from[1])];
      if (`${dx},${dy}` === last || (!last && !dx && !dy)) return;
      last = `${dx},${dy}`;
      move(dx, dy);
    };
    const up = () => {
      el.removeEventListener("pointermove", on);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (last) end?.();
    };
    el.addEventListener("pointermove", on);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const dragItem = (e: React.PointerEvent, i: MapItem) => {
    // No toque, o primeiro contato escolhe; só a peça já escolhida é arrastada, para a página continuar rolando.
    if (e.button !== 0 || !floor || (e.pointerType !== "mouse" && sel !== i.id)) return;
    setSel(i.id);
    const group = i.kind === "zone" && together ? [i, ...floor.items.filter((x) => within(i, x))] : [i];
    // O conjunto para na borda como uma peça só.
    const lim = {
      l: Math.min(...group.map((g) => g.x)),
      t: Math.min(...group.map((g) => g.y)),
      r: Math.max(...group.map((g) => g.x + g.w)),
      b: Math.max(...group.map((g) => g.y + g.h)),
    };
    const start = new Map(group.map((g) => [g.id, g]));
    const tag = `gesto:${mapId()}`;
    track(e, (dx, dy) => {
      const mx = Math.max(-lim.l, Math.min(floor.w - lim.r, dx));
      const my = Math.max(-lim.t, Math.min(floor.h - lim.b, dy));
      setFloor(
        floor.id,
        (f) => ({ ...f, items: f.items.map((x) => (start.has(x.id) ? { ...x, x: start.get(x.id)!.x + mx, y: start.get(x.id)!.y + my } : x)) }),
        tag,
      );
    });
  };
  const keys = (e: React.KeyboardEvent, i: MapItem) => {
    const d = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
    if (d) {
      e.preventDefault();
      setSel(i.id);
      if (e.shiftKey) size(i, i.w + d[0], i.h + d[1], `tecla:${i.id}`);
      else patch(i.id, { x: i.x + d[0], y: i.y + d[1] }, `tecla:${i.id}`);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(i.id);
    }
  };

  /* ------------------------------------------------------- contorno */

  const absolute = (i: MapItem): Point[] => (i.points ?? []).map(([a, b]) => [a + i.x, b + i.y]);
  const setPoints = (i: MapItem, pts: Point[], tag: string, clean = false) => {
    const s = clean ? toShape(pts, i.kind === "line") : rebox(pts);
    if (s) change(i.id, (x) => ({ ...x, ...s }), tag);
  };
  const least = (i: MapItem) => (i.kind === "line" ? 2 : 3);
  const dropPoint = (i: MapItem, n: number) => {
    if (i.points!.length <= least(i))
      return addToast(i.kind === "line" ? "Uma parede precisa de dois pontos." : "Uma área precisa de três vértices.", "warning", 2500);
    setPoints(
      i,
      absolute(i).filter((_, k) => k !== n),
      `vert:${mapId()}`,
      true,
    );
  };
  const dragPoint = (e: React.PointerEvent, i: MapItem, n: number, insert: boolean) => {
    if (e.button !== 0 || !floor) return;
    e.stopPropagation();
    const pts = absolute(i);
    const from = insert ? ([half((pts[n][0] + pts[(n + 1) % pts.length][0]) / 2), half((pts[n][1] + pts[(n + 1) % pts.length][1]) / 2)] as Point) : pts[n];
    const with_ = insert ? [...pts.slice(0, n + 1), from, ...pts.slice(n + 1)] : pts;
    const k = insert ? n + 1 : n;
    const tag = `gesto:${mapId()}`;
    let now = with_;
    track(
      e,
      (dx, dy) => {
        now = with_.map((p, m) => (m === k ? [Math.min(floor.w, Math.max(0, from[0] + dx)), Math.min(floor.h, Math.max(0, from[1] + dy))] : p) as Point);
        setPoints(i, now, tag);
      },
      () => {
        // Vértice largado em cima do vizinho some; contorno que virou nada volta ao que era.
        const done = toShape(now, i.kind === "line");
        setPoints(i, done ? now : pts, tag, true);
      },
    );
  };

  /* ------------------------------------------------------- desenho */

  const pick = (t: Tool) => {
    setTool(t);
    setDraft([]);
    setCursor(null);
    if (t !== "select") setSel(null);
  };
  const finish = (pts = draft) => {
    const wall = tool === "wall";
    const s = toShape(tool === "free" ? simplify([...pts, pts[0]], Math.max(0.5, floor!.w / 90)) : pts, wall);
    if (!s) return addToast(wall ? "Marque pelo menos dois pontos." : "Marque uma área maior, com pelo menos três cantos.", "warning", 3500);
    if (s.points.length > MAP_LIMITS.points) return addToast("Contorno com vértices demais. Desenhe com menos curvas.", "warning");
    push(wall ? "line" : "zone", { ...s, ...(wall ? {} : { label: "Nova área" }), ...(tool === "free" ? { soft: true } : {}) });
    setTool("select");
    setDraft([]);
    setCursor(null);
  };
  const drawing: React.SVGProps<SVGSVGElement> | undefined =
    tool === "select"
      ? undefined
      : tool === "free"
        ? {
            onPointerDown: (e) => {
              if (e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraft([spot(e, false)]);
            },
            onPointerMove: (e) => {
              if (!draft.length || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const p = spot(e, false);
              setDraft((d) => (d.length && Math.hypot(p[0] - d.at(-1)![0], p[1] - d.at(-1)![1]) > 0.25 ? [...d, p] : d));
            },
            onPointerUp: () => (draft.length > 4 ? finish() : setDraft([])),
            onPointerCancel: () => setDraft([]),
          }
        : {
            onPointerDown: (e) => {
              if (e.button !== 0) return;
              const p = spot(e);
              const near = (q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]) * cellPx() < 14;
              if (tool === "points" && draft.length > 2 && near(draft[0])) return finish();
              // Segundo clique no mesmo lugar termina.
              if (draft.length && near(draft.at(-1)!)) return draft.length >= (tool === "wall" ? 2 : 3) ? finish() : undefined;
              setDraft([...draft, p]);
            },
            onPointerMove: (e) => setCursor(spot(e)),
            onPointerLeave: () => setCursor(null),
          };
  useEffect(() => {
    if (tool === "select") return;
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") pick("select");
      else if (e.key === "Enter" && draft.length > 1) {
        e.preventDefault();
        finish();
      } else if (e.key === "Backspace" && draft.length) {
        e.preventDefault();
        setDraft((d) => d.slice(0, -1));
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const overlay = (px: number) => {
    if (tool !== "select") {
      if (!draft.length) return null;
      const pts = cursor && tool !== "free" ? [...draft, cursor] : draft;
      return (
        <g pointerEvents="none">
          <path
            d={pathOf(pts, { open: true })}
            fill={tool === "wall" || pts.length < 3 ? "none" : "color-mix(in oklab, var(--color-primary) 16%, transparent)"}
            stroke="var(--color-primary)"
            strokeWidth={3 / px}
            strokeLinejoin="round"
          />
          {tool !== "free" &&
            draft.map((p, n) => (
              <circle
                key={n}
                cx={p[0]}
                cy={p[1]}
                r={(n ? 4 : 7) / px}
                fill={n ? "var(--color-primary)" : "var(--m-paper)"}
                stroke="var(--color-primary)"
                strokeWidth={2.5 / px}
              />
            ))}
        </g>
      );
    }
    if (!item) return null;
    if (!item.points)
      return (
        <g
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const tag = `gesto:${mapId()}`;
            track(e, (dx, dy) => size(item, item.w + dx, item.h + dy, tag));
          }}
          style={{ cursor: "nwse-resize", touchAction: "none" }}
        >
          <circle cx={item.x + item.w} cy={item.y + item.h} r={18 / px} fill="transparent" />
          <rect
            x={item.x + item.w - 6 / px}
            y={item.y + item.h - 6 / px}
            width={12 / px}
            height={12 / px}
            fill="var(--m-paper)"
            stroke="var(--color-primary)"
            strokeWidth={2.5 / px}
          />
        </g>
      );
    const pts = absolute(item);
    const open = item.kind === "line";
    return (
      <g style={{ touchAction: "none" }}>
        {pts.length < MAP_LIMITS.points &&
          pts.map((p, n) => {
            const q = pts[(n + 1) % pts.length];
            if ((open && n === pts.length - 1) || Math.hypot(q[0] - p[0], q[1] - p[1]) * px < 44) return null;
            const [x, y] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
            return (
              <g key={`m${n}`} style={{ cursor: "copy" }} onPointerDown={(e) => dragPoint(e, item, n, true)}>
                <circle cx={x} cy={y} r={14 / px} fill="transparent" />
                <circle cx={x} cy={y} r={4 / px} fill="var(--color-primary)" stroke="var(--m-paper)" strokeWidth={1.5 / px} />
              </g>
            );
          })}
        {pts.map((p, n) => (
          <g
            key={n}
            role="button"
            tabIndex={0}
            aria-label={`Vértice ${n + 1} de ${pts.length}. Setas movem, Delete apaga.`}
            className="vm-item"
            style={{ cursor: "move" }}
            onPointerDown={(e) => dragPoint(e, item, n, false)}
            onDoubleClick={() => dropPoint(item, n)}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
              if (d) {
                e.preventDefault();
                setPoints(
                  item,
                  pts.map((q, k) => (k === n ? [Math.min(floor!.w, Math.max(0, q[0] + d[0])), Math.min(floor!.h, Math.max(0, q[1] + d[1]))] : q) as Point),
                  `vert:${item.id}`,
                );
              } else if (e.key === "Delete" || e.key === "Backspace") {
                e.preventDefault();
                dropPoint(item, n);
              }
            }}
          >
            <circle cx={p[0]} cy={p[1]} r={16 / px} fill="transparent" />
            <circle className="vm-focus" cx={p[0]} cy={p[1]} r={11 / px} fill="none" stroke="var(--color-primary)" strokeWidth={2.5 / px} />
            <circle cx={p[0]} cy={p[1]} r={6.5 / px} fill="var(--m-paper)" stroke="var(--color-primary)" strokeWidth={2.5 / px} />
          </g>
        ))}
      </g>
    );
  };

  /* ------------------------------------------------------- salvar */

  const save = () =>
    start(async () => {
      try {
        const r = await saveMap(eventId, map, pub, version);
        if (!r.ok) return addToast(r.error, "error", 7000);
        setBase(map);
        setBasePub(pub);
        setVersion(r.data.version);
        addToast(pub && pageOn ? "Planta salva. A página do evento já mostra esta versão." : "Planta salva.", "success");
        router.refresh();
      } catch {
        addToast("Sem conexão com o servidor. A planta continua aberta aqui, sem salvar.", "error", 7000);
      }
    });
  const begin = (m: MapConfig) => {
    h.set(m, `inicio:${mapId()}`);
    setFloorId(m.floors[0].id);
    setSel(null);
  };

  if (!floor)
    return (
      <EmptyState
        icon={<MapIcon size={22} />}
        title="Desenhe a planta do evento"
        text="Comece com um ginásio já montado, com as arenas, salas e equipes que o evento tem, e ajuste ao seu espaço. Ou contorne as áreas você mesmo."
      >
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" className={`btn btn-primary min-h-11 ${cornerBtn}`} onClick={() => begin(starterMap(venues, teams, format))}>
            Montar com os locais do evento
          </button>
          <button type="button" className="btn btn-outline min-h-11" onClick={() => begin({ floors: [newFloor()] })}>
            Começar em branco
          </button>
        </div>
      </EmptyState>
    );

  const input = "input input-bordered w-full";
  const noPit = teams.filter((t) => !map.floors.some((f) => f.items.some((i) => i.teamId === t.id)));
  const current = TOOLS.find((t) => t.id === tool)!;
  const arts = item && MAP_ARTS[item.kind];
  const walled = item ? (item.walls ?? WALLED.has(item.kind)) : false;
  const check = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span className="font-medium">{label}</span>
      <input type="checkbox" className="toggle toggle-sm toggle-primary" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );

  return (
    <div className="space-y-5">
      <Panel
        title="Planta do evento"
        action={
          <>
            <button type="button" className="btn btn-ghost btn-square" aria-label="Desfazer" disabled={!h.canUndo} onClick={h.undo}>
              <Undo2 size={18} />
            </button>
            <button type="button" className="btn btn-ghost btn-square" aria-label="Refazer" disabled={!h.canRedo} onClick={h.redo}>
              <Redo2 size={18} />
            </button>
            <button type="button" className={`btn min-h-11 ${dirty ? `btn-primary ${cornerBtn}` : "btn-outline"}`} disabled={!dirty || pending} onClick={save}>
              {dirty ? "Salvar planta" : "Tudo salvo"}
            </button>
          </>
        }
      >
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span className="text-sm">
            <span className="block font-medium">Mostrar na página do evento</span>
            <span className="block text-base-content/70">
              {pageOn ? "Quem abrir a página encontra os lugares e a própria equipe." : "A página do evento está fora do ar. "}
              {!pageOn && (
                <Link className="link font-semibold" href={`/hub/${eventId}/pagina`}>
                  Publicar a página
                </Link>
              )}
            </span>
          </span>
          <input type="checkbox" className="toggle toggle-primary" checked={pub} onChange={(e) => setPub(e.target.checked)} />
        </label>
      </Panel>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Ferramenta" className="flex flex-wrap gap-1">
              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={tool === t.id}
                  className={`btn btn-sm min-h-11 ${tool === t.id ? "btn-secondary" : "btn-ghost"}`}
                  onClick={() => pick(t.id)}
                >
                  {t.id !== "wall" && <t.icon size={16} aria-hidden />}
                  {t.id === "wall" && (
                    <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={3}>
                      <path d="M2 14V3h12v7" />
                    </svg>
                  )}
                  {t.label}
                </button>
              ))}
            </div>
            <span className="flex-1" />
            <button
              type="button"
              className="btn btn-ghost btn-square"
              aria-label="Diminuir"
              disabled={zoom <= 1}
              onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
            >
              <ZoomOut size={18} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-square"
              aria-label="Aumentar"
              disabled={zoom >= 5}
              onClick={() => setZoom((z) => Math.min(5, z + 0.5))}
            >
              <ZoomIn size={18} />
            </button>
          </div>
          <MapView
            floor={floor}
            zoom={zoom}
            selected={sel}
            grid
            svgRef={svg}
            onPick={(i) => setSel(i.id)}
            onItemPointerDown={dragItem}
            onItemKeyDown={keys}
            overlay={overlay}
            drawing={drawing}
          />
          <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-64 text-sm text-base-content/70">
              {item?.points && tool === "select"
                ? "Puxe um vértice para mudar o contorno, ou o ponto no meio de um lado para criar outro. Dois cliques num vértice apagam."
                : current.hint}
            </p>
            {tool !== "select" && (
              <div className="flex gap-2">
                {tool !== "free" && (
                  <button
                    type="button"
                    className={`btn btn-primary btn-sm min-h-11 ${cornerBtn}`}
                    disabled={draft.length < (tool === "wall" ? 2 : 3)}
                    onClick={() => finish()}
                  >
                    Concluir
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => pick("select")}>
                  Cancelar
                </button>
              </div>
            )}
          </div>
          <div role="group" aria-label="Andares" className="flex flex-wrap gap-2">
            {map.floors.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={f.id === floor.id}
                className={`btn btn-sm min-h-11 ${f.id === floor.id ? "btn-secondary" : "btn-outline"}`}
                onClick={() => {
                  setFloorId(f.id);
                  setSel(null);
                }}
              >
                {f.name}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-sm btn-ghost min-h-11"
              disabled={map.floors.length >= MAP_LIMITS.floors}
              onClick={() => {
                const f = newFloor(`Andar ${map.floors.length}`);
                h.set((m) => ({ floors: [...m.floors, f] }), `andar:${f.id}`);
                setFloorId(f.id);
                setSel(null);
              }}
            >
              <Plus size={15} aria-hidden /> Andar
            </button>
          </div>
        </div>

        <aside aria-label="Detalhes" className="min-w-0 xl:sticky xl:top-24 xl:row-span-2 xl:self-start">
          {item ? (
            <div className="space-y-3 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100 p-4 text-sm">
              <label className="block">
                <span className="font-medium">Nome</span>
                <input className={`${input} mt-1`} maxLength={40} value={item.label} onChange={(e) => patch(item.id, { label: e.target.value })} />
              </label>
              {item.kind !== "line" && (
                <label className="block">
                  <span className="font-medium">Tipo</span>
                  <select
                    className="select select-bordered mt-1 w-full"
                    value={item.kind}
                    onChange={(e) =>
                      patch(item.id, {
                        kind: e.target.value as MapKind,
                        art: undefined,
                        walls: undefined,
                        rot: undefined,
                        ...(item.label === MAP_KINDS[item.kind].label || item.label === "Nova área"
                          ? { label: MAP_KINDS[e.target.value as MapKind].label }
                          : {}),
                      })
                    }
                  >
                    {(Object.keys(MAP_KINDS) as MapKind[])
                      .filter((k) => k !== "line")
                      .map((k) => (
                        <option key={k} value={k}>
                          {MAP_KINDS[k].label}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {arts && (
                <fieldset>
                  <legend className="font-medium">{item.kind === "zone" ? "Piso" : "Desenho"}</legend>
                  <div className="mt-1 grid grid-cols-3 gap-1.5">
                    {Object.entries(arts).map(([k, label], n) => {
                      const on = (item.art ?? Object.keys(arts)[0]) === k;
                      return (
                        <label
                          key={k}
                          title={label}
                          className={`cursor-pointer rounded-md border-2 p-1 has-focus-visible:outline-2 has-focus-visible:outline-primary ${on ? "border-primary" : "border-base-300"}`}
                        >
                          <input type="radio" name="art" className="sr-only" checked={on} onChange={() => patch(item.id, { art: n ? k : undefined })} />
                          <MapThumb kind={item.kind} art={k} className="h-11 w-full" />
                          <span className="block text-center text-xs leading-tight">{label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              {item.kind === "pit" ? (
                <label className="block">
                  <span className="font-medium">Equipe</span>
                  <select
                    className="select select-bordered mt-1 w-full"
                    value={item.teamId ?? ""}
                    onChange={(e) => patch(item.id, { teamId: e.target.value || null, label: teams.find((t) => t.id === e.target.value)?.name ?? item.label })}
                  >
                    <option value="">Nenhuma em especial</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                item.kind !== "line" &&
                item.kind !== "door" && (
                  <label className="block">
                    <span className="font-medium">Local no cronograma</span>
                    <select
                      className="select select-bordered mt-1 w-full"
                      value={item.venueId ?? ""}
                      onChange={(e) => patch(item.id, { venueId: e.target.value || null })}
                    >
                      <option value="">Nenhum</option>
                      {venues.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs text-base-content/70">Ligada a um local, a peça mostra o que acontece nela agora.</span>
                  </label>
                )
              )}
              {item.kind !== "line" && (
                <label className="block">
                  <span className="font-medium">Como chegar ou observação</span>
                  <input
                    className={`${input} mt-1`}
                    maxLength={120}
                    value={item.note}
                    placeholder="Ex.: porta azul, ao lado da rampa"
                    onChange={(e) => patch(item.id, { note: e.target.value })}
                  />
                </label>
              )}
              <div>
                {item.kind !== "line" && item.kind !== "door" && item.kind !== "stairs" && (
                  <>
                    {check("Contorno livre", !!item.points, (v) =>
                      patch(
                        item.id,
                        v
                          ? {
                              points: [
                                [0, 0],
                                [item.w, 0],
                                [item.w, item.h],
                                [0, item.h],
                              ],
                              rot: undefined,
                            }
                          : { points: undefined, soft: undefined },
                        `forma:${mapId()}`,
                      ),
                    )}
                    {check("Com parede em volta", walled, (v) => patch(item.id, { walls: v }))}
                  </>
                )}
                {item.points && check("Cantos arredondados", !!item.soft, (v) => patch(item.id, { soft: v || undefined }))}
                {item.kind === "zone" && check("Levar junto o que está dentro", together, setTogether)}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ["x", "Coluna"],
                    ["y", "Linha"],
                    ["w", "Largura"],
                    ["h", "Altura"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="block">
                    <span className="block truncate text-xs">{label}</span>
                    <input
                      type="number"
                      step={0.5}
                      className="input input-bordered mt-1 w-full px-2"
                      key={`${item.id}${k}${item[k]}`}
                      defaultValue={item[k]}
                      onBlur={(e) => {
                        const n = Number(e.target.value);
                        if (e.target.value === "" || !Number.isFinite(n) || n === item[k]) return;
                        if (k === "w") size(item, n, item.h, `campo:${mapId()}`);
                        else if (k === "h") size(item, item.w, n, `campo:${mapId()}`);
                        else patch(item.id, { [k]: n });
                      }}
                    />
                  </label>
                ))}
              </div>
              <div className="flex gap-2">
                {!item.points && (
                  <button
                    type="button"
                    className="btn btn-outline btn-square"
                    aria-label="Girar"
                    title="Girar"
                    onClick={() =>
                      change(
                        item.id,
                        (i, f) => fit({ ...i, w: i.h, h: i.w, rot: (((i.rot ?? 0) + 90) % 360 || undefined) as MapItem["rot"] }, f),
                        `gira:${mapId()}`,
                      )
                    }
                  >
                    <RotateCw size={17} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline min-h-11 flex-1"
                  onClick={() =>
                    push(item.kind, {
                      ...item,
                      ...(layerOf(item.kind) === 1 ? freeSpot(floor, Math.ceil(item.w), Math.ceil(item.h)) : { x: item.x + 1, y: item.y + 1 }),
                      id: mapId(),
                      teamId: null,
                    })
                  }
                >
                  <Copy size={15} aria-hidden /> Duplicar
                </button>
                <button type="button" className="btn btn-ghost btn-square text-error" aria-label={`Apagar ${item.label}`} onClick={() => remove(item.id)}>
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100 p-4 text-sm">
              <label className="block">
                <span className="font-medium">Nome do andar</span>
                <input
                  className={`${input} mt-1`}
                  maxLength={40}
                  value={floor.name}
                  onChange={(e) => setFloor(floor.id, (f) => ({ ...f, name: e.target.value }), `nome:${floor.id}`)}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(["w", "h"] as const).map((k) => (
                  <label key={k} className="block">
                    <span className="font-medium">{k === "w" ? "Largura" : "Altura"}</span>
                    <input
                      type="number"
                      min={MAP_LIMITS.min}
                      max={MAP_LIMITS.max}
                      className={`${input} mt-1`}
                      defaultValue={floor[k]}
                      key={`${floor.id}${k}${floor[k]}`}
                      // Só ao sair do campo: digitar "4" de "40" não pode espremer as peças.
                      onBlur={(e) => {
                        const n = Math.min(MAP_LIMITS.max, Math.max(MAP_LIMITS.min, Math.round(Number(e.target.value)) || floor[k]));
                        if (n !== floor[k])
                          setFloor(floor.id, (f) => ({ ...f, [k]: n, items: f.items.map((i) => fit(i, { ...f, [k]: n })) }), `tam:${mapId()}`);
                      }}
                    />
                  </label>
                ))}
              </div>
              <p className="text-base-content/70">Cada quadrado vale cerca de meio metro. Toque numa peça para mudar o que ela é.</p>
              <button
                type="button"
                className="btn btn-ghost btn-sm min-h-11"
                onClick={async () => {
                  if (
                    total &&
                    (await confirm({
                      title: "Montar a planta de novo?",
                      message:
                        "A planta atual, com todos os andares, é trocada por um ginásio montado com os locais do evento. Dá para desfazer antes de sair da página.",
                      confirmLabel: "Montar de novo",
                      danger: true,
                    })) === false
                  )
                    return;
                  begin(starterMap(venues, teams, format));
                }}
              >
                Montar de novo com os locais do evento
              </button>
              {map.floors.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm min-h-11 text-error"
                  onClick={async () => {
                    if (
                      floor.items.length &&
                      (await confirm({
                        title: `Apagar ${floor.name}?`,
                        message: `As ${floor.items.length} peças deste andar saem junto.`,
                        confirmLabel: "Apagar andar",
                        danger: true,
                      })) === false
                    )
                      return;
                    h.set((m) => ({ floors: m.floors.filter((f) => f.id !== floor.id) }), `del:${floor.id}`);
                    setFloorId("");
                  }}
                >
                  <Trash2 size={15} aria-hidden /> Apagar andar
                </button>
              )}
            </div>
          )}
        </aside>

        <div className="min-w-0 space-y-3">
          {(Object.keys(MAP_GROUPS) as (keyof typeof MAP_GROUPS)[]).map((g) => (
            <section key={g} aria-label={`Adicionar: ${MAP_GROUPS[g]}`} className="pt-2">
              <h3 className="mb-2 font-bold">{MAP_GROUPS[g]}</h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
                {(Object.keys(MAP_KINDS) as MapKind[])
                  .filter((k) => MAP_KINDS[k].group === g)
                  .map((k) => (
                    <li key={k}>
                      <button
                        type="button"
                        aria-label={`Adicionar ${MAP_KINDS[k].label}`}
                        onClick={() => push(k)}
                        className="flex h-full w-full flex-col items-center justify-end gap-2 rounded-tl-xl rounded-br-xl border border-base-300 bg-base-100 p-3 text-center text-sm font-semibold leading-tight hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                      >
                        {k === "wall" ? (
                          <span aria-hidden className="grid h-16 w-20 place-items-center border-[3px] border-base-content/80 text-base-content/70">
                            ?
                          </span>
                        ) : (
                          <MapThumb kind={k} art={k === "arena" ? ARENA_ART[format] : undefined} className="h-16 w-full" />
                        )}
                        {MAP_KINDS[k].label}
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          {noPit.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-outline mt-2 min-h-11"
              onClick={() => setFloor(floor.id, (f) => addPits(f, noPit.slice(0, MAP_LIMITS.items - total)), `pits:${mapId()}`)}
            >
              Criar um pit para cada equipe sem pit ({noPit.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
