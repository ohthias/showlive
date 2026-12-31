"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Map as MapIcon, Plus, Redo2, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { saveMap } from "@/app/actions/ops";
import { useHistory } from "@/components/creator/useHistory";
import { cornerBtn, EmptyState, Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import {
  addItem,
  addPits,
  fit,
  freeSpot,
  MAP_KINDS,
  MAP_LIMITS,
  mapId,
  newFloor,
  overlaps,
  starterMap,
  type MapConfig,
  type MapFloor,
  type MapItem,
  type MapKind,
} from "@/lib/venue/map";
import { MAP_ICON, MapView } from "./MapView";

interface Props {
  eventId: string;
  saved: MapConfig | null;
  isPublic: boolean;
  version: number;
  venues: { id: string; name: string; kind: string }[];
  teams: { id: string; name: string }[];
  /** A página do evento está no ar? A planta aparece dentro dela. */
  pageOn: boolean;
}

export function MapEditor({ eventId, saved, isPublic, version: v0, venues, teams, pageOn }: Props) {
  const h = useHistory<MapConfig>(saved ?? { floors: [] });
  const map = h.now;
  const [base, setBase] = useState(saved ?? { floors: [] });
  const [pub, setPub] = useState(isPublic);
  const [basePub, setBasePub] = useState(isPublic);
  const [version, setVersion] = useState(v0);
  const [floorId, setFloorId] = useState(saved?.floors[0]?.id ?? "");
  const [sel, setSel] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pending, start] = useTransition();
  const canvas = useRef<HTMLDivElement>(null);
  const { addToast } = useToast();
  const confirm = useConfirm();
  const router = useRouter();

  const floor = map.floors.find((f) => f.id === floorId) ?? map.floors[0];
  const item = floor?.items.find((i) => i.id === sel) ?? null;
  const total = map.floors.reduce((n, f) => n + f.items.length, 0);
  const dirty = pub !== basePub || JSON.stringify(map) !== JSON.stringify(base);
  const clash = useMemo(() => {
    const ids = new Set<string>();
    for (const a of floor?.items ?? []) for (const b of floor!.items) if (a.id < b.id && overlaps(a, b)) ids.add(a.id).add(b.id);
    return ids;
  }, [floor]);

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
  const patch = (id: string, p: Partial<MapItem>, tag = `campo:${id}:${Object.keys(p)}`) =>
    floor && setFloor(floor.id, (f) => ({ ...f, items: f.items.map((i) => (i.id === id ? fit({ ...i, ...p }, f) : i)) }), tag);

  const add = (kind: MapKind, over: Partial<MapItem> = {}) => {
    if (!floor) return;
    if (total >= MAP_LIMITS.items) return addToast(`Limite de ${MAP_LIMITS.items} peças na planta.`, "warning");
    const next = addItem(floor, { kind, ...over });
    setFloor(floor.id, () => next, `add:${mapId()}`);
    setSel(next.items.at(-1)!.id);
  };

  /* Arrastar e redimensionar em células inteiras. */
  const drag = (e: React.PointerEvent, i: MapItem, mode: "move" | "size") => {
    if (e.button !== 0 || !canvas.current || !floor) return;
    e.stopPropagation();
    setSel(i.id);
    const box = canvas.current.getBoundingClientRect();
    const cell = { x: box.width / floor.w, y: box.height / floor.h };
    const from = { x: e.clientX, y: e.clientY };
    const tag = `gesto:${mapId()}`;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let last = "";
    const move = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - from.x) / cell.x);
      const dy = Math.round((ev.clientY - from.y) / cell.y);
      if (`${dx},${dy}` === last || (!last && !dx && !dy)) return;
      last = `${dx},${dy}`;
      patch(i.id, mode === "move" ? { x: i.x + dx, y: i.y + dy } : { w: Math.min(i.w + dx, floor.w - i.x), h: Math.min(i.h + dy, floor.h - i.y) }, tag);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const keys = (e: React.KeyboardEvent, i: MapItem) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      patch(i.id, e.shiftKey ? { w: i.w + d[0], h: i.h + d[1] } : { x: i.x + d[0], y: i.y + d[1] }, `tecla:${i.id}`);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(i.id);
    }
  };
  const remove = (id: string) => {
    if (floor) setFloor(floor.id, (f) => ({ ...f, items: f.items.filter((x) => x.id !== id) }), `del:${id}`);
    setSel(null);
  };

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

  if (!floor)
    return (
      <EmptyState
        icon={<MapIcon size={22} />}
        title="Desenhe a planta do evento"
        text="Equipes e famílias encontram arenas, pits, banheiros e salas pelo celular. Comece com o que o evento já tem cadastrado e arraste cada peça para o lugar."
      >
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            className={`btn btn-primary min-h-11 ${cornerBtn}`}
            onClick={() => {
              const m = starterMap(venues, teams);
              h.set(m, "inicio");
              setFloorId(m.floors[0].id);
            }}
          >
            Montar com os locais do evento
          </button>
          <button
            type="button"
            className="btn btn-outline min-h-11"
            onClick={() => {
              const f = newFloor();
              h.set({ floors: [f] }, "inicio");
              setFloorId(f.id);
            }}
          >
            Começar em branco
          </button>
        </div>
      </EmptyState>
    );

  const input = "input input-bordered w-full";
  const noPit = teams.filter((t) => !map.floors.some((f) => f.items.some((i) => i.teamId === t.id)));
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

      <div className="flex flex-wrap items-center gap-2">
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
          disabled={zoom >= 3}
          onClick={() => setZoom((z) => Math.min(3, z + 0.5))}
        >
          <ZoomIn size={18} />
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-3">
          <MapView
            floor={floor}
            zoom={zoom}
            selected={sel}
            grid
            canvasRef={canvas}
            onPick={(i) => setSel(i.id)}
            onItemPointerDown={(e, i) => drag(e, i, "move")}
            onItemKeyDown={keys}
          >
            {(i) =>
              sel === i.id && (
                // Puxador de tamanho: pelo teclado, Shift e as setas fazem o mesmo.
                <span
                  aria-hidden
                  onPointerDown={(e) => drag(e, i, "size")}
                  className="absolute bottom-0 right-0 size-5 cursor-nwse-resize touch-none rounded-tl-md bg-base-content"
                />
              )
            }
          </MapView>
          <p className="text-xs text-base-content/70">
            Arraste para mover e puxe o canto para mudar o tamanho. No teclado: setas movem, Shift e setas mudam o tamanho.
          </p>
          {clash.size > 0 && <p className="text-sm font-medium">{clash.size} peças se sobrepõem neste andar.</p>}
          <div>
            <h3 className="mb-2 font-bold">Adicionar</h3>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MAP_KINDS) as MapKind[]).map((k) => {
                const Icon = MAP_ICON[k];
                return (
                  <button key={k} type="button" className="btn btn-sm btn-outline min-h-11" onClick={() => add(k)}>
                    <Icon size={15} aria-hidden /> {MAP_KINDS[k].label}
                  </button>
                );
              })}
            </div>
            {noPit.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-ghost mt-2 min-h-11"
                onClick={() => setFloor(floor.id, (f) => addPits(f, noPit.slice(0, MAP_LIMITS.items - total)), `pits:${mapId()}`)}
              >
                <Plus size={15} aria-hidden /> Criar um pit para cada equipe sem pit ({noPit.length})
              </button>
            )}
          </div>
        </div>

        <aside aria-label="Detalhes" className="min-w-0">
          {item ? (
            <div className="space-y-3 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100 p-4">
              <label className="block text-sm">
                <span className="font-medium">Nome</span>
                <input className={`${input} mt-1`} maxLength={40} value={item.label} onChange={(e) => patch(item.id, { label: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="font-medium">Tipo</span>
                <select className="select select-bordered mt-1 w-full" value={item.kind} onChange={(e) => patch(item.id, { kind: e.target.value as MapKind })}>
                  {(Object.keys(MAP_KINDS) as MapKind[]).map((k) => (
                    <option key={k} value={k}>
                      {MAP_KINDS[k].label}
                    </option>
                  ))}
                </select>
              </label>
              {item.kind === "pit" ? (
                <label className="block text-sm">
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
                <label className="block text-sm">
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
              )}
              <label className="block text-sm">
                <span className="font-medium">Como chegar ou observação</span>
                <input
                  className={`${input} mt-1`}
                  maxLength={120}
                  value={item.note}
                  placeholder="Ex.: porta azul, ao lado da rampa"
                  onChange={(e) => patch(item.id, { note: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-4 gap-2 text-sm">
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
                      className="input input-bordered mt-1 w-full px-2"
                      value={item[k]}
                      onChange={(e) => e.target.value !== "" && patch(item.id, { [k]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm min-h-11 flex-1"
                  onClick={() => add(item.kind, { ...item, ...freeSpot(floor, item.w, item.h), id: mapId(), teamId: null })}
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
              <p className="text-base-content/70">Toque numa peça para mudar o nome, o tipo e o lugar.</p>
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
      </div>
    </div>
  );
}
