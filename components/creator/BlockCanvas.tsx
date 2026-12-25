"use client";

import { useRef, useState } from "react";
import { BLOCKS, type Block } from "@/lib/live/scenes";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Camada de edição por cima da prévia: cada bloco é uma caixa que se arrasta
 * (mover) ou puxa pelo canto (tamanho). No teclado: setas movem, Shift + setas
 * mudam o tamanho e Delete apaga.
 */
export function BlockCanvas({
  blocks,
  selected,
  onSelect,
  onChange,
  onRemove,
}: {
  blocks: Block[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (b: Block, tag: string) => void;
  onRemove: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ b: Block; px: number; py: number; resize: boolean; tag: string } | null>(null);
  const [guide, setGuide] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });

  const down = (e: React.PointerEvent, b: Block, resize: boolean) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(b.id);
    drag.current = { b, px: e.clientX, py: e.clientY, resize, tag: `gesto:${b.id}:${e.timeStamp}` };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const r = box.current?.getBoundingClientRect();
    if (!d || !r) return;
    const dx = ((e.clientX - d.px) / r.width) * 100;
    const dy = ((e.clientY - d.py) / r.height) * 100;
    if (d.resize) {
      onChange({ ...d.b, w: Math.round(clamp(d.b.w + dx, 2, 100 - d.b.x)), h: Math.round(clamp(d.b.h + dy, 2, 100 - d.b.y)) }, d.tag);
      return;
    }
    let x = Math.round(clamp(d.b.x + dx, 0, 100 - d.b.w));
    let y = Math.round(clamp(d.b.y + dy, 0, 100 - d.b.h));
    // Gruda no centro da tela.
    const cx = Math.abs(x + d.b.w / 2 - 50) <= 1;
    const cy = Math.abs(y + d.b.h / 2 - 50) <= 1;
    if (cx) x = Math.round(50 - d.b.w / 2);
    if (cy) y = Math.round(50 - d.b.h / 2);
    setGuide({ x: cx, y: cy });
    onChange({ ...d.b, x, y }, d.tag);
  };
  const up = () => {
    drag.current = null;
    setGuide({ x: false, y: false });
  };
  const key = (e: React.KeyboardEvent, b: Block) => {
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      return onRemove(b.id);
    }
    if (e.key === "Escape") return onSelect(null);
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if (!dx && !dy) return;
    e.preventDefault();
    onChange(
      e.shiftKey ? { ...b, w: clamp(b.w + dx, 2, 100 - b.x), h: clamp(b.h + dy, 2, 100 - b.y) } : { ...b, x: clamp(b.x + dx, 0, 100 - b.w), y: clamp(b.y + dy, 0, 100 - b.h) },
      `teclado:${b.id}`,
    );
  };

  return (
    <div ref={box} className="absolute inset-0 touch-none" onPointerDown={() => onSelect(null)}>
      {guide.x && <span className="absolute inset-y-0 left-1/2 w-px bg-warning" />}
      {guide.y && <span className="absolute inset-x-0 top-1/2 h-px bg-warning" />}
      {blocks.map((b) => {
        const on = selected === b.id;
        return (
          <div key={b.id} className="absolute" style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={`${BLOCKS[b.kind].label}${b.text ? `: ${b.text}` : ""}. Coluna ${b.x}, linha ${b.y}, largura ${b.w}, altura ${b.h}`}
              onPointerDown={(e) => down(e, b, false)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onFocus={() => onSelect(b.id)}
              onKeyDown={(e) => key(e, b)}
              className={`absolute inset-0 cursor-move outline-offset-0 ${on ? "outline-2 outline-warning" : "outline-1 outline-dashed outline-white/50 hover:outline-warning"}`}
            />
            {on && (
              <span
                onPointerDown={(e) => down(e, b, true)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                className="absolute -bottom-2 -right-2 size-5 cursor-nwse-resize rounded-full border-2 border-white bg-warning shadow"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
