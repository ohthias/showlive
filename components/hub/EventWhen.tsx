"use client";

import { useEffect, useState } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { relativeDay } from "@/lib/hub/when";

const dayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
const yearFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Data (no fuso do aparelho, por isso só depois de montar) e local do evento. */
export function EventWhen({
  startsAt,
  location,
  relative = false,
  inherit = false,
  className = "",
}: {
  startsAt: string | null;
  location: string | null;
  relative?: boolean;
  /** Usa a cor de onde está (página com as cores do evento). */ inherit?: boolean;
  className?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!startsAt) return setText(null);
    const d = new Date(startsAt);
    const now = new Date();
    const day = d.getFullYear() === now.getFullYear() || Math.abs(d.getTime() - now.getTime()) < 120 * 86_400_000 ? dayFmt.format(d) : yearFmt.format(d);
    setText(`${day}, ${timeFmt.format(d)}${relative ? ` (${relativeDay(d, now)})` : ""}`);
  }, [startsAt, relative]);
  if (!startsAt && !location) return null;
  return (
    <span className={`inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 ${inherit ? "" : "text-base-content/65"} ${className}`}>
      {startsAt && (
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays size={13} aria-hidden className="shrink-0" />
          <time dateTime={startsAt}>{text ?? "…"}</time>
        </span>
      )}
      {location && (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <MapPin size={13} aria-hidden className="shrink-0" />
          <span className="truncate">{location}</span>
        </span>
      )}
    </span>
  );
}
