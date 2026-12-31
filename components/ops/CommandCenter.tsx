"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, OctagonX } from "lucide-react";
import { resolveOffline, setVenueStatus } from "@/app/actions/ops";
import { cornerBtn, Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { MapView } from "@/components/venue/MapView";
import { useOps } from "@/hooks/useOps";
import { hourOf, isOnline, minutesText, overall, problems, referees, today, venueHealth, type VenueHealth } from "@/lib/ops/health";
import { buildQueue, queueTotals, staleEntries } from "@/lib/ops/queue";
import type { OpsData, VenueState } from "@/lib/ops/types";
import type { MapConfig } from "@/lib/venue/map";
import { StaleNotice, ToneLabel, VENUE_TONE } from "./parts";

export function CommandCenter({ initial, map, canEditScores }: { initial: OpsData; map: MapConfig | null; canEditScores: boolean }) {
  const { data, offline, reload, nowMs } = useOps(initial);
  const d = { ...data, now: nowMs() };
  const queue = buildQueue(d);
  const list = problems(d, queue);
  const level = overall(list);
  const venues = venueHealth(d);
  const ref = referees(d);
  const totals = queueTotals(queue);
  const hour = (ms: number) => hourOf(ms, d.timezone);
  const { addToast } = useToast();
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, msg: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (r.ok) addToast(msg, "success", 2500);
      else addToast(r.error, "error", 6000);
      await reload();
      return r.ok;
    } catch {
      addToast("Sem conexão. Nada foi alterado.", "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const old = new Set(staleEntries(d).map((e) => e.id));
  const agenda = today(d)
    .filter((e) => !old.has(e.id) && e.status !== "done" && e.status !== "cancelled" && (e.to! > d.now || e.status === "late"))
    .sort((a, b) => a.from! - b.from!)
    .slice(0, 8);
  const up = venues.filter((v) => v.tone !== "down").length;
  const Head = level === "critical" ? OctagonX : level === "attention" ? CircleAlert : CircleCheck;
  const critical = list.filter((p) => p.level === "critical").length;

  return (
    <div className="space-y-5">
      <StaleNotice show={offline} />
      <section aria-label="Situação do evento" className="rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100">
        <div className="flex items-start gap-3 p-5">
          <Head
            size={28}
            aria-hidden
            className={`mt-0.5 shrink-0 ${level === "critical" ? "text-error" : level === "attention" ? VENUE_TONE.attention.cls : "text-success"}`}
          />
          <div className="min-w-0">
            <h2 className="text-xl font-black leading-tight tracking-tight sm:text-2xl" role="status">
              {level === "ok"
                ? "Tudo correndo como previsto"
                : critical
                  ? `${critical} ${critical === 1 ? "problema precisa" : "problemas precisam"} de alguém agora`
                  : `${list.length} ${list.length === 1 ? "ponto pede" : "pontos pedem"} atenção`}
            </h2>
            <p className="mt-1 text-sm text-base-content/70">
              {d.event.status === "live" ? "Evento ao vivo" : d.event.status === "draft" ? "Evento em preparação" : "Evento encerrado"}, às {hour(d.now)}.{" "}
              {d.progress.label}: {d.progress.done} de {d.progress.total}.
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 border-t border-base-300 sm:grid-cols-4">
          <Figure label="Locais de pé" value={`${up}`} of={venues.length} href="#locais" />
          <Figure label="Locais atrasados" value={`${venues.filter((v) => v.behind >= 5).length}`} href="#locais" />
          <Figure label="Mesas e salas livres" value={`${ref.free}`} of={ref.online} hint={`${ref.online} com a tela aberta`} href="#equipe" />
          <Figure label="Equipes para chamar" value={`${totals.toCall}`} href={`/hub/${d.event.id}/fila`} />
        </dl>
      </section>

      {list.length > 0 && (
        <Panel title="O que precisa de alguém">
          <ul className="-my-3 divide-y divide-base-300">
            {list.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                {p.level === "critical" ? (
                  <OctagonX size={19} aria-label="Urgente" className="shrink-0 text-error" />
                ) : (
                  <CircleAlert size={19} aria-label="Atenção" className={`shrink-0 ${VENUE_TONE.attention.cls}`} />
                )}
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words font-bold leading-snug">{p.title}</p>
                  <p className="break-words text-sm text-base-content/70">{p.detail}</p>
                </div>
                <Link href={p.href} className="btn btn-outline btn-sm min-h-11">
                  {p.action}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {d.conflicts.length > 0 && (
        <div id="sincronizacao" className="scroll-mt-28">
          <Panel title="Envios que chegaram depois de outra nota">
            <p className="mb-3 max-w-prose text-sm text-base-content/70">
              A mesa avaliou sem internet e, quando reconectou, já havia outro resultado. Os dois estão guardados. Escolha qual vale.
            </p>
            <ul className="divide-y divide-base-300 border-t border-base-300">
              {d.conflicts.map((c) => (
                <li key={c.id} className="py-4">
                  <p className="break-words font-bold">{c.title}</p>
                  <p className="text-sm text-base-content/70">{c.reason}</p>
                  <dl className="mt-2 grid max-w-md grid-cols-2 gap-4">
                    <div>
                      <dt className="text-sm">Valendo agora</dt>
                      <dd className="font-mono text-lg font-bold tabular-nums">{c.current}</dd>
                    </div>
                    <div>
                      <dt className="break-words text-sm">
                        {c.by}, às {hour(c.madeAt)}
                      </dt>
                      <dd className="font-mono text-lg font-bold tabular-nums">{c.sent || "Não calculado"}</dd>
                    </div>
                  </dl>
                  {canEditScores ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-outline min-h-11"
                        onClick={() => act(() => resolveOffline(d.event.id, c.id, "keep"), "Mantido o resultado atual.")}
                      >
                        Manter o atual
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-outline min-h-11"
                        onClick={() => act(() => resolveOffline(d.event.id, c.id, "use"), "O resultado da mesa passou a valer.")}
                      >
                        Usar o da mesa
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm">Quem pode corrigir notas decide.</p>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      <div id="locais" className="scroll-mt-28">
        <Panel title="Arenas, mesas e salas">
          {map?.floors.map((f) => (
            <div key={f.id} className="mb-5">
              {map.floors.length > 1 && <h3 className="mb-2 font-bold">{f.name}</h3>}
              <MapView
                floor={f}
                selected={null}
                tones={Object.fromEntries(
                  f.items.map((i) => {
                    const v = venues.find((x) => x.id === i.venueId);
                    return [i.id, v && v.tone !== "idle" ? { tone: v.tone, label: VENUE_TONE[v.tone].label } : undefined];
                  }),
                )}
                dimmed={(i) => !i.venueId && i.kind !== "line" && i.kind !== "door" && i.kind !== "zone"}
                onPick={(i) => {
                  if (!i.venueId) return;
                  setEditing(i.venueId);
                  document.getElementById(`local-${i.venueId}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
                }}
              />
            </div>
          ))}
          {venues.length ? (
            <ul className="-my-3 divide-y divide-base-300">
              {venues.map((v) => (
                <li key={v.id} id={`local-${v.id}`} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="flex flex-wrap items-center gap-x-3">
                        <span className="break-words font-bold">{v.name}</span>
                        <ToneLabel tone={v.tone}>
                          {v.tone === "attention" && v.behind >= 5 && !v.state ? `${minutesText(v.behind)} atrasada` : undefined}
                        </ToneLabel>
                        {v.online === false && <span className="text-sm">sem conexão</span>}
                      </p>
                      <p className="break-words text-sm text-base-content/70">{line(v, hour)}</p>
                      {v.state && (
                        <p className="break-words text-sm">
                          {v.note || "Sem detalhe"}{" "}
                          <span className="text-base-content/70">
                            ({v.by}, {hour(v.since!)})
                          </span>
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-expanded={editing === v.id}
                      className="btn btn-ghost btn-sm min-h-11"
                      onClick={() => setEditing(editing === v.id ? null : v.id)}
                    >
                      {editing === v.id ? "Fechar" : "Mudar situação"}
                    </button>
                  </div>
                  {editing === v.id && (
                    <VenueForm
                      v={v}
                      busy={busy}
                      onSave={async (state, note) => {
                        if (await act(() => setVenueStatus(d.event.id, v.id, state, note), `${v.name} atualizada.`)) setEditing(null);
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-base-content/70">
              Nenhum local cadastrado. Eles vêm das mesas, das salas de avaliação e do{" "}
              <Link className="link font-semibold" href={`/hub/${d.event.id}/cronograma`}>
                Cronograma
              </Link>
              .
            </p>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
        <Panel
          title="Cronograma"
          action={
            <Link href={`/hub/${d.event.id}/cronograma`} className="btn btn-ghost btn-sm min-h-11">
              Abrir <ArrowRight size={15} aria-hidden />
            </Link>
          }
        >
          {agenda.length ? (
            <ol className="-my-2 divide-y divide-base-300">
              {agenda.map((e) => (
                <li key={e.id} className="flex items-baseline gap-3 py-2.5">
                  <span className="w-12 shrink-0 font-mono text-sm tabular-nums">{hour(e.from!)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold leading-snug">{e.title}</span>
                    <span className="block break-words text-sm text-base-content/70">
                      {e.venueIds.flatMap((x) => venues.find((v) => v.id === x)?.name ?? []).join(", ")}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-sm font-semibold ${e.status === "late" ? "text-error" : e.status === "running" ? "text-success" : "text-base-content/70"}`}
                  >
                    {e.status === "late"
                      ? "Atrasada"
                      : e.status === "running"
                        ? "Agora"
                        : e.status === "suspended"
                          ? "Suspensa"
                          : `em ${Math.max(1, Math.round((e.from! - d.now) / 60_000))} min`}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-base-content/70">Nada com horário nas próximas horas.</p>
          )}
        </Panel>

        <div id="equipe" className="scroll-mt-28">
          <Panel title="Árbitros e avaliadores">
            {d.stations.length ? (
              <ul className="-my-2 divide-y divide-base-300">
                {d.stations.map((s) => {
                  const on = isOnline(s, d.now);
                  return (
                    <li key={s.whoId} className="flex items-baseline gap-3 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-semibold leading-snug">{s.label}</span>
                        <span className="block break-words text-sm text-base-content/70">
                          {on
                            ? s.detail || (s.kind === "mesa" ? "Pronta para a próxima" : "Sem sessão aberta")
                            : s.seenAt
                              ? `Último sinal às ${hour(s.seenAt)}`
                              : "Ainda não entrou"}
                          {s.queued > 0 && `, ${s.queued} ${s.queued === 1 ? "envio guardado" : "envios guardados"} no aparelho`}
                        </span>
                      </span>
                      <span className={`shrink-0 text-sm font-semibold ${on ? (s.busy ? "" : "text-success") : "text-base-content/70"}`}>
                        {on ? (s.busy ? "Ocupada" : "Livre") : "Fora"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-base-content/70">Nenhuma mesa ou sala cadastrada.</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function line(v: VenueHealth, hour: (ms: number) => string) {
  const parts = [
    v.current && `Agora: ${v.current.title}`,
    v.next && (v.next.status === "late" ? `Esperando: ${v.next.title}, das ${hour(v.next.from!)}` : `A seguir: ${v.next.title}, às ${hour(v.next.from!)}`),
  ].filter(Boolean);
  return parts.length ? parts.join(". ") : "Nada marcado para hoje";
}

function Figure({ label, value, of, hint, href }: { label: string; value: string; of?: number; hint?: string; href: string }) {
  return (
    <div className="relative border-base-300 p-4 not-first:border-l max-sm:nth-[3]:border-l-0 max-sm:nth-[n+3]:border-t sm:px-5">
      <dt className="text-sm text-base-content/70">
        <a href={href} className="after:absolute after:inset-0 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
          {label}
        </a>
      </dt>
      <dd className="mt-1 text-3xl font-black tabular-nums leading-none">
        {value}
        {of !== undefined && <span className="text-base font-semibold text-base-content/70"> de {of}</span>}
      </dd>
      {hint && <dd className="sr-only">{hint}</dd>}
    </div>
  );
}

function VenueForm({ v, busy, onSave }: { v: VenueHealth; busy: boolean; onSave: (s: VenueState | null, note: string) => void }) {
  const [state, setState] = useState<VenueState | "">(v.state ?? "");
  const [note, setNote] = useState(v.note);
  return (
    <form
      className="mt-3 space-y-3 rounded-tl-xl rounded-br-xl bg-base-200/60 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(state || null, note);
      }}
    >
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Situação de {v.name}</legend>
        {(
          [
            ["", "Funcionando"],
            ["attention", "Pede atenção"],
            ["down", "Parada"],
          ] as const
        ).map(([k, label]) => (
          <label
            key={k}
            className={`btn btn-sm min-h-11 has-focus-visible:outline-2 has-focus-visible:outline-primary ${state === k ? "btn-neutral" : "btn-outline"}`}
          >
            <input type="radio" name={`s-${v.id}`} className="sr-only" checked={state === k} onChange={() => setState(k)} />
            {label}
          </label>
        ))}
      </fieldset>
      {state && (
        <input
          aria-label="O que aconteceu"
          maxLength={140}
          placeholder="Ex.: mesa com o tapete solto, previsão de 10 min"
          className="input input-bordered w-full"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      )}
      <button className={`btn btn-primary btn-sm min-h-11 ${cornerBtn}`} disabled={busy}>
        Salvar
      </button>
    </form>
  );
}
