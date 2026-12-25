"use client";

import { contrastRatio, type TvStyle } from "@/lib/live/themes";

/** Controles pequenos usados em todas as abas do Creator. */

export function Section({ title, children, first }: { title: string; children: React.ReactNode; first?: boolean }) {
  return (
    <div className={first ? "" : "mt-6 border-t border-base-300 pt-5"}>
      <h3 className="kicker mb-3">{title}</h3>
      {children}
    </div>
  );
}

export function Option({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`relative cursor-pointer rounded-tl-xl rounded-br-xl border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "border-base-content bg-base-200 shadow-[2px_2px_0_0_var(--color-base-content)]" : "border-base-300 hover:border-base-content/40"
      }`}
    >
      {children}
    </button>
  );
}

/** Opção com título e explicação. */
export function Choice({ active, onClick, label, hint }: { active: boolean; onClick: () => void; label: string; hint: string }) {
  return (
    <Option active={active} onClick={onClick}>
      <span className="block text-sm font-semibold">{label}</span>
      <span className="block text-xs leading-tight text-base-content/65">{hint}</span>
    </Option>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap rounded-tl-lg rounded-br-lg border border-base-300 p-0.5">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={`flex-1 cursor-pointer whitespace-nowrap rounded-tl-md rounded-br-md px-2 py-1.5 text-xs font-semibold transition ${value === o.id ? "bg-base-content text-base-100" : "hover:bg-base-200"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Range({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="shrink-0 text-sm font-medium">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="range range-xs range-primary min-w-0 flex-1" />
      <span className="w-14 text-right font-mono text-xs">
        {value.toLocaleString("pt-BR")} {unit}
      </span>
    </label>
  );
}

export function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <input type="checkbox" className="toggle toggle-sm toggle-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="text-sm">
        {label}
        {hint && <span className="block text-xs text-base-content/65">{hint}</span>}
      </span>
    </label>
  );
}

export function TextField({
  label,
  hint,
  value,
  onChange,
  max,
  placeholder,
  url = false,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  placeholder?: string;
  /** Avisa quando o link não é https. */
  url?: boolean;
}) {
  const bad = url && !!value.trim() && !/^https:\/\/.+/i.test(value.trim()) && !value.startsWith("/images/");
  return (
    <label className="block min-w-0">
      <span className="text-sm font-medium">{label}</span>
      <input
        value={value}
        maxLength={max ?? (url ? 500 : undefined)}
        placeholder={placeholder}
        aria-invalid={bad || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`input input-bordered input-sm mt-1 w-full ${bad ? "input-error" : ""}`}
      />
      {bad ? <span className="mt-1 block text-xs text-error">O link precisa começar com https://</span> : hint ? <span className="mt-1 block text-xs text-base-content/65">{hint}</span> : null}
    </label>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 rounded-tl-lg rounded-br-lg border border-base-300 p-2">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-8 shrink-0 cursor-pointer rounded border-0 bg-transparent" />
      <span className="min-w-0 text-xs">
        <span className="block truncate font-medium">{label}</span>
        <span className="font-mono text-base-content/65">{value}</span>
      </span>
    </label>
  );
}

export function ContrastHint({ bg, fg }: { bg: string; fg: string }) {
  const ratio = contrastRatio(bg, fg);
  if (ratio >= 7) return null;
  return (
    <p className={`mt-2 text-xs ${ratio < 4.5 ? "text-error" : "text-base-content/70"}`}>
      Contraste entre texto e fundo: {ratio.toFixed(1)}:1. {ratio < 4.5 ? "Difícil de ler; escureça o fundo ou clareie o texto." : "Dá para ler, mas em projetor fica melhor acima de 7:1."}
    </p>
  );
}

export function bgSwatch(id: TvStyle["bgStyle"], bg: string, accent: string, sec: string) {
  const m = (c: string, p: number) => `color-mix(in oklab, ${c} ${p}%, transparent)`;
  switch (id) {
    case "gradient":
      return `linear-gradient(135deg, ${bg} 30%, color-mix(in oklab, ${sec} 45%, ${bg}))`;
    case "spotlight":
      return `radial-gradient(90% 120% at 0% 0%, ${m(accent, 45)}, transparent 60%), ${bg}`;
    case "aurora":
      return `radial-gradient(60% 90% at 20% 10%, ${m(accent, 60)}, transparent 70%), radial-gradient(60% 90% at 85% 40%, ${m(sec, 55)}, transparent 70%), ${bg}`;
    case "mesh":
      return `radial-gradient(40% 60% at 15% 25%, ${m(accent, 40)}, transparent 70%), radial-gradient(40% 60% at 85% 20%, ${m(sec, 40)}, transparent 70%), radial-gradient(50% 60% at 60% 100%, ${m(accent, 30)}, transparent 70%), ${bg}`;
    default:
      return bg;
  }
}

export function LayoutGlyph({ id }: { id: TvStyle["layout"] }) {
  const bar = "rounded-sm bg-base-content/25";
  return (
    <span className="flex h-12 w-full flex-col justify-center gap-[3px] rounded-tl-md rounded-br-md bg-base-200 p-1.5">
      {id === "table" && (
        <>
          <span className="h-1.5 rounded-sm bg-primary/70" />
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-1 ${bar}`} />
          ))}
        </>
      )}
      {id === "cards" && [0, 1, 2].map((i) => <span key={i} className={`h-2 ${bar} rounded-tl-sm rounded-br-sm`} />)}
      {id === "compact" && [0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={`h-[3px] ${bar}`} />)}
      {id === "split" && (
        <span className="grid grid-cols-2 gap-1">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`h-1.5 ${bar}`} />
          ))}
        </span>
      )}
    </span>
  );
}
