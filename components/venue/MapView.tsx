"use client";

import "@/app/map.css";
import { memo, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref, type SVGProps } from "react";
import { layerOf, MAP_KINDS, type MapFloor, type MapItem, type MapKind } from "@/lib/venue/map";
import { boxInside, innerBox, pathOf, type Point } from "@/lib/venue/shape";
import { Art, Floor, FLOOR_FILL, ROOM_FILL, SCATTER, seedOf, WALLED } from "./art";

export type MapTone = "down" | "attention" | "running";
const TONE: Record<MapTone, { color: string; dash?: number[] }> = {
  down: { color: "var(--color-error)" },
  attention: { color: "var(--color-warning)", dash: [7, 4] },
  running: { color: "var(--color-success)" },
};
const rect = (w: number, h: number): Point[] => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];
export const outline = (i: Pick<MapItem, "kind" | "points" | "w" | "h" | "soft">) =>
  pathOf(i.points ?? rect(i.w, i.h), { open: i.kind === "line", soft: i.soft });

/** Quebra em até duas linhas que cabem em `max` pixels. Vazio = não cabe de forma legível. */
export function wrapLabel(text: string, max: number, size: number): string[] {
  const fits = (s: string) => s.length * size * 0.54 <= max;
  if (fits(text)) return [text];
  const lines: string[] = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (fits(next)) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = word;
    }
  }
  lines.push(cur);
  const room = Math.floor(max / (size * 0.54));
  if (room < 5) return [];
  const two = lines.length > 2 ? [lines[0], lines.slice(1).join(" ")] : lines;
  return two.map((l) => (fits(l) ? l : `${l.slice(0, room - 1).trimEnd()}…`));
}

const Piece = memo(function Piece({ i, px, label }: { i: MapItem; px: number; label: string }) {
  const clip = useId();
  const fine = px >= 13;
  const d = outline(i);
  const poly = i.points;
  const core = useMemo(() => (poly ? innerBox(poly, i.w, i.h) : { x: 0, y: 0, w: i.w, h: i.h }), [poly, i.w, i.h]);
  if (i.kind === "line")
    return (
      <>
        <path d={d} fill="none" stroke="var(--m-ink)" strokeWidth={0.32} strokeLinejoin="miter" strokeLinecap="square" />
      </>
    );
  const zone = i.kind === "zone";
  // Sem parede nem piso próprio, o nome pode passar um pouco da mesa.
  const fillsOut = i.kind === "pit" || i.kind === "arena";
  const walls = i.walls ?? WALLED.has(i.kind);
  // Antes de cortar um nome comprido, tenta uma letra um pouco menor.
  const sizes = zone ? (px < 9 ? [11] : [13, 12]) : i.kind === "pit" ? [11, 10, 9] : [12, 11, 10];
  const tries = sizes.map((s) => ({ s, l: i.kind === "door" ? [] : wrapLabel(label, core.w * px + (fillsOut ? 0.4 * px : -4), s) }));
  const { s: size, l: lines } = tries.find((t) => t.l.length && !t.l.some((x) => x.endsWith("…"))) ?? tries[0];
  const fs = size / px;
  const tall = core.h * px > (zone ? 26 : 20 + lines.length * size * 1.2);
  const strip = lines.length && tall ? (lines.length * size * 1.2 + 5) / px : 0;
  const fill = zone ? FLOOR_FILL[i.art ?? "plain"] : ROOM_FILL[i.kind];
  // Espaço do desenho: o que sobra depois do nome, com uma folga para a parede.
  const pad = i.kind === "door" ? 0 : Math.min(0.35, i.w * 0.05);
  const scatter = !!poly && SCATTER.has(i.kind);
  const base = scatter ? { x: 0, y: 0, w: i.w, h: i.h } : core;
  const top = scatter ? Math.max(pad, core.y + strip) : base.y + Math.max(pad, strip);
  const box = { x: base.x + pad, y: top, w: base.w - pad * 2, h: base.y + base.h - pad - top };
  const turned = i.rot === 90 || i.rot === 270;
  const aw = turned ? box.h : box.w;
  const ah = turned ? box.w : box.h;
  return (
    <>
      <clipPath id={clip}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={fill ?? "transparent"} />
      {zone ? (
        <g clipPath={`url(#${clip})`}>
          <Floor w={i.w} h={i.h} art={i.art} fine={fine} seed={seedOf(i.id)} />
        </g>
      ) : (
        aw > 0.6 &&
        ah > 0.6 && (
          <g transform={`translate(${box.x + box.w / 2} ${box.y + box.h / 2})${i.rot ? ` rotate(${i.rot})` : ""} translate(${-aw / 2} ${-ah / 2})`}>
            <Art
              kind={i.kind}
              w={aw}
              h={ah}
              fine={fine}
              seed={seedOf(i.id)}
              art={i.art}
              core={
                scatter && !i.rot
                  ? { x: core.x - box.x, y: Math.max(core.y, box.y) - box.y, w: core.w, h: core.y + core.h - Math.max(core.y, box.y) }
                  : undefined
              }
              fits={(b) => !scatter || i.rot !== undefined || boxInside({ x: b.x + box.x, y: b.y + box.y, w: b.w, h: b.h }, poly!)}
            />
          </g>
        )
      )}
      {(walls || fill) && i.kind !== "stage" && (
        <path
          d={d}
          fill="none"
          stroke="var(--m-ink)"
          strokeWidth={walls ? (zone ? 0.4 : 0.28) : 0.05}
          strokeOpacity={walls ? 1 : 0.45}
          strokeLinejoin="miter"
        />
      )}
      {strip > 0 && (
        <text
          x={zone ? core.x + 0.5 + (walls ? 0.2 : 0) : core.x + core.w / 2}
          y={core.y + (zone && walls ? 0.35 : 0) + fs * 1.15}
          textAnchor={zone ? "start" : "middle"}
          fontSize={fs}
          fontWeight={700}
          strokeWidth={fs * 0.28}
          pointerEvents="none"
        >
          {lines.map((l, n) => (
            <tspan key={n} x={zone ? core.x + 0.5 + (walls ? 0.2 : 0) : core.x + core.w / 2} dy={n ? fs * 1.15 : 0}>
              {l}
            </tspan>
          ))}
        </text>
      )}
    </>
  );
});

/** A planta em SVG. Cada peça é um botão com o contorno real como área de toque. */
export function MapView({
  floor,
  zoom = 1,
  selected,
  dimmed,
  tones,
  nameOf = (i) => i.label,
  onPick,
  onItemPointerDown,
  onItemKeyDown,
  svgRef,
  grid = false,
  overlay,
  drawing,
}: {
  floor: MapFloor;
  zoom?: number;
  selected?: string | null;
  /** Peças apagadas pelo filtro ou pela busca. */
  dimmed?: (i: MapItem) => boolean;
  tones?: Record<string, { tone: MapTone; label: string } | undefined>;
  nameOf?: (i: MapItem) => string;
  onPick?: (i: MapItem) => void;
  onItemPointerDown?: (e: PointerEvent<SVGGElement>, i: MapItem) => void;
  onItemKeyDown?: (e: KeyboardEvent<SVGGElement>, i: MapItem) => void;
  svgRef?: Ref<SVGSVGElement>;
  grid?: boolean;
  /** Alças de edição, por cima de tudo. Recebe quantos pixels tem uma célula. */
  overlay?: (px: number) => ReactNode;
  /** Modo de desenho: as peças param de responder e o fundo recebe o traço. */
  drawing?: SVGProps<SVGSVGElement>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const uid = useId();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Antes de medir, um valor de celular: o desenho simples aparece e os detalhes entram em seguida.
  const px = ((width || 340) * zoom) / floor.w;
  const items = useMemo(
    () =>
      floor.items
        .map((i, n) => ({ i, n }))
        .sort((a, b) => layerOf(a.i.kind) - layerOf(b.i.kind) || a.n - b.n)
        .map((x) => x.i),
    [floor.items],
  );
  const sel = items.find((i) => i.id === selected);

  // Com zoom, a escolha feita na lista ou na busca precisa aparecer.
  useEffect(() => {
    const el = box.current;
    if (!el || !sel || zoom <= 1 || onItemPointerDown) return;
    el.scrollTo({ left: (sel.x + sel.w / 2) * px - el.clientWidth / 2, top: (sel.y + sel.h / 2) * px - el.clientHeight / 2, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando a escolha ou o zoom muda
  }, [selected, zoom]);

  return (
    <div
      ref={box}
      className="vm relative max-h-[78vh] overflow-auto overscroll-x-contain rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300"
      style={{ background: "var(--m-ground)" }}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${floor.w} ${floor.h}`}
        role="group"
        aria-label={`Planta: ${floor.name}`}
        {...drawing}
        className={`block select-none ${drawing ? "vm-draw" : ""}`}
        style={{ width: `${zoom * 100}%`, height: "auto" }}
      >
        <defs>
          <pattern id={`${uid}g`} width={1} height={1} patternUnits="userSpaceOnUse">
            <path d="M1 0H0V1" fill="none" stroke="var(--m-ink)" strokeWidth={0.02} opacity={0.35} />
          </pattern>
          <pattern id={`${uid}h`} width={8 / px} height={8 / px} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d={`M0 0V${8 / px}`} stroke="var(--color-error)" strokeWidth={5 / px} opacity={0.45} />
          </pattern>
        </defs>
        {items.map((i) => {
          const tone = tones?.[i.id];
          const label = nameOf(i);
          const d = outline(i);
          const inert = !!drawing;
          return (
            <g
              key={i.id}
              transform={`translate(${i.x} ${i.y})`}
              opacity={dimmed?.(i) ? (i.kind === "zone" ? 0.55 : 0.22) : undefined}
              {...(inert
                ? { pointerEvents: "none" }
                : {
                    role: "button",
                    tabIndex: 0,
                    "aria-pressed": selected === i.id,
                    "aria-label": `${label}${label === MAP_KINDS[i.kind].label ? "" : `, ${MAP_KINDS[i.kind].label}`}${tone ? `, ${tone.label}` : ""}`,
                    className: `vm-item ${onItemPointerDown ? "vm-drag" : ""}`,
                    style: onItemPointerDown && selected === i.id ? { touchAction: "none" } : undefined,
                    onClick: () => onPick?.(i),
                    onPointerDown: onItemPointerDown && ((e: PointerEvent<SVGGElement>) => onItemPointerDown(e, i)),
                    onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onPick?.(i);
                      } else onItemKeyDown?.(e, i);
                    },
                  })}
            >
              <Piece i={i} px={px} label={label} />
              <path
                d={d}
                fill={tone?.tone === "down" ? `url(#${uid}h)` : i.kind === "line" ? "none" : "transparent"}
                stroke={tone ? TONE[tone.tone].color : i.kind === "line" ? "transparent" : "none"}
                strokeWidth={i.kind === "line" ? Math.max(0.8, 18 / px) : 4 / px}
                strokeDasharray={tone && TONE[tone.tone].dash?.map((n) => n / px).join(" ")}
              />
              <path className="vm-focus" d={d} fill="none" stroke="var(--color-primary)" strokeWidth={3 / px} pointerEvents="none" />
            </g>
          );
        })}
        {grid && <rect width={floor.w} height={floor.h} fill={`url(#${uid}g)`} pointerEvents="none" />}
        {sel && !drawing && (
          <g transform={`translate(${sel.x} ${sel.y})`} pointerEvents="none" fill="none" strokeLinejoin="round">
            <path d={outline(sel)} stroke="var(--m-paper)" strokeWidth={7 / px} />
            <path d={outline(sel)} stroke="var(--color-primary)" strokeWidth={3 / px} />
          </g>
        )}
        {overlay?.(px)}
      </svg>
    </div>
  );
}

/** Miniatura do desenho, para escolher uma peça ou reconhecer um lugar. */
export function MapThumb({ kind, art, w, h, className = "" }: { kind: MapKind; art?: string; w?: number; h?: number; className?: string }) {
  const k = MAP_KINDS[kind];
  const W = w ?? k.w;
  const H = kind === "line" ? 3 : (h ?? k.h);
  const id = useId();
  return (
    <svg aria-hidden viewBox={`-0.3 -0.3 ${W + 0.6} ${H + 0.6}`} className={`vm ${className}`}>
      {kind === "line" ? (
        <path d={`M0.4 2.6V0.5H${W * 0.55}V2H${W - 0.4}`} fill="none" stroke="var(--m-ink)" strokeWidth={0.45} />
      ) : kind === "zone" ? (
        <>
          <clipPath id={id}>
            <path d={`M0 ${H * 0.3}L${W * 0.35} 0H${W}V${H * 0.7}L${W * 0.7} ${H}H0Z`} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <rect width={W} height={H} fill={FLOOR_FILL[art ?? "plain"]} />
            <Floor w={W} h={H} art={art} fine seed={5} />
          </g>
          <path d={`M0 ${H * 0.3}L${W * 0.35} 0H${W}V${H * 0.7}L${W * 0.7} ${H}H0Z`} fill="none" stroke="var(--m-ink)" strokeWidth={0.2} />
        </>
      ) : (
        <>
          {ROOM_FILL[kind] && <rect width={W} height={H} fill={ROOM_FILL[kind]} stroke="var(--m-ink)" strokeWidth={WALLED.has(kind) ? 0.22 : 0.05} />}
          <g transform="translate(0.25 0.25)">
            <Art kind={kind} w={W - 0.5} h={H - 0.5} fine seed={3} art={art} fits={() => true} />
          </g>
        </>
      )}
    </svg>
  );
}
