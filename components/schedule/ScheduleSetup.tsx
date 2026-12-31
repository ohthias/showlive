"use client";

import { useState, useTransition } from "react";
import { CalendarDays, Plus, X } from "lucide-react";
import { setupSchedule } from "@/app/actions/schedule";
import { IconButton, InlineAlert, ToolButton, ToolInput, ToolSelect } from "@/components/stage";
import { Panel } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { addDays, DEFAULT_TIMEZONE, hhmm, parseHhmm, TIMEZONES } from "@/lib/schedule/time";
import { Field } from "./parts";

type Row = { date: string; label: string; open: string; close: string };

/** Primeiro uso: os dias do evento. Datas já usadas em partidas e avaliações vêm preenchidas. */
export function ScheduleSetup({ eventId, suggestion }: { eventId: string; suggestion: { days: { date: string; open: number; close: number }[]; matches: number; sessions: number; venues: number } }) {
  const [rows, setRows] = useState<Row[]>(
    suggestion.days.length ? suggestion.days.map((d) => ({ date: d.date, label: "", open: hhmm(d.open), close: hhmm(d.close) })) : [{ date: "", label: "", open: "08:00", close: "18:00" }],
  );
  const [tz, setTz] = useState(DEFAULT_TIMEZONE);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const set = (i: number, p: Partial<Row>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const found = [suggestion.matches && `${suggestion.matches} partida(s)`, suggestion.sessions && `${suggestion.sessions} avaliação(ões)`].filter(Boolean).join(" e ");

  return (
    <Panel kicker="/ CRONOGRAMA" title="Quando o evento acontece?">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const days = rows.map((r) => ({ date: r.date, label: r.label, open: parseHhmm(r.open) ?? undefined, close: parseHhmm(r.close) ?? undefined }));
            const r = await setupSchedule(eventId, { timezone: tz, days });
            if (!r.ok) addToast(r.error, "error", 6000);
          });
        }}
      >
        <p className="max-w-2xl text-sm text-base-content/70">Cada dia tem o próprio horário de funcionamento. Os dias podem ser seguidos ou não, e dá para mudar tudo depois.</p>
        {found && (
          <InlineAlert type="info" title={`Encontramos ${found} com horário`}>
            Os dias abaixo vieram delas. Elas entram no cronograma sozinhas, sem cadastro repetido.
          </InlineAlert>
        )}
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[10rem_1fr_7rem_7rem_2rem]">
              <Field label={`Dia ${i + 1}`}>{(id) => <ToolInput id={id} type="date" required value={r.date} onChange={(e) => set(i, { date: e.target.value })} />}</Field>
              <Field label="Identificação (opcional)">{(id) => <ToolInput id={id} value={r.label} maxLength={40} placeholder="Ex.: Classificatórias" onChange={(e) => set(i, { label: e.target.value })} />}</Field>
              <Field label="Abertura">{(id) => <ToolInput id={id} type="time" required value={r.open} onChange={(e) => set(i, { open: e.target.value })} />}</Field>
              <Field label="Encerramento">{(id) => <ToolInput id={id} type="time" required value={r.close} onChange={(e) => set(i, { close: e.target.value })} />}</Field>
              {rows.length > 1 && <IconButton label={`Tirar o dia ${i + 1}`} icon={<X />} onClick={() => setRows(rows.filter((_, k) => k !== i))} />}
            </li>
          ))}
        </ul>
        <ToolButton
          icon={<Plus />}
          onClick={() => {
            const last = rows.at(-1)!;
            setRows([...rows, { ...last, label: "", date: last.date ? addDays(last.date, 1) : "" }]);
          }}
        >
          Adicionar dia
        </ToolButton>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-base-300 pt-4">
          <Field label="Fuso horário do evento" className="w-60">
            {(id) => (
              <ToolSelect id={id} value={tz} onChange={(e) => setTz(e.target.value)}>
                {TIMEZONES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </ToolSelect>
            )}
          </Field>
          <ToolButton type="submit" variant="primary" size="md" icon={<CalendarDays />} disabled={pending}>
            {pending ? "Criando…" : "Criar cronograma"}
          </ToolButton>
        </div>
      </form>
    </Panel>
  );
}
