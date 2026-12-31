"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LifeBuoy } from "lucide-react";
import { askHelp, cancelHelp } from "@/app/actions/help";
import { cn, InlineAlert, ToolButton, ToolDialog, ToolInput } from "@/components/stage";
import { usePathname } from "next/navigation";
import { usePresence } from "@/hooks/usePresence";
import { useToast } from "@/components/ui/Toast";
import { HELP_KINDS, waited, type HelpCall, type HelpKind } from "@/lib/help/help";

/** Botão "Ajuda" da mesa e da sala: abre um chamado e mostra quem está vindo. */
export function HelpButton({ eventId, from }: { eventId: string; from: "mesa" | "banca" }) {
  const [open, setOpen] = useState(false);
  const [call, setCall] = useState<HelpCall | null>(null);
  const [now, setNow] = useState(0);
  const [kind, setKind] = useState<HelpKind | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();
  // A mesa manda o próprio sinal, com o que está avaliando; a sala usa este botão, presente em todas as telas dela.
  const inSession = /^\/banca\/[^/]+/.test(usePathname());
  usePresence(eventId, "banca", { busy: inSession, detail: inSession ? "Em avaliação" : "", queued: 0 }, from === "banca");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/chamados/${eventId}?como=${from}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setNow(d.serverNow);
      setCall(d.call);
    } catch {}
  }, [eventId, from]);
  // Consulta só enquanto há o que esperar: mesa sem chamado não gera tráfego.
  const waiting = open || !!call;
  useEffect(() => {
    void load();
    if (!waiting) return;
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 5000);
    return () => clearInterval(id);
  }, [load, waiting]);

  const act = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, msg: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) addToast(r.error, "error", 5000);
      else {
        addToast(msg, "success", 2500);
        setKind(null);
        setNote("");
      }
      await load();
    } catch {
      addToast("Sem conexão. Chame alguém da organização pessoalmente.", "error", 8000);
    } finally {
      setBusy(false);
    }
  };

  // O cabeçalho tem desfoque, que prenderia o diálogo dentro dele: abre direto no <body>.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const label = call ? (call.status === "taken" ? "A caminho" : "Aguardando") : "Ajuda";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn("btn btn-sm px-2", call ? "btn-warning" : "btn-ghost")} aria-label={call ? `Chamado: ${label}` : "Pedir ajuda à organização"}>
        <LifeBuoy size={18} />
        {/* No celular só o ícone (que muda de cor): o cabeçalho da mesa é estreito. */}
        <span className="hidden sm:inline">{label}</span>
      </button>
      <span className="sr-only" role="status">
        {call ? `Chamado: ${label}` : ""}
      </span>
      {mounted && createPortal(
        <div className="stage-tool" data-texture="off">
      <ToolDialog
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title={call ? (call.status === "taken" ? `${call.takenBy} está a caminho` : "Chamado enviado") : "Pedir ajuda"}
        description={call ? undefined : "A organização recebe na hora, com o nome desta mesa ou sala."}
      >
        {call ? (
          <div className="space-y-3 pb-3">
            <p>
              <b>{HELP_KINDS[call.kind].label}</b>
              {call.note && `: ${call.note}`}
            </p>
            <p className="text-base-content/70">
              {call.status === "taken" ? "Pode continuar o trabalho enquanto espera." : `Aguardando alguém assumir. Pedido há ${waited(call.createdAt, now) === "agora" ? "menos de 1 min" : waited(call.createdAt, now)}.`}
            </p>
            {call.kind === "health" && <InlineAlert type="error">Em emergência, ligue 192 (SAMU) ou 193 (Bombeiros). Não espere o chamado.</InlineAlert>}
            <ToolButton size="md" className="w-full" disabled={busy} onClick={() => void act(() => cancelHelp(eventId, from), "Chamado encerrado.")}>
              Já resolvi, encerrar chamado
            </ToolButton>
          </div>
        ) : (
          <form
            className="space-y-3 pb-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (kind) void act(() => askHelp(eventId, from, kind, note), "Chamado enviado.");
            }}
          >
            <div className="space-y-1.5" role="group" aria-label="Tipo de ajuda">
              {(Object.keys(HELP_KINDS) as HelpKind[]).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn("block min-h-12 w-full rounded-md border px-3 py-2 text-left", kind === k ? "border-primary bg-primary/10" : "border-base-300 hover:border-base-content/30")}>
                  <span className="block font-semibold">{HELP_KINDS[k].label}</span>
                  <span className="block text-xs text-base-content/70">{HELP_KINDS[k].hint}</span>
                </button>
              ))}
            </div>
            {kind === "health" && <InlineAlert type="error">Em emergência, ligue 192 (SAMU) ou 193 (Bombeiros) antes de tudo.</InlineAlert>}
            <ToolInput aria-label="Detalhe" className="h-10" maxLength={140} value={note} placeholder={kind === "other" ? "Do que você precisa?" : "Detalhe (opcional)"} onChange={(e) => setNote(e.target.value)} />
            <ToolButton type="submit" size="md" variant="primary" className="w-full" disabled={!kind || busy || (kind === "other" && !note.trim())}>
              {busy ? "Enviando…" : "Chamar"}
            </ToolButton>
          </form>
        )}
      </ToolDialog>
        </div>,
        document.body,
      )}
    </>
  );
}
