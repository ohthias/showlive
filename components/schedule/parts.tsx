"use client";

import { useId, type ReactNode } from "react";
import {
  Ban,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CirclePlay,
  Clock,
  ClockAlert,
  Coffee,
  ClipboardCheck,
  DoorOpen,
  Flag,
  FolderOpen,
  Hammer,
  IdCard,
  Joystick,
  MapPin,
  MessagesSquare,
  Moon,
  Music,
  PartyPopper,
  Presentation,
  ScanSearch,
  Star,
  Swords,
  Trophy,
  Utensils,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ToolBadge, cn, type Tone } from "@/components/stage";
import { KINDS, STATUS_LABEL, type Entry, type ItemType, type Kind, type ShownStatus } from "@/lib/schedule/types";

export const KIND_ICON: Record<Kind, LucideIcon> = {
  match: Swords,
  practice: Joystick,
  judging: ClipboardCheck,
  presentation: Presentation,
  checkin: IdCard,
  briefing: MessagesSquare,
  workshop: ScanSearch,
  setup: Hammer,
  other: Star,
  breakfast: Coffee,
  lunch: Utensils,
  dinner: Moon,
  coffee: Coffee,
  rest: CirclePause,
  opening: Flag,
  closing: DoorOpen,
  awards: Trophy,
  cultural: Music,
  meeting: MessagesSquare,
  maintenance: Wrench,
  block: FolderOpen,
  stage: FolderOpen,
  session: FolderOpen,
  period: FolderOpen,
};

/** Status sempre com ícone e texto: a cor é só reforço. */
export const STATUS_META: Record<ShownStatus, { icon: LucideIcon; tone: Tone; strong?: boolean }> = {
  scheduled: { icon: CircleDashed, tone: "ink" },
  next: { icon: Clock, tone: "info" },
  running: { icon: CirclePlay, tone: "success" },
  done: { icon: CircleCheck, tone: "ink" },
  late: { icon: ClockAlert, tone: "warning" },
  cancelled: { icon: Ban, tone: "primary" },
  suspended: { icon: CirclePause, tone: "accent" },
};

export function StatusBadge({ status, className }: { status: ShownStatus; className?: string }) {
  const { icon: Icon, tone } = STATUS_META[status];
  return (
    <ToolBadge tone={tone} className={cn("shrink-0 whitespace-nowrap", className)}>
      <Icon size={12} aria-hidden /> {STATUS_LABEL[status]}
    </ToolBadge>
  );
}

/** Cores por natureza da linha. Pausas têm hachura (app/schedule.css). */
export function entryTone(e: { type: ItemType; kind: Kind; source?: Entry["source"] }) {
  if (e.type === "break") return "border-base-content/25 text-base-content sched-pause";
  if (e.type === "block") return "border-base-content/40 bg-base-200 text-base-content";
  if (e.kind === "judging") return "border-info/50 bg-[color-mix(in_oklab,var(--color-info)_14%,var(--color-base-100))] text-base-content";
  if (e.kind === "match") return "border-primary/45 bg-[color-mix(in_oklab,var(--color-primary)_11%,var(--color-base-100))] text-base-content";
  return "border-secondary/40 bg-[color-mix(in_oklab,var(--color-secondary)_11%,var(--color-base-100))] text-base-content";
}

export function KindIcon({ kind, type, className }: { kind: Kind; type: ItemType; className?: string }) {
  const Icon = KIND_ICON[kind] ?? PartyPopper;
  return (
    <span title={KINDS[kind].label} className={cn("grid size-7 shrink-0 place-items-center rounded-md border", entryTone({ type, kind }), className)}>
      <Icon size={14} aria-hidden />
      <span className="sr-only">{KINDS[kind].label}</span>
    </span>
  );
}

export function VenueText({ names, className }: { names: string[]; className?: string }) {
  if (!names.length) return null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1", className)}>
      <MapPin size={12} className="shrink-0" aria-hidden />
      <span className="truncate" title={names.join(", ")}>
        <span className="sr-only">Local: </span>
        {names.length > 3 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ")}
      </span>
    </span>
  );
}

/** Rótulo + campo, ligados para o leitor de tela. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-base-content/70">
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1 text-[11px] text-base-content/60">{hint}</p>}
    </div>
  );
}

/** Lista de escolha múltipla compacta, com botões que ligam e desligam. */
export function Chips({ label, options, value, onChange, empty }: { label: string; options: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; empty?: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-medium text-base-content/70">{label}</legend>
      {options.length === 0 ? (
        <p className="text-xs text-base-content/60">{empty}</p>
      ) : (
        <div className="flex max-h-36 flex-wrap gap-1 overflow-y-auto p-0.5">
          {options.map((o) => {
            const on = value.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors",
                  on ? "border-primary bg-primary/10 text-primary" : "border-base-300 bg-base-100 hover:border-base-content/30",
                )}
              >
                {on && <CircleCheck size={12} aria-hidden />}
                {o.label}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

export const areaClass =
  "w-full rounded-md border border-base-300 bg-base-100 px-2.5 py-1.5 text-[13px] placeholder:text-base-content/40 hover:border-base-content/30 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
