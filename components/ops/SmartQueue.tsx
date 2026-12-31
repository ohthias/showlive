"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, Check, CircleAlert, ListChecks, Search, Tv, UserX } from "lucide-react";
import { callForEntry, markForEntry } from "@/app/actions/ops";
import { postMessage } from "@/app/actions/settings";
import { cornerBtn, EmptyState } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { useOps } from "@/hooks/useOps";
import { hourOf, minutesText } from "@/lib/ops/health";
import { buildQueue, LEAD_OPTIONS, queueTotals, staleEntries, type Advice, type QueueRow, type QueueTeam, type TeamState } from "@/lib/ops/queue";
import type { CallStatus, OpsData } from "@/lib/ops/types";
import { StaleNotice } from "./parts";

const ADVICE: Record<Advice, string> = {
  start: "Todas prontas, pode começar",
  call: "Hora de chamar",
  recall: "Ninguém respondeu, chame de novo",
  search: "Falta equipe, procure",
  waiting: "Chamadas, esperando chegar",
  later: "Ainda não é a vez",
};
const STATE: Record<TeamState, string> = {
  ready: "Não chamada",
  called: "Chamada",
  here: "Na fila",
  absent: "Ausente",
  not_arrived: "Não chegou ao evento",
  busy: "Em outro lugar",
};
type Filter = "all" | "act" | "missing" | "clash";

export function SmartQueue({ initial, isAdmin }: { initial: OpsData; isAdmin: boolean }) {
  const { data, offline, reload, patch, nowMs } = useOps(initial);
  const [lead, setLead] = useState(15);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const { addToast } = useToast();
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem("showlive:fila-antecedencia"));
      if ((LEAD_OPTIONS as readonly number[]).includes(v)) setLead(v);
    } catch {}
  }, []);
  const d = { ...data, now: nowMs() };
  const rows = buildQueue(d, lead);
  const totals = queueTotals(rows);
  const hour = (ms: number) => hourOf(ms, d.timezone);
  const term = q.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (filter === "all" ||
        (filter === "act"
          ? r.callIds.length > 0 || r.advice === "start"
          : filter === "missing"
            ? r.teams.some((t) => t.state === "absent" || t.state === "not_arrived")
            : r.teams.some((t) => t.clash))) &&
      (!term || `${r.title} ${r.venues.join(" ")} ${r.teams.map((t) => `${t.name} ${t.number ?? ""}`).join(" ")}`.toLowerCase().includes(term)),
  );

  const ref = (r: QueueRow) => ({ entryId: r.id, title: r.title, place: r.venues.join(", ") });
  const run = async (key: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>, msg?: string) => {
    setBusy(key);
    try {
      const x = await fn();
      if (!x.ok) addToast(x.error, "error", 6000);
      else if (msg) addToast(msg, "success", 2500);
    } catch {
      addToast("Sem conexão. A marcação não foi salva.", "error");
    } finally {
      setBusy(null);
      void reload();
    }
  };
  const local = (r: QueueRow, ids: string[], status: CallStatus | null) =>
    patch((x) => ({
      ...x,
      calls: [
        ...x.calls.filter((c) => c.entryId !== r.id || !ids.includes(c.teamId)),
        ...(status
          ? ids.map((teamId) => ({
              entryId: r.id,
              teamId,
              status,
              times: (x.calls.find((c) => c.entryId === r.id && c.teamId === teamId)?.times ?? 0) + (status === "called" ? 1 : 0),
              calledAt: nowMs(),
              by: "",
            }))
          : []),
      ],
    }));
  const call = (r: QueueRow, ids: string[]) => {
    local(r, ids, "called");
    void run(r.id, () => callForEntry(d.event.id, ref(r), ids), ids.length === 1 ? "Equipe chamada." : "Equipes chamadas.");
  };
  const mark = (r: QueueRow, t: QueueTeam, status: CallStatus | null) => {
    local(r, [t.id], status);
    void run(`${r.id}${t.id}`, () => markForEntry(d.event.id, ref(r), t.id, status));
  };
  const toScreen = (r: QueueRow) => {
    const who = r.teams.filter((t) => t.state !== "here").map((t) => t.name);
    void run(
      `tv${r.id}`,
      () => postMessage(d.event.id, `${r.venues[0] ? `${r.venues.join(", ")}: ` : `${r.title}: `}${who.join(", ")}`, { tone: "alert", minutes: 5 }),
      "Aviso no telão por 5 minutos.",
    );
  };

  const old = staleEntries(d).filter((e) => e.teamIds.length).length;
  const FILTERS: [Filter, string, number | null][] = [
    ["all", "Todos", null],
    ["act", "Para agir", rows.filter((r) => r.callIds.length || r.advice === "start").length],
    ["missing", "Equipe faltando", totals.missing],
    ["clash", "Conflito", totals.clashes],
  ];

  return (
    <div className="space-y-4">
      <StaleNotice show={offline} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black tracking-tight sm:text-2xl">Fila</h2>
          <p className="text-sm text-base-content/70">
            {totals.toCall ? `${totals.toCall} ${totals.toCall === 1 ? "equipe para chamar" : "equipes para chamar"} agora.` : "Ninguém para chamar agora."}
            {d.arrived === null && " O credenciamento não está em uso: a fila não sabe quem ainda não chegou."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          Chamar com
          <select
            className="select select-bordered select-sm min-h-11 w-auto"
            value={lead}
            onChange={(e) => {
              setLead(Number(e.target.value));
              try {
                localStorage.setItem("showlive:fila-antecedencia", e.target.value);
              } catch {}
            }}
          >
            {LEAD_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
          antes
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-2 rounded-tl-lg rounded-br-lg border border-base-content/25 bg-base-100 px-3">
          <Search size={16} aria-hidden className="shrink-0 text-base-content/60" />
          <input
            type="search"
            aria-label="Procurar na fila"
            placeholder="Equipe, partida ou arena"
            className="h-11 w-full min-w-0 bg-transparent outline-none"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div role="group" aria-label="Filtrar" className="flex flex-wrap gap-2">
          {FILTERS.map(([k, label, n]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={`btn btn-sm min-h-11 ${filter === k ? "btn-neutral" : "btn-outline"}`}
            >
              {label}
              {n ? <span className="font-mono">{n}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {old > 0 && (
        <p className="text-sm">
          {old === 1 ? "1 horário venceu" : `${old} horários venceram`} há mais de 1h30 sem registro e saíram da fila.{" "}
          <Link className="link font-semibold" href={`/hub/${d.event.id}/cronograma`}>
            Conferir no cronograma
          </Link>
        </p>
      )}
      {!rows.length ? (
        <EmptyState
          icon={<ListChecks size={22} />}
          title="Nada na fila"
          text="A fila é montada com as partidas, as sessões de avaliação e as atividades do cronograma que têm equipes. Também mostra quem falta na rodada atual."
        >
          <Link href={`/hub/${d.event.id}/cronograma`} className="btn btn-outline mt-4 min-h-11">
            Abrir cronograma
          </Link>
        </EmptyState>
      ) : !shown.length ? (
        <p className="rounded-tl-2xl rounded-br-2xl border border-dashed border-base-content/25 p-6 text-center text-sm">Nenhum compromisso com esse filtro.</p>
      ) : (
        <ol className="space-y-3">
          {shown.slice(0, 40).map((r) => {
            const hot = r.advice === "search" || (r.inMin !== null && r.inMin < 0 && !r.running);
            return (
              <li
                key={r.id}
                className={`rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border bg-base-100 ${hot ? "border-2 border-error" : r.callIds.length ? "border-2 border-primary" : "border-base-300"}`}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                  <div className="w-16 shrink-0">
                    <p className="font-mono text-lg font-bold tabular-nums leading-tight">{r.from ? hour(r.from) : "Sem hora"}</p>
                    {r.inMin !== null && (
                      <p className={`text-xs ${r.inMin < 0 && !r.running ? "font-semibold text-error" : "text-base-content/70"}`}>
                        {r.running ? "Agora" : r.inMin < 0 ? `há ${minutesText(-r.inMin)}` : r.inMin === 0 ? "já" : `em ${minutesText(r.inMin)}`}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="break-words font-bold leading-snug">{r.title}</p>
                    <p className="break-words text-sm text-base-content/70">
                      {r.venues.length ? `${r.venues.join(", ")}. ` : ""}
                      {r.running ? "Em andamento" : ADVICE[r.advice]}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isAdmin && d.event.status === "live" && r.callIds.length === 0 && r.advice !== "later" && r.advice !== "start" && !r.running && (
                      <button type="button" className="btn btn-outline btn-sm min-h-11" disabled={busy === `tv${r.id}`} onClick={() => toScreen(r)}>
                        <Tv size={15} aria-hidden /> Avisar no telão
                      </button>
                    )}
                    {r.callIds.length > 0 && (
                      <button
                        type="button"
                        className={`btn btn-primary btn-sm min-h-11 ${cornerBtn}`}
                        disabled={busy === r.id}
                        onClick={() => call(r, r.callIds)}
                      >
                        <BellRing size={15} aria-hidden />{" "}
                        {r.advice === "recall" ? "Chamar de novo" : r.callIds.length === 1 ? "Chamar equipe" : `Chamar ${r.callIds.length} equipes`}
                      </button>
                    )}
                  </div>
                </div>
                {(r.venueDown || r.swap) && (
                  <div className="space-y-1 border-t border-base-300 px-4 py-3 text-sm">
                    {r.venueDown && (
                      <p className="flex items-start gap-2 font-semibold">
                        <CircleAlert size={17} aria-hidden className="mt-0.5 shrink-0" /> {r.venueDown} está marcada como parada.
                      </p>
                    )}
                    {r.swap && (
                      <p>
                        Dá para adiantar <b>{r.swap.title}</b>, das {hour(r.swap.from)}: as equipes estão livres.{" "}
                        {isAdmin && (
                          <Link className="link font-semibold" href={`/hub/${d.event.id}/assistente`}>
                            Ver a troca
                          </Link>
                        )}
                      </p>
                    )}
                  </div>
                )}
                <ul className="divide-y divide-base-300 border-t border-base-300">
                  {r.teams.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
                      <div className="min-w-0 flex-1 basis-44">
                        <p className="break-words font-semibold leading-snug">
                          {t.number && <span className="mr-1.5 font-mono text-sm text-base-content/70">{t.number}</span>}
                          {t.name}
                        </p>
                        <p
                          className={`text-sm ${t.state === "absent" || t.state === "not_arrived" ? "font-semibold text-error" : t.state === "here" ? "font-semibold text-success" : "text-base-content/70"}`}
                        >
                          {STATE[t.state]}
                          {t.call && t.state === "called" && ` ${t.call.times > 1 ? `${t.call.times} vezes, a última ` : ""}às ${hour(t.call.at)}`}
                        </p>
                        {t.clash && (
                          <p className="break-words text-sm">
                            {t.clash.now ? "Está em" : t.clash.overlap ? "Mesmo horário que" : "Intervalo curto com"} {t.clash.title}, das {hour(t.clash.from)}{" "}
                            às {hour(t.clash.to)}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          aria-pressed={t.state === "here"}
                          className={`btn btn-sm min-h-11 ${t.state === "here" ? "btn-success" : "btn-outline"}`}
                          disabled={busy === `${r.id}${t.id}`}
                          onClick={() => mark(r, t, t.state === "here" ? null : "here")}
                        >
                          <Check size={15} aria-hidden /> Chegou<span className="sr-only"> {t.name}</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={t.state === "absent"}
                          className={`btn btn-sm min-h-11 ${t.state === "absent" ? "btn-error" : "btn-ghost"}`}
                          disabled={busy === `${r.id}${t.id}`}
                          onClick={() => mark(r, t, t.state === "absent" ? null : "absent")}
                        >
                          <UserX size={15} aria-hidden /> Ausente<span className="sr-only"> {t.name}</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
