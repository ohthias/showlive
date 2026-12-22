"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, ClipboardCheck, NotebookPen, Tv } from "lucide-react";
import { joinMesa, lookupCode, type CodeLookup } from "@/app/actions/access";
import { joinBanca } from "@/app/actions/judging";
import { cornerBtn, ctaShadow } from "@/components/ui/brand";

/**
 * Um campo só para os três tipos de código:
 *  - código do evento → abre o telão;
 *  - código da mesa   → pede o nome do voluntário e abre a mesa;
 *  - código da sala   → pede o nome do avaliador e abre a sala de avaliação.
 */
export function EnterCodeForm({ initialCode = "", compact = false }: { initialCode?: string; compact?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [name, setName] = useState("");
  const [found, setFound] = useState<CodeLookup | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    start(async () => {
      const res = await lookupCode(code);
      if (!res.ok) return setError(res.error);
      if (res.data.kind === "public") return router.push(`/e/${res.data.eventCode}`);
      setFound(res.data);
    });
  };

  const submitName = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    start(async () => {
      // Passa o id da sala/mesa confirmada: se o código mudou de dono no meio
      // do caminho, o servidor recusa em vez de abrir outra sala.
      const ref = found && found.kind !== "public" ? found.ref : undefined;
      const res = found?.kind === "judge" ? await joinBanca(code, name, ref) : await joinMesa(code, name, ref);
      if (res && !res.ok) setError(res.error);
    });
  };

  if (found?.kind === "referee" || found?.kind === "judge") {
    const judge = found.kind === "judge";
    return (
      <form onSubmit={submitName} className="space-y-4">
        <div className="flex items-start gap-3 rounded-tl-xl rounded-br-xl border border-secondary/30 bg-secondary/10 p-4">
          {judge ? <NotebookPen className="mt-0.5 shrink-0 text-secondary" size={20} /> : <ClipboardCheck className="mt-0.5 shrink-0 text-secondary" size={20} />}
          <div className="text-sm">
            <p className="font-bold">
              {found.label} · {found.eventName}
            </p>
            <p className="text-base-content/65">
              {judge ? "Código de sala de avaliação. Como você se chama?" : "Código de mesa de arbitragem. Como você se chama?"}
            </p>
          </div>
        </div>
        <label htmlFor="code-name" className="block text-sm font-bold">
          Seu nome
          <span className="block text-xs font-normal text-base-content/65">
            {judge ? "Aparece nas fichas de avaliação." : "Aparece no histórico das notas."}
          </span>
        </label>
        <input
          id="code-name"
          autoFocus
          autoComplete="name"
          aria-invalid={!!error}
          aria-describedby={error ? "code-error" : undefined}
          className="input input-lg input-bordered w-full"
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
        />
        {error && <ErrorLine text={error} />}
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => setFound(null)}>
            Voltar
          </button>
          <button className={`btn btn-secondary btn-lg flex-1 ${cornerBtn} ${ctaShadow}`} disabled={pending || name.trim().length < 2}>
            {pending ? <span className="loading loading-spinner" /> : <>{judge ? "Abrir a sala" : "Abrir a mesa"} <ArrowRight size={18} /></>}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-2">
    <form onSubmit={submitCode} className={compact ? "flex gap-2" : "space-y-4"}>
      <label className="sr-only" htmlFor="code">
        Código do evento ou da mesa
      </label>
      <input
        id="code"
        aria-invalid={!!error}
        aria-describedby={error ? "code-error" : undefined}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="ABC123"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
        className={`input input-bordered w-full text-center font-mono font-bold tracking-[0.35em] uppercase ${
          compact ? "input-lg text-xl" : "h-16 text-3xl"
        } ${error ? "input-error" : ""}`}
      />
      {!compact && error && <ErrorLine text={error} />}
      <button
        className={`btn btn-primary ${compact ? "btn-lg" : "btn-lg w-full"} ${cornerBtn} ${ctaShadow}`}
        disabled={pending || code.length < 6}
        aria-label={compact ? "Entrar com o código" : undefined}
      >
        {pending ? <span className="loading loading-spinner" /> : compact ? <ArrowRight size={20} /> : <>Entrar <ArrowRight size={18} /></>}
      </button>
      {!compact && (
        <p className="flex items-center justify-center gap-2 text-xs text-base-content/50">
          <Tv size={13} className="shrink-0" /> Evento abre o telão · mesa abre a arbitragem · sala abre a avaliação
        </p>
      )}
    </form>
    {compact && error && <ErrorLine text={error} />}
    </div>
  );
}

function ErrorLine({ text }: { text: string }) {
  return (
    <p id="code-error" className="flex items-center gap-2 text-sm text-error" role="alert">
      <AlertCircle size={16} className="shrink-0" /> {text}
    </p>
  );
}
