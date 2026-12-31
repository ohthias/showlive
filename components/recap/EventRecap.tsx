"use client";

import "@/app/recap.css";
import { useState, useTransition } from "react";
import { Copy, Plus, Printer, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { addRecapNote, deleteRecapNote } from "@/app/actions/recap";
import { IconButton, InfoTile, InlineAlert, Segmented, ToolButton, ToolSelect } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";
import { AREA_IDS, AREAS, NOTE_KINDS, NOTE_MAX, recapText, type Area, type AreaRecap, type Bar, type Finding, type NoteKind, type Recap, type RecapNote, type TimelineDay } from "@/lib/recap/recap";

interface Props {
  eventId: string;
  eventName: string;
  finished: boolean;
  recap: Recap;
  notes: RecapNote[];
  podium: { name: string; value: string }[];
  teams: number;
}

/** Pontos altos e baixos do evento, quesito por quesito. */
export function EventRecap({ eventId, eventName, finished, recap, notes, podium, teams }: Props) {
  const { addToast } = useToast();
  const [pending, start] = useTransition();
  const next = notes.filter((n) => n.kind === "next");
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: () => void) =>
    start(async () => {
      try {
        const r = await fn();
        if (!r.ok) return addToast(r.error ?? "Algo deu errado.", "error");
        done?.();
      } catch {
        addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
      }
    });
  const remove = (id: string) => act(() => deleteRecapNote(eventId, id));
  const copy = () =>
    navigator.clipboard.writeText(recapText(`Resumo: ${eventName}`, recap, notes)).then(
      () => addToast("Resumo copiado.", "success", 2000),
      () => addToast("O navegador não deixou copiar. Use Imprimir.", "warning"),
    );
  const detailed = recap.areas.filter((a) => a.hasData);

  return (
    <article className="recap-sheet space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-black tracking-tight">Resumo do evento</h2>
          <p className="text-[13px] text-base-content/70">
            <span className="hidden print:inline">{eventName}. </span>
            {recap.period ? `Competição em ${recap.period}.` : "Ainda não há resultados."}
          </p>
        </div>
        <div className="recap-noprint flex gap-2">
          <ToolButton icon={<Copy />} onClick={copy}>
            Copiar texto
          </ToolButton>
          <ToolButton icon={<Printer />} onClick={() => window.print()}>
            Imprimir ou PDF
          </ToolButton>
        </div>
      </header>

      {!finished && (
        <InlineAlert type="warning" title="Resumo parcial" className="recap-keep">
          O evento ainda não foi encerrado. Os números mudam a cada resultado.
        </InlineAlert>
      )}

      <div className="recap-keep grid grid-cols-2 gap-2 sm:grid-cols-4">
        <InfoTile label="Equipes" value={teams} />
        {[0, 1, 2].map((i) => (
          <InfoTile key={i} label={`${i + 1}º lugar`} value={<span className="block text-base leading-tight [overflow-wrap:anywhere]">{podium[i]?.name ?? "—"}</span>} hint={podium[i]?.value} />
        ))}
      </div>

      <Board recap={recap} notes={notes} />

      {recap.timeline.length > 0 && <Timeline days={recap.timeline} />}

      {detailed.map((a) => (
        <AreaDetail key={a.area} data={a} />
      ))}

      <section>
        <h3 className="font-black tracking-tight">Anotações da organização</h3>
        <p className="recap-noprint mb-3 text-[13px] text-base-content/70">O que os números não mostram: som, alimentação, público, voluntários.</p>
        <NoteForm pending={pending} onAdd={(area, kind, text, done) => act(() => addRecapNote(eventId, area, kind, text), done)} />
        {(["high", "low"] as const).map((kind) => (
          <NoteList key={kind} title={kind === "high" ? "Pontos altos" : "Pontos baixos"} notes={notes.filter((n) => n.kind === kind)} pending={pending} onRemove={remove} />
        ))}
        <NoteList title={NOTE_KINDS.next} notes={next} pending={pending} onRemove={remove} />
      </section>
    </article>
  );
}

const TONE = {
  high: { label: "Ponto alto", icon: ThumbsUp, cls: "text-success" },
  low: { label: "Ponto baixo", icon: ThumbsDown, cls: "text-error" },
} as const;

/** Um alto e um baixo por quesito: a leitura de um minuto. */
function Board({ recap, notes }: { recap: Recap; notes: RecapNote[] }) {
  const cell = (a: AreaRecap, tone: "high" | "low") => {
    const f = a.findings.find((x) => x.tone === tone);
    if (f) return <FindingText f={f} />;
    const note = notes.find((n) => n.area === a.area && n.kind === tone);
    if (note) return <span className="block text-[13px] [overflow-wrap:anywhere]">{note.text}</span>;
    return <span className="text-[13px] text-base-content/60">{a.hasData ? (tone === "high" ? "Nenhum destaque" : "Nada registrado") : "—"}</span>;
  };
  return (
    <section>
      <h3 className="mb-2 font-black tracking-tight">Altos e baixos por quesito</h3>
      <div className="overflow-hidden rounded-lg border border-base-300 bg-base-100">
        <div className="hidden grid-cols-[11rem_1fr_1fr] gap-4 border-b border-base-300 px-4 py-2 text-[13px] font-semibold sm:grid print:grid">
          <span>Quesito</span>
          {(["high", "low"] as const).map((t) => {
            const { icon: Icon, label, cls } = TONE[t];
            return (
              <span key={t} className="flex items-center gap-1.5">
                <Icon size={14} className={cls} aria-hidden /> {label}
              </span>
            );
          })}
        </div>
        <ul className="divide-y divide-base-300">
          {recap.areas.map((a) => {
            const used = a.hasData || notes.some((n) => n.area === a.area && n.kind !== "next");
            return (
              <li key={a.area} className="recap-keep grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[11rem_1fr_1fr] print:grid-cols-[11rem_1fr_1fr]">
                <h4 className="text-[13px] font-bold">{AREAS[a.area].label}</h4>
                {used ? (
                  (["high", "low"] as const).map((t) => {
                    const { icon: Icon, label, cls } = TONE[t];
                    return (
                      <div key={t} className="flex min-w-0 gap-2">
                        <Icon size={14} className={`mt-0.5 shrink-0 sm:hidden print:hidden ${cls}`} aria-hidden />
                        <div className="min-w-0">
                          <span className="sr-only">{label}: </span>
                          {cell(a, t)}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-[13px] text-base-content/60 sm:col-span-2 print:col-span-2">{AREAS[a.area].empty}</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function FindingText({ f }: { f: Finding }) {
  return (
    <span className="block min-w-0 [overflow-wrap:anywhere]">
      <span className="block text-[12px] text-base-content/70">{f.title}</span>
      <span className="block text-[15px] font-bold leading-snug">{f.value}</span>
      {f.detail && <span className="block text-[12px] text-base-content/70">{f.detail}</span>}
    </span>
  );
}

function AreaDetail({ data: a }: { data: AreaRecap }) {
  return (
    <section className="border-t border-base-300 pt-5">
      <div className="recap-keep recap-head">
        <h3 className="font-black tracking-tight">{AREAS[a.area].label}</h3>
        {a.stats.length > 0 && (
          <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            {a.stats.map((s) => (
              <div key={s.label} className="flex gap-1.5">
                <dt className="text-base-content/70">{s.label}</dt>
                <dd className="font-bold tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 print:grid-cols-2">
        {(["high", "low"] as const).map((t) => {
          const list = a.findings.filter((f) => f.tone === t);
          const { icon: Icon, cls } = TONE[t];
          return (
            <div key={t} className="min-w-0">
              <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
                <Icon size={14} className={cls} aria-hidden /> {t === "high" ? "Pontos altos" : "Pontos baixos"}
              </h4>
              {list.length ? (
                <ul className="mt-1.5 space-y-2.5">
                  {list.map((f) => (
                    <li key={f.title} className="recap-keep">
                      <FindingText f={f} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-[13px] text-base-content/60">{t === "high" ? "Nenhum destaque." : "Nada registrado."}</p>
              )}
            </div>
          );
        })}
      </div>
      {a.bars?.map((b) => (
        <Bars key={b.title} {...b} />
      ))}
    </section>
  );
}

const FOLD = 8;

function Bars({ title, items }: { title: string; items: Bar[] }) {
  const [all, setAll] = useState(false);
  // Fechada, mostra as pontas: as mais altas e as mais baixas.
  const folded = !all && items.length > FOLD;
  return (
    <div className="mt-5">
      <h4 className="mb-2 text-[13px] font-semibold">{title}</h4>
      <ul className="space-y-1.5">
        {items.map((b, i) => (
          <li
            key={b.label}
            title={b.detail}
            className={`recap-keep grid-cols-[minmax(0,1fr)_3rem] items-center gap-x-3 gap-y-0.5 text-[12px] sm:grid-cols-[minmax(0,17rem)_1fr_3rem] print:grid print:grid-cols-[17rem_1fr_3rem] ${folded && i >= FOLD / 2 && i < items.length - FOLD / 2 ? "hidden" : "grid"} ${folded && i === items.length - FOLD / 2 ? "mt-3 border-t border-dashed border-base-300 pt-3 print:mt-0 print:border-0 print:pt-0" : ""}`}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{b.label}</span>
            <span className="order-3 col-span-2 h-2.5 sm:order-none sm:col-span-1 print:order-none print:col-span-1" aria-hidden>
              <span className="block h-full rounded-r bg-secondary" style={{ width: `${b.percent}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums">{Math.round(b.percent)}%</span>
            <span className="sr-only">{b.detail}</span>
          </li>
        ))}
      </ul>
      {items.length > FOLD && (
        <button type="button" className="recap-noprint mt-2 text-[13px] font-semibold text-base-content/75 underline underline-offset-2 hover:text-base-content" onClick={() => setAll((v) => !v)}>
          {all ? "Mostrar só as pontas" : `Mostrar as ${items.length}`}
        </button>
      )}
    </div>
  );
}

function Timeline({ days }: { days: TimelineDay[] }) {
  const max = Math.max(...days.flatMap((d) => d.buckets.map((b) => b.count)));
  const [on, setOn] = useState<string | null>(null);
  return (
    <section className="recap-keep">
      <h3 className="font-black tracking-tight">Resultados lançados a cada meia hora</h3>
      {days.map((d) => {
        const every = Math.ceil(d.buckets.length / 8);
        const peak = d.buckets.findIndex((b) => b.count === max);
        return (
          <figure key={d.label} className="mt-3">
            {days.length > 1 && <figcaption className="text-[13px] font-semibold">{d.label}</figcaption>}
            <div className="flex h-36 max-w-3xl items-end gap-0.5 border-b border-base-300 pt-6">
              {d.buckets.map((b, i) => {
                const key = `${d.label} ${b.from}`;
                const shown = on === key || (on === null && i === peak);
                return (
                  <div key={b.from} className="relative flex h-full min-w-0 max-w-12 flex-1 items-end" onPointerEnter={() => setOn(key)} onPointerLeave={() => setOn(null)}>
                    <span className="block w-full rounded-t bg-secondary" style={{ height: `${(b.count / max) * 100}%` }} />
                    {shown && (
                      <span className={`pointer-events-none absolute z-10 whitespace-nowrap rounded bg-base-100 px-1 text-[12px] font-semibold tabular-nums ${i > d.buckets.length / 2 ? "right-0" : "left-0"}`} style={{ bottom: `calc(${(b.count / max) * 100}% + 2px)` }}>
                        {b.from}: {b.count}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex max-w-3xl gap-0.5" aria-hidden>
              {d.buckets.map((b, i) => (
                <span key={b.from} className="min-w-0 max-w-12 flex-1 overflow-visible whitespace-nowrap pt-1 text-[11px] tabular-nums text-base-content/70">
                  {i % every === 0 ? b.from : ""}
                </span>
              ))}
            </div>
            <table className="sr-only">
              <caption>Resultados por meia hora em {d.label}</caption>
              <tbody>
                {d.buckets.map((b) => (
                  <tr key={b.from}>
                    <th scope="row">{b.from}</th>
                    <td>{b.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
        );
      })}
    </section>
  );
}

function NoteForm({ pending, onAdd }: { pending: boolean; onAdd: (area: Area, kind: NoteKind, text: string, done: () => void) => void }) {
  const [area, setArea] = useState<Area>("geral");
  const [kind, setKind] = useState<NoteKind>("high");
  const [text, setText] = useState("");
  return (
    <form
      className="recap-noprint space-y-2 rounded-lg border border-base-300 bg-base-100 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onAdd(area, kind, text, () => setText(""));
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Segmented label="Tipo da anotação" value={kind} onChange={setKind} options={[{ value: "high", label: "Alto" }, { value: "low", label: "Baixo" }, { value: "next", label: "Próximo evento" }]} />
        <ToolSelect aria-label="Quesito" className="w-auto" value={area} onChange={(e) => setArea(e.target.value as Area)}>
          {AREA_IDS.map((a) => (
            <option key={a} value={a}>
              {AREAS[a].label}
            </option>
          ))}
        </ToolSelect>
      </div>
      <textarea aria-label="Anotação" className="textarea textarea-bordered w-full text-sm" rows={2} maxLength={NOTE_MAX} placeholder="Ex.: fila longa no almoço, faltou um segundo ponto de água" value={text} onChange={(e) => setText(e.target.value)} />
      <ToolButton type="submit" variant="primary" icon={<Plus />} disabled={pending || !text.trim()}>
        Adicionar
      </ToolButton>
    </form>
  );
}

function NoteList({ title, notes, pending, onRemove }: { title: string; notes: RecapNote[]; pending: boolean; onRemove: (id: string) => void }) {
  if (!notes.length) return null;
  return (
    <div className="mt-4">
      <h4 className="text-[13px] font-semibold">{title}</h4>
      <ul className="mt-1 divide-y divide-base-300">
        {notes.map((n) => (
          <li key={n.id} className="recap-keep flex items-start gap-3 py-2 text-[13px]">
            <div className="min-w-0 flex-1">
              <p className="[overflow-wrap:anywhere]">{n.text}</p>
              <p className="text-[12px] text-base-content/70">
                {AREAS[n.area].label}, por {n.by}
              </p>
            </div>
            <span className="recap-noprint">
              <IconButton label={`Apagar anotação: ${n.text.slice(0, 40)}`} icon={<Trash2 />} disabled={pending} onClick={() => onRemove(n.id)} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
