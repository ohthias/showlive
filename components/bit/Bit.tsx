import type { CSSProperties } from "react";
import { cn } from "@/components/stage";
import { MotionSpan } from "@/components/stage/decor/MotionSpan";

/**
 * O Bit que conversa: o mesmo desenho do Mascot da Stage UI, com expressões e
 * uma mão. Fica aqui, e não no kit, porque o kit é cópia do @robostage/stageui.
 */
export type Mood = "oi" | "ouvindo" | "pensando" | "feliz";

const INK = "var(--stage-outline)";

export function Bit({ mood = "ouvindo", size = 96, className, still = false }: { mood?: Mood; size?: number; className?: string; still?: boolean }) {
  const look = mood === "pensando" ? { x: 4, y: -4 } : { x: 0, y: 0 };
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 120 120" width={size} height={size} className="block overflow-visible">
        <g stroke={INK} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round">
          <rect x={23} y={37} width={80} height={68} rx={22} fill="var(--stage-shadow)" stroke="none" />
          <line x1={60} y1={32} x2={60} y2={16} />
          <circle cx={60} cy={12} r={7} fill={mood === "pensando" ? "var(--color-accent)" : "var(--color-primary)"} />
          <rect x={9} y={56} width={14} height={28} rx={6} fill="var(--color-secondary)" />
          <rect x={97} y={56} width={14} height={28} rx={6} fill="var(--color-secondary)" />
          <rect x={18} y={32} width={84} height={68} rx={22} fill="var(--color-neutral)" />
          <rect x={30} y={46} width={60} height={30} rx={15} fill="var(--stage-night)" />
          {mood === "feliz" ? (
            <g fill="none" stroke="var(--color-accent)" strokeWidth={4.5}>
              <path d="M40 64 Q47 53 54 64" />
              <path d="M66 64 Q73 53 80 64" />
            </g>
          ) : (
            <g fill="var(--color-accent)" stroke="none" style={{ transform: `translate(${look.x}px, ${look.y}px)`, transition: "transform .25s ease-out" } as CSSProperties}>
              <circle cx={47} cy={61} r={6} />
              <circle cx={73} cy={61} r={6} />
            </g>
          )}
          {mood === "pensando" ? (
            <path d="M52 88 H68" fill="none" />
          ) : mood === "feliz" ? (
            <path d="M47 83 Q60 98 73 83 Z" fill="var(--color-primary)" />
          ) : (
            <path d="M46 86 Q60 96 74 86" fill="none" />
          )}
          <circle cx={32} cy={86} r={4} fill="var(--color-primary)" stroke="none" opacity={0.6} />
          <circle cx={88} cy={86} r={4} fill="var(--color-primary)" stroke="none" opacity={0.6} />
        </g>
      </svg>
      {mood === "oi" && (
        <MotionSpan className={cn("absolute", !still && "animate-wiggle stage-anim")} style={{ right: "-17%", top: "8%", width: "30%", transformOrigin: "50% 100%" }}>
          <svg viewBox="0 0 36 40" className="block w-full overflow-visible">
            <g stroke={INK} strokeWidth={3.5} strokeLinejoin="round" fill="var(--color-secondary)">
              <path d="M9 36 V20 L4 13 a3.6 3.6 0 0 1 6-3.6 L13 13 V6 a3.6 3.6 0 0 1 7.2 0 V12 a3.6 3.6 0 0 1 7.2 1 V28 L24 36 Z" />
            </g>
          </svg>
        </MotionSpan>
      )}
    </span>
  );
}

/** Fala do Bit: balão com o bico virado para ele. */
export function BitSays({ children, className, live = false }: { children: React.ReactNode; className?: string; live?: boolean }) {
  return (
    <div
      aria-live={live ? "polite" : undefined}
      className={cn("relative rounded-2xl rounded-bl-none border border-base-300 bg-base-100 px-4 py-3 text-[15px] leading-relaxed [text-wrap:pretty]", className)}
    >
      {children}
    </div>
  );
}
