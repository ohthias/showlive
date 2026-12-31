"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleDashed, ClipboardCopy, Search, TriangleAlert, Users, WifiOff } from "lucide-react";
import { checkTeam, checkTeamByLink } from "@/app/actions/checkin";
import { cn, Segmented, ToolButton, ToolEmpty, ToolInput } from "@/components/stage";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { useCheckinOutbox, withQueued } from "@/hooks/useCheckinOutbox";
import { useOfflinePage } from "@/hooks/useOfflinePage";
import { stateOf, type CheckinData, type CheckinPatch, type CheckinState, type CheckinTeam } from "@/lib/checkin/checkin";

const STATE: Record<CheckinState, { label: string; cls: string; icon: typeof Check }> = {
  missing: { label: "Não chegou", cls: "text-base-content/70", icon: CircleDashed },
  pending: { label: "Com pendência", cls: "text-[color-mix(in_oklab,var(--color-warning)_50%,var(--color-base-content))]", icon: TriangleAlert },
  ready: { label: "Pronta", cls: "text-success", icon: Check },
};
export type CheckinSource = { eventId: string } | { slug: string };

/** Lista de chegada, para o hub e para o link dos voluntários. */
export function CheckinBoard({ source, initial, timeZone = "America/Sao_Paulo" }: { source: CheckinSource; initial: CheckinData; timeZone?: string }) {
  const [server, setData] = useState(initial);
  const [status, setStatus] = useState<"ok" | "offline" | "gone">("ok");
  const [filter, setFilter] = useState<"all" | CheckinState>("all");
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const { addToast } = useToast();
  const confirm = useConfirm();
  const link = "slug" in source ? source.slug : null;
  const url = "slug" in source ? `/api/credenciamento/${source.slug}` : `/api/credenciamento/evento/${source.eventId}`;
  const writing = useRef(0);
  const outbox = useCheckinOutbox(source, name);
  const data = withQueued(server, outbox.items);
  useOfflinePage("/credenciamento/");

  useEffect(() => setData(initial), [initial]);
  useEffect(() => {
    try {
      setName(localStorage.getItem("showlive:checkin-nome") ?? "");
    } catch {}
  }, []);

  const load = useCallback(async () => {
    const sent = await outbox.sync();
    if (sent.length) setData((d) => withQueued(d, sent));
    const before = writing.current;
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (r.status === 404 || r.status === 403) return setStatus("gone");
      if (!r.ok) throw new Error();
      const next = await r.json();
      setStatus("ok");
      // Uma leitura feita antes do último toque não desfaz o que já está na tela.
      if (before === writing.current) setData(next);
    } catch {
      setStatus("offline");
    }
  }, [url, outbox.sync]);
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && void load();
    const id = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      window.removeEventListener("online", tick);
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  const send = async (t: CheckinTeam, patch: CheckinPatch) => {
    // Com algo na fila, o novo toque entra atrás: a ordem dos toques é a que vale.
    if (!navigator.onLine || outbox.items.length) {
      if (!outbox.add(t.id, patch)) addToast(`Sem conexão, e este aparelho não conseguiu guardar a mudança em ${t.name}.`, "error", 8000);
      return;
    }
    writing.current++;
    setBusy((b) => new Set(b).add(t.id));
    // Resposta na hora; se o servidor recusar, a próxima leitura corrige.
    setData((d) => ({
      ...d,
      teams: d.teams.map((x) =>
        x.id !== t.id
          ? x
          : {
              ...x,
              arrivedAt: patch.arrived === false ? null : patch.arrived || patch.step?.on ? (x.arrivedAt ?? Date.now()) : x.arrivedAt,
              done: patch.step ? { ...x.done, [patch.step.id]: patch.step.on } : x.done,
              people: patch.people !== undefined ? patch.people : x.people,
              note: patch.note ?? x.note,
            },
      ),
    }));
    try {
      const r = link ? await checkTeamByLink(link, t.id, patch, name) : await checkTeam((source as { eventId: string }).eventId, t.id, patch);
      if (!r.ok) addToast(r.error, "error", 5000);
    } catch {
      // Repetir é seguro: se o servidor recebeu e só a resposta se perdeu, o resultado é o mesmo.
      if (!outbox.add(t.id, patch)) addToast(`Sem conexão: a mudança em ${t.name} não foi salva.`, "error", 6000);
    } finally {
      writing.current++;
      setBusy((b) => {
        const n = new Set(b);
        n.delete(t.id);
        return n;
      });
      void load();
    }
  };

  if (status === "gone") return <ToolEmpty title="Este link foi desativado" description="Peça o endereço atual à organização." />;

  const count = { missing: 0, pending: 0, ready: 0 };
  for (const t of data.teams) count[stateOf(t, data.steps)]++;
  const arrived = data.teams.length - count.missing;
  const people = data.teams.reduce((n, t) => n + (t.arrivedAt ? (t.people ?? 0) : 0), 0);
  const term = q.trim().toLowerCase();
  const list = data.teams.filter((t) => (filter === "all" || stateOf(t, data.steps) === filter) && (!term || `${t.number ?? ""} ${t.name} ${t.organization ?? ""}`.toLowerCase().includes(term)));
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone });
  const pct = data.teams.length ? Math.round((arrived / data.teams.length) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-base-300 bg-base-100 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-2xl font-black tabular-nums" aria-live="polite">
            {arrived} de {data.teams.length} <span className="text-base font-semibold">equipes chegaram</span>
          </p>
          <p className="flex flex-wrap items-center gap-3 text-sm text-base-content/70">
            {people > 0 && (
              <span className="inline-flex items-center gap-1">
                <Users size={14} aria-hidden /> {people} pessoas
              </span>
            )}
            {status === "offline" && (
              <span role="status" className="inline-flex items-center gap-1 font-semibold">
                <WifiOff size={14} aria-hidden /> Sem conexão
              </span>
            )}
            {outbox.items.length > 0 && (
              <span role="status" className="font-semibold">
                {outbox.items.length === 1 ? "1 mudança guardada" : `${outbox.items.length} mudanças guardadas`} neste aparelho{outbox.blocked ? `. ${outbox.blocked}` : ""}
              </span>
            )}
          </p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-base-300" aria-hidden>
          <div className="h-full bg-success transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ToolInput className="h-10 min-w-0 flex-1 basis-52" type="search" icon={<Search />} aria-label="Buscar equipe" placeholder="Número, nome ou escola" value={q} onChange={(e) => setQ(e.target.value)} />
        <Segmented
          label="Filtrar"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todas" },
            { value: "missing", label: `Faltam ${count.missing}` },
            { value: "pending", label: `Pendência ${count.pending}` },
            { value: "ready", label: `Prontas ${count.ready}` },
          ]}
        />
        {count.missing > 0 && (
          <ToolButton
            icon={<ClipboardCopy />}
            onClick={() =>
              navigator.clipboard.writeText(data.teams.filter((t) => t.arrivedAt === null).map((t) => (t.number ? `${t.number} · ${t.name}` : t.name)).join("\n")).then(
                () => addToast("Lista de quem falta copiada.", "success", 2000),
                () => addToast("Não deu para copiar neste aparelho.", "warning"),
              )
            }
          >
            Copiar quem falta
          </ToolButton>
        )}
      </div>
      {link && (
        <label className="flex items-center gap-2 text-sm">
          <span className="shrink-0 text-base-content/70">Seu nome</span>
          <ToolInput
            className="max-w-60"
            value={name}
            maxLength={30}
            placeholder="Fica no registro"
            onChange={(e) => {
              setName(e.target.value);
              try {
                localStorage.setItem("showlive:checkin-nome", e.target.value);
              } catch {}
            }}
          />
        </label>
      )}

      {!data.teams.length ? (
        <ToolEmpty title="Nenhuma equipe cadastrada" description="Cadastre as equipes do evento em Equipes." />
      ) : !list.length ? (
        <ToolEmpty title="Nenhuma equipe com esse filtro" />
      ) : (
        <ul className="divide-y divide-base-300 overflow-hidden rounded-lg border border-base-300 bg-base-100">
          {list.map((t) => {
            const st = stateOf(t, data.steps);
            const { icon: Icon, label, cls } = STATE[st];
            const more = open === t.id;
            return (
              <li key={t.id} className="px-3 py-3 sm:px-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="font-bold leading-snug">
                      {t.number && <span className="mr-1.5 font-mono text-sm text-base-content/60">{t.number}</span>}
                      {t.name}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-base-content/70">
                      <span className={cn("inline-flex items-center gap-1 font-semibold", cls)}>
                        <Icon size={13} aria-hidden /> {label}
                      </span>
                      {t.arrivedAt !== null && <span>às {time.format(t.arrivedAt)}{t.by && `, por ${t.by}`}</span>}
                      {t.organization && <span>{t.organization}</span>}
                      {t.people !== null && <span>{t.people} pessoas</span>}
                    </p>
                    {t.note && <p className="mt-0.5 text-xs">{t.note}</p>}
                  </div>
                  <ToolButton size="md" variant="ghost" aria-expanded={more} aria-label={`Detalhes de ${t.name}`} onClick={() => setOpen(more ? null : t.id)}>
                    {more ? "Fechar" : "Detalhes"}
                  </ToolButton>
                  {t.arrivedAt === null && (
                    <ToolButton size="md" variant="primary" icon={<Check />} disabled={busy.has(t.id)} aria-label={`${t.name} chegou`} onClick={() => void send(t, { arrived: true })}>
                      Chegou
                    </ToolButton>
                  )}
                </div>
                {(t.arrivedAt !== null || more) && data.steps.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Conferência de ${t.name}`}>
                    {data.steps.map((s) => {
                      const on = !!t.done[s.id];
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={on}
                          disabled={busy.has(t.id)}
                          onClick={() => void send(t, { step: { id: s.id, on: !on } })}
                          className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium disabled:opacity-60", on ? "border-success/50 bg-success/12 text-success" : "border-base-300 hover:border-base-content/30")}
                        >
                          {on ? <Check size={14} aria-hidden /> : <CircleDashed size={14} aria-hidden />} {s.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                {more && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="w-28">
                      <span className="mb-1 block text-xs text-base-content/70">Pessoas</span>
                      <ToolInput type="number" inputMode="numeric" min={0} max={200} defaultValue={t.people ?? ""} onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== t.people) void send(t, { people: v }); }} />
                    </label>
                    <label className="min-w-0 flex-1 basis-52">
                      <span className="mb-1 block text-xs text-base-content/70">Observação</span>
                      <ToolInput maxLength={200} defaultValue={t.note} placeholder="Ex.: falta a autorização da Bia" onBlur={(e) => e.target.value.trim() !== t.note && void send(t, { note: e.target.value })} />
                    </label>
                    {t.arrivedAt !== null && (
                      <ToolButton
                        variant="danger"
                        disabled={busy.has(t.id)}
                        onClick={async () => {
                          const ok = await confirm({ title: `Desfazer a chegada de ${t.name}?`, message: "O que já foi conferido continua marcado.", confirmLabel: "Desfazer" });
                          if (ok !== false) void send(t, { arrived: false });
                        }}
                      >
                        Desfazer chegada
                      </ToolButton>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
