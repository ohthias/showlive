"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, HandHelping, HeartPulse, LifeBuoy, WifiOff } from "lucide-react";
import { answerHelp } from "@/app/actions/help";
import { cn, Panel, ToolBadge, ToolButton, ToolEmpty } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";
import { averageResponse, HELP_KINDS, queueOrder, waited, type HelpCall } from "@/lib/help/help";

type Data = { active: HelpCall[]; closed: HelpCall[]; serverNow: number };

/** Fila de chamados para a organização. */
export function HelpQueue({ eventId, live, initial }: { eventId: string; live: boolean; initial: Data }) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { addToast } = useToast();
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/chamados/${eventId}?como=hub&historico=1`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      setData(await r.json());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [eventId]);
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 4000);
    return () => clearInterval(id);
  }, [load]);

  const act = async (c: HelpCall, action: "take" | "close") => {
    setBusy(c.id);
    try {
      const r = await answerHelp(eventId, c.id, action);
      if (!r.ok) addToast(r.error, "error");
      await load();
    } catch {
      addToast("Sem conexão com o servidor. Tente de novo.", "error");
    } finally {
      setBusy(null);
    }
  };
  const queue = [...data.active].sort(queueOrder);
  const avg = averageResponse([...data.active, ...data.closed]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-black tracking-tight">Chamados</h2>
        <span className="text-sm text-base-content/70" aria-live="polite">
          {queue.length ? `${queue.filter((c) => c.status === "open").length} sem atendimento` : "Fila vazia"}
          {avg !== null && ` · resposta média de ${avg.toLocaleString("pt-BR")} min`}
        </span>
        {offline && (
          <ToolBadge tone="warning">
            <WifiOff size={12} aria-hidden /> Sem conexão, tentando de novo
          </ToolBadge>
        )}
      </div>
      {!queue.length ? (
        <ToolEmpty icon={<LifeBuoy />} title="Ninguém precisa de ajuda agora" description={live ? "Mesas e salas chamam pelo botão Ajuda. O aviso aparece em qualquer página do hub." : "Os chamados funcionam com o evento ao vivo, pelo botão Ajuda das mesas e salas."} />
      ) : (
        <ul className="divide-y divide-base-300 overflow-hidden rounded-lg border border-base-300 bg-base-100">
          {queue.map((c) => {
            const urgent = c.kind === "health";
            const Icon = urgent ? HeartPulse : LifeBuoy;
            return (
              <li key={c.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3", urgent && "bg-error/10")}>
                <Icon size={20} aria-hidden className={urgent ? "text-error" : "text-base-content/60"} />
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-base font-bold leading-snug">{c.caller}</p>
                  <p className="text-[13px]">
                    {HELP_KINDS[c.kind].label}
                    {c.note && `: ${c.note}`}
                  </p>
                  <p className="text-xs text-base-content/70">
                    {waited(c.createdAt, data.serverNow) === "agora" ? "Agora mesmo" : `Há ${waited(c.createdAt, data.serverNow)}`}
                    {c.takenBy && ` · ${c.takenBy} assumiu`}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {c.status === "open" && (
                    <ToolButton size="md" variant="primary" icon={<HandHelping />} disabled={busy === c.id} aria-label={`Vou atender ${c.caller}`} onClick={() => void act(c, "take")}>
                      Vou atender
                    </ToolButton>
                  )}
                  <ToolButton size="md" icon={<Check />} disabled={busy === c.id} aria-label={`Resolver chamado de ${c.caller}`} onClick={() => void act(c, "close")}>
                    Resolvido
                  </ToolButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data.closed.length > 0 && (
        <Panel title={`Resolvidos (${data.closed.length})`} collapsible defaultOpen={false} padded={false}>
          <ul className="divide-y divide-base-300 text-[13px]">
            {data.closed.map((c) => (
              <li key={c.id} className="px-3 py-2">
                <b>{c.caller}</b> · {HELP_KINDS[c.kind].label}
                {c.note && `: ${c.note}`}
                <span className="block text-xs text-base-content/70">
                  {c.takenBy} · {waited(c.createdAt, c.closedAt ?? c.createdAt) === "agora" ? "resolvido em menos de 1 min" : `resolvido em ${waited(c.createdAt, c.closedAt ?? c.createdAt)}`}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
