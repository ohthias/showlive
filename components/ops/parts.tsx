"use client";

import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, CircleDashed, CirclePlay, OctagonX, WifiOff } from "lucide-react";
import type { VenueTone } from "@/lib/ops/health";

export const VENUE_TONE: Record<VenueTone, { label: string; icon: typeof CircleCheck; cls: string }> = {
  down: { label: "Parada", icon: OctagonX, cls: "text-error" },
  attention: { label: "Atenção", icon: CircleAlert, cls: "text-[color-mix(in_oklab,var(--color-warning)_50%,var(--color-base-content))]" },
  running: { label: "Em uso", icon: CirclePlay, cls: "text-success" },
  idle: { label: "Livre", icon: CircleDashed, cls: "text-base-content/70" },
};

export function ToneLabel({ tone, children }: { tone: VenueTone; children?: ReactNode }) {
  const t = VENUE_TONE[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${t.cls}`}>
      <t.icon size={16} aria-hidden className="shrink-0" /> {children ?? t.label}
    </span>
  );
}

export function StaleNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p role="status" className="flex items-center gap-2 rounded-tl-xl rounded-br-xl border-2 border-warning bg-warning/10 px-4 py-3 text-sm font-semibold">
      <WifiOff size={17} aria-hidden className="shrink-0" /> Sem conexão. Os dados abaixo são da última leitura.
    </p>
  );
}
