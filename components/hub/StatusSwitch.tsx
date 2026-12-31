"use client";

import { CircleDot, Flag, Radio } from "lucide-react";
import { arrowNav } from "@/lib/a11y/keyboard";
import { useEventStatus } from "./useEventStatus";

const OPTIONS = [
  { id: "draft", label: "Preparação", icon: CircleDot },
  { id: "live", label: "Ao vivo", icon: Radio },
  { id: "finished", label: "Encerrado", icon: Flag },
] as const;

/** Liga/desliga o envio de notas (substitui o "event_active" da versão anterior). */
export function StatusSwitch({ eventId, status, disabled }: { eventId: string; status: "draft" | "live" | "finished"; disabled?: boolean }) {
  const { change, pending } = useEventStatus(eventId);

  return (
    <div className="join rounded-tl-xl rounded-br-xl border border-base-300 bg-base-100 p-0.5" role="radiogroup" aria-label="Status do evento" onKeyDown={(e) => arrowNav(e, { activate: false })}>
      {OPTIONS.map(({ id, label, icon: Icon }) => {
        const active = status === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={pending || disabled}
            onClick={() => change(id, status)}
            className={`join-item btn btn-sm border-0 ${
              active ? (id === "live" ? "btn-primary" : id === "finished" ? "btn-success" : "btn-neutral") : "btn-ghost"
            }`}
          >
            <Icon size={14} className={active && id === "live" ? "animate-pulse" : ""} />
            <span className="sr-only sm:not-sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
