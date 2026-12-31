"use client";

import type { PointerEvent, ReactNode, Ref } from "react";
import { Accessibility, Bot, ClipboardCheck, Cross, DoorOpen, Info, MapPin, NotebookPen, Presentation, Sofa, Swords, Utensils } from "lucide-react";
import { MAP_KINDS, type MapFloor, type MapItem, type MapKind } from "@/lib/venue/map";

export const MAP_ICON: Record<MapKind, typeof Info> = {
  arena: Swords,
  pit: Bot,
  judging: NotebookPen,
  stage: Presentation,
  checkin: ClipboardCheck,
  food: Utensils,
  wc: Accessibility,
  social: Sofa,
  aid: Cross,
  info: Info,
  door: DoorOpen,
  wall: MapPin,
};

/** Três famílias bastam: onde se compete, onde se avalia e o resto. O ícone e o nome dizem o que é. */
const LOOK: Partial<Record<MapKind, string>> = {
  arena: "border-primary/50 bg-primary/12",
  stage: "border-primary/50 bg-primary/12",
  judging: "border-secondary/50 bg-secondary/12",
  pit: "border-base-content/25 bg-base-100",
  wall: "border-dashed border-base-content/30 bg-transparent",
};

export type MapTone = "down" | "attention" | "running";
const TONE: Record<MapTone, string> = {
  down: "border-error bg-error/15 border-2",
  attention: "border-warning bg-warning/20 border-2",
  running: "border-success bg-success/12 border-2",
};

/** A planta: cada peça é um botão posicionado em porcentagem. Largura mínima por zoom, com rolagem. */
export function MapView({
  floor,
  zoom = 1,
  selected,
  dimmed,
  tones,
  badge,
  onPick,
  onItemPointerDown,
  onItemKeyDown,
  canvasRef,
  grid = false,
  children,
}: {
  floor: MapFloor;
  zoom?: number;
  selected?: string | null;
  /** Peças apagadas pelo filtro ou pela busca. */
  dimmed?: (i: MapItem) => boolean;
  tones?: Record<string, { tone: MapTone; label: string } | undefined>;
  badge?: (i: MapItem) => ReactNode;
  onPick?: (i: MapItem) => void;
  onItemPointerDown?: (e: PointerEvent<HTMLButtonElement>, i: MapItem) => void;
  onItemKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>, i: MapItem) => void;
  canvasRef?: Ref<HTMLDivElement>;
  grid?: boolean;
  children?: (i: MapItem) => ReactNode;
}) {
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <div className="overflow-auto overscroll-x-contain rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-200/50">
      <div
        ref={canvasRef}
        role="group"
        aria-label={`Planta: ${floor.name}`}
        className="relative"
        style={{
          width: `${zoom * 100}%`,
          aspectRatio: `${floor.w} / ${floor.h}`,
          ...(grid
            ? {
                backgroundImage:
                  "linear-gradient(to right, color-mix(in oklab, currentColor 9%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, currentColor 9%, transparent) 1px, transparent 1px)",
                backgroundSize: `${100 / floor.w}% ${100 / floor.h}%`,
              }
            : {}),
        }}
      >
        {floor.items.map((i) => {
          const Icon = MAP_ICON[i.kind];
          const tone = tones?.[i.id];
          const on = selected === i.id;
          return (
            <button
              key={i.id}
              type="button"
              aria-pressed={on}
              aria-label={`${i.label}, ${MAP_KINDS[i.kind].label}${tone ? `, ${tone.label}` : ""}`}
              title={i.label}
              onClick={() => onPick?.(i)}
              onPointerDown={onItemPointerDown && ((e) => onItemPointerDown(e, i))}
              onKeyDown={onItemKeyDown && ((e) => onItemKeyDown(e, i))}
              style={{
                left: pct(i.x, floor.w),
                top: pct(i.y, floor.h),
                width: pct(i.w, floor.w),
                height: pct(i.h, floor.h),
                touchAction: onItemPointerDown ? "none" : undefined,
              }}
              className={`@container absolute flex flex-col items-center justify-center gap-0.5 overflow-hidden rounded-tl-lg rounded-br-lg border p-0.5 text-center text-[11px] font-semibold leading-[1.1] text-base-content transition-opacity focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary sm:text-xs ${
                tone ? TONE[tone.tone] : (LOOK[i.kind] ?? "border-base-content/20 bg-base-100")
              } ${on ? "z-10 outline-3 outline-offset-1 outline-base-content" : ""} ${dimmed?.(i) ? "opacity-25" : ""}`}
            >
              <Icon aria-hidden className="size-3.5 shrink-0 sm:size-4" />
              {/* Peça estreita na tela: só o ícone. O nome completo está no rótulo e nos detalhes. */}
              {i.h >= 2 && <span className="hidden max-w-full hyphens-auto break-words @min-[3.25rem]:line-clamp-1 @min-[4.5rem]:line-clamp-2">{i.label}</span>}
              {badge?.(i)}
              {children?.(i)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
