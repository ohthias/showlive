"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X, ZoomIn, ZoomOut } from "lucide-react";
import { MAP_KINDS, type MapConfig, type MapItem, type MapKind } from "@/lib/venue/map";
import { MapThumb, MapView } from "./MapView";

export interface Happening {
  now: string | null;
  next: string | null;
}

/** Planta para quem está no evento: procurar, filtrar e ver o que acontece em cada lugar. */
export function VenueMap({
  map,
  teams,
  happening,
  highlight,
}: {
  map: MapConfig;
  teams: Record<string, string>;
  happening?: (venueId: string) => Happening | null;
  highlight?: string | null;
}) {
  const [floorId, setFloorId] = useState(map.floors[0]?.id);
  const [picked, setPicked] = useState<string | null>(null);
  const [kind, setKind] = useState<MapKind | "">("");
  const [q, setQ] = useState("");
  const [zoom, setZoom] = useState(1);
  const all = useMemo(() => map.floors.flatMap((f) => f.items.map((i) => ({ i, f }))), [map]);
  const floor = map.floors.find((f) => f.id === floorId) ?? map.floors[0];
  // No celular a planta inteira fica miúda: já abre aproximada, e dá para arrastar.
  useEffect(() => {
    if (window.innerWidth < 640) setZoom(2);
  }, []);
  // Parede e porta ajudam a se situar, mas ninguém procura por elas.
  const kinds = (Object.keys(MAP_KINDS) as MapKind[]).filter((k) => k !== "line" && k !== "zone" && k !== "wall" && all.some((x) => x.i.kind === k));
  const term = q.trim().toLowerCase();
  const nameOf = (i: MapItem) => (i.teamId && teams[i.teamId]) || i.label;
  const match = (i: MapItem) =>
    (!kind || i.kind === kind) && (!term || `${nameOf(i)} ${i.label} ${i.note} ${MAP_KINDS[i.kind].label}`.toLowerCase().includes(term));
  const filtering = !!kind || !!term;
  const hits = filtering ? all.filter((x) => x.i.kind !== "line" && match(x.i)) : [];
  const sel = all.find((x) => x.i.id === picked) ?? all.find((x) => highlight && x.i.teamId === highlight && !picked) ?? null;
  const go = (id: string, f: string) => {
    setPicked(id);
    setFloorId(f);
  };
  const info = sel?.i.venueId ? happening?.(sel.i.venueId) : null;
  if (!floor) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-2 rounded-tl-lg rounded-br-lg border border-base-content/25 bg-base-100 px-3">
          <Search size={16} aria-hidden className="shrink-0 text-base-content/60" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Equipe, arena, banheiro"
            aria-label="Procurar na planta"
            className="h-11 w-full min-w-0 bg-transparent outline-none"
          />
        </label>
        <button
          type="button"
          className="btn btn-outline btn-square"
          aria-label="Diminuir a planta"
          disabled={zoom <= 1}
          onClick={() => setZoom((z) => Math.max(1, z - 1))}
        >
          <ZoomOut size={18} />
        </button>
        <button
          type="button"
          className="btn btn-outline btn-square"
          aria-label="Aumentar a planta"
          disabled={zoom >= 5}
          onClick={() => setZoom((z) => Math.min(5, z + 1))}
        >
          <ZoomIn size={18} />
        </button>
      </div>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-0.5" role="group" aria-label="Filtrar por tipo">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(kind === k ? "" : k)}
            className={`btn btn-sm min-h-11 shrink-0 ${kind === k ? "btn-secondary" : "btn-outline"}`}
          >
            {MAP_KINDS[k].label}
          </button>
        ))}
      </div>
      {map.floors.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Andar">
          {map.floors.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === floor.id}
              onClick={() => setFloorId(f.id)}
              className={`btn btn-sm min-h-11 ${f.id === floor.id ? "btn-secondary" : "btn-ghost"}`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <MapView
        floor={floor}
        zoom={zoom}
        selected={sel?.i.id}
        nameOf={nameOf}
        dimmed={filtering ? (i) => i.kind !== "line" && !match(i) : undefined}
        onPick={(i) => i.kind !== "line" && go(i.id, floor.id)}
      />
      {filtering && (
        <ul className="divide-y divide-base-300 border-y border-base-300" aria-label="Encontrados">
          {hits.slice(0, 12).map(({ i, f }) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => go(i.id, f.id)}
                className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left hover:text-primary"
              >
                <span className="min-w-0 break-words font-semibold">{nameOf(i)}</span>
                <span className="shrink-0 text-sm text-base-content/70">{map.floors.length > 1 ? f.name : MAP_KINDS[i.kind].label}</span>
              </button>
            </li>
          ))}
          {!hits.length && <li className="py-3 text-sm">Nada com esse nome na planta.</li>}
        </ul>
      )}
      <div aria-live="polite">
        {sel && (
          <div className="flex items-start gap-3 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100 p-4">
            <MapThumb kind={sel.i.kind} art={sel.i.art} className="h-20 w-24 shrink-0 max-[22rem]:hidden" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-lg font-bold leading-tight">{nameOf(sel.i)}</p>
              <p className="text-sm text-base-content/70">
                {sel.i.kind === "zone" ? "Área" : MAP_KINDS[sel.i.kind].label}
                {map.floors.length > 1 ? `, ${sel.f.name}` : ""}
              </p>
              {sel.i.note && <p className="mt-1 break-words">{sel.i.note}</p>}
              {info?.now && (
                <p className="mt-2">
                  <b>Agora:</b> {info.now}
                </p>
              )}
              {info?.next && (
                <p className="mt-1">
                  <b>A seguir:</b> {info.next}
                </p>
              )}
            </div>
            {picked && (
              <button type="button" className="btn btn-ghost btn-square" aria-label="Fechar detalhes" onClick={() => setPicked(null)}>
                <X size={18} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
