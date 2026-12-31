"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LifeBuoy } from "lucide-react";
import { cn } from "@/components/stage";
import { HELP_KINDS, queueOrder, type HelpCall } from "@/lib/help/help";

/** Aviso de chamado aberto em qualquer página do evento no hub. */
export function HelpWatcher({ eventId }: { eventId: string }) {
  const path = usePathname();
  const here = path.endsWith("/chamados");
  const [open, setOpen] = useState<HelpCall[]>([]);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    let on = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/chamados/${eventId}?como=hub`, { cache: "no-store" });
        if (!r.ok || !on) return;
        const list = ((await r.json()).active as HelpCall[]).filter((c) => c.status === "open").sort(queueOrder);
        // Vibra só para o que chegou depois de a página abrir.
        if (seen.current && list.some((c) => !seen.current!.has(c.id))) navigator.vibrate?.([120, 60, 120]);
        seen.current = new Set([...(seen.current ?? []), ...list.map((c) => c.id)]);
        setOpen(list);
      } catch {}
    };
    void load();
    const id = setInterval(load, 8000);
    document.addEventListener("visibilitychange", load);
    return () => {
      on = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, [eventId]);

  const first = open[0];
  return (
    <div role="status">
      {first && !here && (
        <Link href={`/hub/${eventId}/chamados`} className={cn("mb-4 flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm hover:underline", first.kind === "health" ? "border-error bg-error/10" : "border-warning/60 bg-warning/15")}>
          <LifeBuoy size={18} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <b>{first.caller}</b> pediu ajuda: {HELP_KINDS[first.kind].label.toLowerCase()}
            {open.length > 1 && ` e mais ${open.length - 1}`}
          </span>
          <span className="shrink-0 font-semibold">Ver fila</span>
        </Link>
      )}
    </div>
  );
}
