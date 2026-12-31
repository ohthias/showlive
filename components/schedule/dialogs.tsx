"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, Pencil, Plus, Trash2, X } from "lucide-react";
import { getScheduleLog, setPublication } from "@/app/actions/schedule";
import { postMessage } from "@/app/actions/settings";
import { IconButton, InlineAlert, Segmented, ToolButton, ToolDialog, ToolInput, ToolSelect, ToolSwitch, ToolTabs } from "@/components/stage";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { toolLinkClass } from "@/components/ui/tool";
import { DAY_STATE_LABEL, daySummary } from "@/lib/schedule/schedule";
import { hhmm, parseHhmm, shortDate, timeValue, TIMEZONES } from "@/lib/schedule/time";
import { STATUS_LABEL, VENUE_KIND_LABEL, type Entry, type EventDay, type LogEntry, type ShownStatus, type VenueKind } from "@/lib/schedule/types";
import { Field } from "./parts";
import type { PendingConflict, ScheduleStore } from "./useSchedule";

/* -------------------------------------------------- conflito ao salvar */

const REASONS = ["Ajuste de última hora", "O espaço comporta as duas", "A equipe se divide", "Combinado com os responsáveis"];

export function ConflictDialog({ conflict, busy }: { conflict: PendingConflict; busy: boolean }) {
  const [reason, setReason] = useState("");
  return (
    <ToolDialog
      open
      onClose={conflict.cancel}
      size="md"
      title={conflict.issues.length === 1 ? "Esta mudança cria um conflito" : `Esta mudança cria ${conflict.issues.length} conflitos`}
      description="Nada foi gravado ainda. Volte e ajuste, ou justifique a exceção."
      footer={
        <>
          <ToolButton variant="ghost" onClick={conflict.cancel}>
            Voltar e ajustar
          </ToolButton>
          <ToolButton variant="primary" disabled={busy || reason.trim().length < 3} onClick={() => void conflict.accept(reason)}>
            {busy ? "Salvando…" : "Salvar com exceção"}
          </ToolButton>
        </>
      }
    >
      <ul className="space-y-1.5">
        {conflict.issues.slice(0, 8).map((i) => (
          <li key={i.key} className="rounded-md border border-error/30 bg-error/[0.07] px-3 py-2">
            {i.message}
          </li>
        ))}
      </ul>
      {conflict.issues.length > 8 && <p className="mt-1.5 text-xs text-base-content/60">E mais {conflict.issues.length - 8}.</p>}
      <div className="mt-4 space-y-2 pb-2">
        <Field label="Justificativa" hint="Fica no histórico com o seu nome.">
          {(id) => <ToolInput id={id} data-autofocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap gap-1">
          {REASONS.map((r) => (
            <ToolButton key={r} size="xs" onClick={() => setReason(r)}>
              {r}
            </ToolButton>
          ))}
        </div>
      </div>
    </ToolDialog>
  );
}

/* -------------------------------------------------------------- atraso */

export function DelayDialog({ store, entry, shown, eventId, live, onClose }: { store: ScheduleStore; entry: Entry; shown: ShownStatus; eventId: string; live: boolean; onClose: () => void }) {
  const [min, setMin] = useState(10);
  const [cascade, setCascade] = useState<"one" | "venue" | "day">(entry.venues.length ? "venue" : "one");
  const [extend, setExtend] = useState(shown === "running");
  const [keepBreaks, setKeepBreaks] = useState(true);
  const [note, setNote] = useState("");
  const [warn, setWarn] = useState(false);
  const { addToast } = useToast();
  const isBreak = entry.type === "break";

  const save = async () => {
    const ok = await store.edit({ op: "delay", id: entry.id, min, cascade, extend, keepBreaks: cascade !== "one" && keepBreaks && !isBreak, note }, "Horários atualizados.");
    if (!ok) return;
    if (warn && entry.start !== null && entry.end !== null) {
      const text = extend ? `${entry.title}: termina às ${hhmm(entry.end + min)}` : `${entry.title}: agora às ${hhmm(entry.start + min)}`;
      const r = await postMessage(eventId, note ? `${text} (${note})` : text, { tone: "info", minutes: 10 });
      if (!r.ok) addToast(r.error, "error");
    }
    onClose();
  };

  return (
    <ToolDialog
      open={!store.conflict}
      onClose={onClose}
      size="md"
      title={`Atraso em “${entry.title}”`}
      description={`Previsto para ${hhmm(entry.start)}–${hhmm(entry.end)}. O horário original fica registrado.`}
      footer={
        <>
          <ToolButton variant="ghost" onClick={onClose}>
            Cancelar
          </ToolButton>
          <ToolButton variant="primary" disabled={store.busy || !min} onClick={() => void save()}>
            {store.busy ? "Salvando…" : "Atualizar horários"}
          </ToolButton>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Minutos" hint="Use negativo para adiantar." className="w-32">
            {(id) => <ToolInput id={id} data-autofocus type="number" min={-240} max={480} value={min} onChange={(e) => setMin(Number(e.target.value))} />}
          </Field>
          <div className="flex gap-1 pb-5">
            {[5, 10, 15, 30].map((n) => (
              <ToolButton key={n} active={min === n} onClick={() => setMin(n)}>
                +{n}
              </ToolButton>
            ))}
          </div>
        </div>
        <ToolSwitch label="Já começou: mudar só o término" checked={extend} onChange={setExtend} />
        <Field label="O que mais se move">
          {(id) => (
            <ToolSelect id={id} value={cascade} onChange={(e) => setCascade(e.target.value as typeof cascade)}>
              <option value="one">Só esta</option>
              {entry.venues.length > 0 && <option value="venue">As próximas no mesmo local</option>}
              <option value="day">Tudo o que vem depois no dia</option>
            </ToolSelect>
          )}
        </Field>
        {cascade !== "one" && !isBreak && <ToolSwitch label="Manter as pausas no horário" checked={keepBreaks} onChange={setKeepBreaks} />}
        <Field label="Motivo (aparece na programação pública)">{(id) => <ToolInput id={id} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />}</Field>
        {live && entry.public && <ToolSwitch label="Avisar no telão por 10 minutos" checked={warn} onChange={setWarn} />}
      </div>
    </ToolDialog>
  );
}

/* ---------------------------------------------------------- publicação */

export function PublishDialog({ store, eventId, site, onClose }: { store: ScheduleStore; eventId: string; site: string; onClose: () => void }) {
  const { data } = store;
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const { addToast } = useToast();
  const confirm = useConfirm();
  const url = `${site || (typeof window === "undefined" ? "" : window.location.origin)}/programacao/${data.slug}`;
  const open = store.issues.filter((i) => i.severity === "block" && !i.excused).length;
  const internal = data.state.config.tracks.filter((t) => t.visibility === "internal");

  const set = async (patch: Parameters<typeof setPublication>[1], ok: string) => {
    setBusy(true);
    try {
      const r = await setPublication(eventId, patch);
      if (!r.ok) return addToast(r.error, "error");
      await store.reload(true);
      addToast(ok, "success", 2500);
    } catch {
      addToast("Sem conexão com o servidor. Nada foi alterado.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolDialog open={!store.conflict} onClose={onClose} size="md" title="Publicar a programação" description="A página pública funciona mesmo com o evento em preparação.">
      <div className="space-y-4 pb-3">
        {open > 0 && !data.published && (
          <InlineAlert type="warning" title={`${open} conflito(s) em aberto`}>
            Dá para publicar assim, mas o público verá os horários como estão.
          </InlineAlert>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-base-300 p-3">
          <div>
            <p className="font-semibold">{data.published ? "Publicada" : "Não publicada"}</p>
            <p className="text-xs text-base-content/60">{data.published ? "Quem tem o link vê a programação." : "Só a organização vê o cronograma."}</p>
          </div>
          <ToolButton variant={data.published ? "outline" : "primary"} disabled={busy} onClick={() => void set({ published: !data.published }, data.published ? "A programação saiu do ar." : "Programação publicada.")}>
            {data.published ? "Tirar do ar" : "Publicar"}
          </ToolButton>
        </div>

        {data.published && (
          <>
            <div className="flex items-center gap-2">
              <ToolInput readOnly value={url} aria-label="Link da programação" onFocus={(e) => e.target.select()} />
              <ToolButton
                icon={copied ? <Check /> : <Copy />}
                onClick={() =>
                  navigator.clipboard.writeText(url).then(
                    () => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    },
                    () => addToast("Não deu para copiar. Selecione o link e copie.", "warning"),
                  )
                }
              >
                <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
              </ToolButton>
              <a href={url} target="_blank" rel="noreferrer" className={toolLinkClass("outline")}>
                <ExternalLink size={15} /> Abrir
              </a>
            </div>
            {data.pendingPublish && (
              <InlineAlert
                type="info"
                title="Há mudanças que o público ainda não vê"
                action={
                  <ToolButton size="xs" variant="primary" disabled={busy} onClick={() => void set({ publishNow: true }, "Público atualizado.")}>
                    Publicar mudanças
                  </ToolButton>
                }
              />
            )}
          </>
        )}

        <div className="divide-y divide-base-300">
          <Toggle label="Atualizar o público a cada mudança" hint="Desligado, o público fica com a última versão publicada, inclusive o andamento." checked={data.liveUpdates} disabled={busy} onChange={(v) => void set({ liveUpdates: v }, "Configuração salva.")} />
          <Toggle label="Mostrar “agora” e “a seguir” no telão" hint={data.published ? "Aparece com o evento ao vivo." : "Começa a valer quando a programação for publicada."} checked={data.showOnScreen} disabled={busy} onChange={(v) => void set({ showOnScreen: v }, "Configuração salva.")} />
          {data.state.config.tracks.map((t) => (
            <Toggle
              key={t.id}
              label={`Público vê “${t.name}”`}
              hint={t.source === "judging" ? "Mostra a equipe, a sala e o horário. Notas e observações nunca aparecem." : undefined}
              checked={t.visibility === "public"}
              disabled={busy || store.busy}
              onChange={(v) => void store.edit({ op: "saveTrack", track: { id: t.id, name: t.name, visibility: v ? "public" : "internal" } }, "Visibilidade salva.")}
            />
          ))}
        </div>
        <p className="text-xs text-base-content/60">
          Observações internas, responsáveis e linhas marcadas como internas nunca saem do hub{internal.length ? `, nem o que está em ${internal.map((t) => t.name).join(", ")}` : ""}.
        </p>
        {data.published && (
          <ToolButton
            size="xs"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              const ok = await confirm({ title: "Trocar o link?", message: "O link atual para de funcionar na hora. Quem o recebeu precisará do novo.", confirmLabel: "Trocar link", danger: true });
              if (ok !== false) await set({ newLink: true }, "Link novo gerado.");
            }}
          >
            Trocar o link
          </ToolButton>
        )}
      </div>
    </ToolDialog>
  );
}

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2.5">
      <span>
        <span className="block text-[13px] font-medium">{label}</span>
        {hint && <span className="block text-xs text-base-content/60">{hint}</span>}
      </span>
      <input type="checkbox" className="toggle toggle-primary toggle-sm mt-0.5" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/* ------------------------------------------------------------- ajustes */

export type SettingsTab = "days" | "tracks" | "venues" | "rules";

export function SettingsDialog({ store, tab: initialTab, onClose }: { store: ScheduleStore; tab: SettingsTab; onClose: () => void }) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const { config } = store.data.state;
  return (
    <ToolDialog open={!store.conflict} onClose={onClose} size="lg" title="Ajustes do cronograma">
      <ToolTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "days", label: "Dias", count: config.days.length },
          { value: "tracks", label: "Cronogramas", count: config.tracks.length },
          { value: "venues", label: "Locais", count: store.venues.length },
          { value: "rules", label: "Regras" },
        ]}
      />
      <div className="min-h-64 py-3">
        {tab === "days" && <DaysPanel store={store} />}
        {tab === "tracks" && <TracksPanel store={store} />}
        {tab === "venues" && <VenuesPanel store={store} />}
        {tab === "rules" && <RulesPanel store={store} />}
      </div>
    </ToolDialog>
  );
}

type DayForm = { id?: string; date: string; label: string; open: string; start: string; close: string };
const toForm = (d: EventDay): DayForm => ({ id: d.id, date: d.date, label: d.label, open: hhmm(d.open), start: hhmm(d.start), close: timeValue(d.close) });

function DaysPanel({ store }: { store: ScheduleStore }) {
  const { days } = store.data.state.config;
  const [form, setForm] = useState<DayForm | null>(null);
  const [removing, setRemoving] = useState<{ id: string; moveTo: string } | null>(null);
  const { addToast } = useToast();

  const save = async () => {
    if (!form) return;
    const [open, start, close] = [form.open, form.start, form.close].map(parseHhmm);
    if (!form.date || open === null || start === null || close === null) return addToast("Preencha a data e os horários.", "warning");
    if (await store.edit({ op: "saveDay", day: { id: form.id, date: form.date, label: form.label, open, start, close } }, "Dia salvo.")) setForm(null);
  };
  const next = (): DayForm => {
    const last = days.at(-1);
    if (!last) return { date: "", label: "", open: "08:00", start: "08:00", close: "18:00" };
    const d = new Date(`${last.date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return { ...toForm(last), id: undefined, label: "", date: d.toISOString().slice(0, 10) };
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-base-content/60">Cada dia tem o próprio funcionamento. As setas trocam a posição de dois dias e levam a programação junto; as datas ficam onde estão.</p>
      <ul className="divide-y divide-base-300 rounded-md border border-base-300">
        {days.map((d, i) => {
          const s = daySummary(d, store.entries);
          const count = store.entries.filter((e) => e.dayId === d.id).length;
          if (form?.id === d.id)
            return (
              <li key={d.id} className="p-3">
                <DayFields form={form} setForm={setForm} onSave={() => void save()} onCancel={() => setForm(null)} busy={store.busy} />
              </li>
            );
          return (
            <li key={d.id} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-semibold">
                    {shortDate(d.date)}
                    {d.label && <span className="font-normal text-base-content/70"> · {d.label}</span>}
                  </p>
                  <p className="text-xs text-base-content/60">
                    {hhmm(d.open)}–{hhmm(d.close)}
                    {d.start !== d.open && `, atividades desde ${hhmm(d.start)}`} · {DAY_STATE_LABEL[s.state].toLowerCase()}
                  </p>
                </div>
                <div className="flex">
                  <IconButton size="xs" label={`Mover ${shortDate(d.date)} para antes`} icon={<ArrowUp />} disabled={i === 0 || store.busy} onClick={() => void store.edit({ op: "swapDays", a: d.id, b: days[i - 1].id }, "Dias trocados.")} />
                  <IconButton size="xs" label={`Mover ${shortDate(d.date)} para depois`} icon={<ArrowDown />} disabled={i === days.length - 1 || store.busy} onClick={() => void store.edit({ op: "swapDays", a: d.id, b: days[i + 1].id }, "Dias trocados.")} />
                  <IconButton size="xs" label={`Editar ${shortDate(d.date)}`} icon={<Pencil />} onClick={() => (setForm(toForm(d)), setRemoving(null))} />
                  <IconButton size="xs" label={`Remover ${shortDate(d.date)}`} icon={<Trash2 />} disabled={store.busy} onClick={() => (count ? setRemoving({ id: d.id, moveTo: "" }) : void store.edit({ op: "removeDay", id: d.id, moveTo: null }, "Dia removido."))} />
                </div>
              </div>
              {removing?.id === d.id && (
                <div className="mt-2 flex flex-wrap items-end gap-2 rounded-md bg-base-200/60 p-2">
                  <Field label={`Este dia tem ${count} atividade(s). Mandar para`} className="flex-1 basis-52">
                    {(id) => (
                      <ToolSelect id={id} value={removing.moveTo} onChange={(e) => setRemoving({ ...removing, moveTo: e.target.value })}>
                        <option value="">Deixar sem dia</option>
                        {days
                          .filter((x) => x.id !== d.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {shortDate(x.date)}
                            </option>
                          ))}
                      </ToolSelect>
                    )}
                  </Field>
                  <ToolButton variant="danger" disabled={store.busy} onClick={async () => (await store.edit({ op: "removeDay", id: d.id, moveTo: removing.moveTo || null }, "Dia removido.")) && setRemoving(null)}>
                    Remover dia
                  </ToolButton>
                  <ToolButton variant="ghost" onClick={() => setRemoving(null)}>
                    Cancelar
                  </ToolButton>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {form && !form.id ? (
        <div className="rounded-md border border-base-300 p-3">
          <DayFields form={form} setForm={setForm} onSave={() => void save()} onCancel={() => setForm(null)} busy={store.busy} />
        </div>
      ) : (
        <ToolButton icon={<Plus />} onClick={() => setForm(next())}>
          Adicionar dia
        </ToolButton>
      )}
    </div>
  );
}

function DayFields({ form, setForm, onSave, onCancel, busy }: { form: DayForm; setForm: (f: DayForm) => void; onSave: () => void; onCancel: () => void; busy: boolean }) {
  const set = (k: keyof DayForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Data">{(id) => <ToolInput id={id} type="date" required value={form.date} onChange={set("date")} />}</Field>
        <Field label="Identificação">{(id) => <ToolInput id={id} value={form.label} maxLength={40} placeholder="Ex.: Classificatórias" onChange={set("label")} />}</Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Abertura">{(id) => <ToolInput id={id} type="time" required value={form.open} onChange={(e) => setForm({ ...form, open: e.target.value, start: form.start === form.open ? e.target.value : form.start })} />}</Field>
        <Field label="Início das atividades">{(id) => <ToolInput id={id} type="time" required value={form.start} onChange={set("start")} />}</Field>
        <Field label="Encerramento">{(id) => <ToolInput id={id} type="time" required value={form.close} onChange={set("close")} />}</Field>
      </div>
      <div className="flex justify-end gap-2">
        <ToolButton variant="ghost" onClick={onCancel}>
          Cancelar
        </ToolButton>
        <ToolButton type="submit" variant="primary" disabled={busy}>
          Salvar dia
        </ToolButton>
      </div>
    </form>
  );
}

function TracksPanel({ store }: { store: ScheduleStore }) {
  const { tracks } = store.data.state.config;
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<{ id: string; moveTo: string } | null>(null);
  const manual = tracks.filter((t) => t.source === "manual");
  return (
    <div className="space-y-3">
      <p className="text-xs text-base-content/60">Separe a programação por assunto (competições, cerimônias, equipes…). Cada cronograma pode ser público ou interno. Partidas e avaliações vêm direto do evento.</p>
      <ul className="divide-y divide-base-300 rounded-md border border-base-300">
        {tracks.map((t) => {
          const count = store.entries.filter((e) => e.trackId === t.id).length;
          return (
            <li key={t.id} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                {edit?.id === t.id ? (
                  <form
                    className="flex min-w-0 flex-1 items-center gap-1"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await store.edit({ op: "saveTrack", track: { ...t, name: edit.name } }, "Cronograma salvo.")) setEdit(null);
                    }}
                  >
                    <ToolInput autoFocus aria-label="Nome do cronograma" value={edit.name} maxLength={40} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                    <IconButton size="xs" type="submit" label="Salvar nome" icon={<Check />} />
                    <IconButton size="xs" label="Cancelar" icon={<X />} onClick={() => setEdit(null)} />
                  </form>
                ) : (
                  <p className="min-w-0 flex-1 basis-40 font-semibold">
                    {t.name} <span className="font-normal text-base-content/60">· {count}</span>
                  </p>
                )}
                <Segmented
                  size="xs"
                  label={`Quem vê ${t.name}`}
                  value={t.visibility}
                  onChange={(v) => void store.edit({ op: "saveTrack", track: { ...t, visibility: v } }, "Visibilidade salva.")}
                  options={[
                    { value: "public", label: "Público" },
                    { value: "internal", label: "Interno" },
                  ]}
                />
                <IconButton size="xs" label={`Renomear ${t.name}`} icon={<Pencil />} onClick={() => setEdit({ id: t.id, name: t.name })} />
                {t.source === "manual" && manual.length > 1 && (
                  <IconButton size="xs" label={`Remover ${t.name}`} icon={<Trash2 />} disabled={store.busy} onClick={() => setRemoving({ id: t.id, moveTo: manual.find((x) => x.id !== t.id)!.id })} />
                )}
              </div>
              {removing?.id === t.id && (
                <div className="mt-2 flex flex-wrap items-end gap-2 rounded-md bg-base-200/60 p-2">
                  <Field label={`As ${count} atividade(s) vão para`} className="flex-1 basis-44">
                    {(id) => (
                      <ToolSelect id={id} value={removing.moveTo} onChange={(e) => setRemoving({ ...removing, moveTo: e.target.value })}>
                        {manual
                          .filter((x) => x.id !== t.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                      </ToolSelect>
                    )}
                  </Field>
                  <ToolButton variant="danger" onClick={async () => (await store.edit({ op: "removeTrack", ...removing }, "Cronograma removido.")) && setRemoving(null)}>
                    Remover
                  </ToolButton>
                  <ToolButton variant="ghost" onClick={() => setRemoving(null)}>
                    Cancelar
                  </ToolButton>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (name.trim() && (await store.edit({ op: "saveTrack", track: { name, visibility: "public" } }, "Cronograma criado."))) setName("");
        }}
      >
        <ToolInput aria-label="Nome do novo cronograma" value={name} maxLength={40} placeholder="Ex.: Cerimônias" onChange={(e) => setName(e.target.value)} />
        <ToolButton type="submit" icon={<Plus />} disabled={!name.trim() || store.busy}>
          Criar
        </ToolButton>
      </form>
    </div>
  );
}

function VenuesPanel({ store }: { store: ScheduleStore }) {
  const [form, setForm] = useState<{ id?: string; name: string; kind: VenueKind }>({ name: "", kind: "area" });
  const confirm = useConfirm();
  const own = store.data.state.config.venues;
  const fromEvent = store.data.state.eventVenues;
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-medium text-base-content/70">Vêm do evento</p>
        <p className="mb-2 text-xs text-base-content/60">Mesas, arenas, campos e salas de avaliação já cadastrados. Para renomear, use a tela de origem.</p>
        {fromEvent.length ? <p className="text-[13px]">{fromEvent.map((v) => v.name).join(" · ")}</p> : <p className="text-[13px] text-base-content/60">Nenhum ainda.</p>}
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-base-content/70">Só do cronograma</p>
        {own.length > 0 && (
          <ul className="mb-2 divide-y divide-base-300 rounded-md border border-base-300">
            {own.map((v) => (
              <li key={v.id} className="flex items-center gap-2 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate font-semibold">{v.name}</span>
                <span className="text-xs text-base-content/60">{VENUE_KIND_LABEL[v.kind]}</span>
                <IconButton size="xs" label={`Editar ${v.name}`} icon={<Pencil />} onClick={() => setForm({ id: v.id, name: v.name, kind: v.kind })} />
                <IconButton
                  size="xs"
                  label={`Remover ${v.name}`}
                  icon={<Trash2 />}
                  onClick={async () => {
                    const used = store.entries.filter((e) => e.venues.includes(v.id)).length;
                    if (used && (await confirm({ title: `Remover ${v.name}?`, message: `${used} atividade(s) ficarão sem este local.`, confirmLabel: "Remover", danger: true })) === false) return;
                    void store.edit({ op: "removeVenue", id: v.id }, "Local removido.");
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (form.name.trim() && (await store.edit({ op: "saveVenue", venue: form }, "Local salvo."))) setForm({ name: "", kind: form.kind });
          }}
        >
          <ToolInput aria-label="Nome do local" className="min-w-0 flex-1 basis-40" value={form.name} maxLength={40} placeholder="Ex.: Auditório" onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="w-28">
            <ToolSelect aria-label="Tipo de local" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as VenueKind })}>
              {Object.entries(VENUE_KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </ToolSelect>
          </div>
          <ToolButton type="submit" icon={form.id ? <Check /> : <Plus />} disabled={!form.name.trim() || store.busy}>
            {form.id ? "Salvar" : "Adicionar"}
          </ToolButton>
          {form.id && (
            <ToolButton variant="ghost" onClick={() => setForm({ name: "", kind: "area" })}>
              Cancelar
            </ToolButton>
          )}
        </form>
      </div>
    </div>
  );
}

function RulesPanel({ store }: { store: ScheduleStore }) {
  const { config } = store.data.state;
  const [gap, setGap] = useState(config.minGap);
  const [match, setMatch] = useState(config.matchMin);
  const set = (patch: Partial<Pick<typeof config, "timezone" | "minGap" | "matchMin" | "flow" | "scorersCanUpdate">>) => void store.edit({ op: "settings", patch }, "Regra salva.");
  return (
    <div className="space-y-4">
      <Field label="Fuso horário do evento" hint="Os horários do cronograma não mudam. Partidas e avaliações são convertidas para este fuso.">
        {(id) => (
          <ToolSelect id={id} value={config.timezone} onChange={(e) => set({ timezone: e.target.value })}>
            {!TIMEZONES.some((t) => t.id === config.timezone) && <option value={config.timezone}>{config.timezone}</option>}
            {TIMEZONES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </ToolSelect>
        )}
      </Field>
      <Field label="Andamento das atividades">
        {(id) => (
          <ToolSelect id={id} value={config.flow} onChange={(e) => set({ flow: e.target.value as "auto" | "manual" })}>
            <option value="auto">Pelo relógio: começa e conclui sozinha</option>
            <option value="manual">Manual: passou da hora sem iniciar, fica atrasada</option>
          </ToolSelect>
        )}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Intervalo mínimo da equipe (min)" hint="Avisa quando uma equipe tem menos que isto entre dois compromissos. 0 desliga.">
          {(id) => <ToolInput id={id} type="number" min={0} max={120} value={gap} onChange={(e) => setGap(Number(e.target.value))} onBlur={() => gap !== config.minGap && set({ minGap: gap })} />}
        </Field>
        <Field label="Duração de uma partida de alianças (min)" hint="Usada para achar conflitos.">
          {(id) => <ToolInput id={id} type="number" min={1} max={60} value={match} onChange={(e) => setMatch(Number(e.target.value))} onBlur={() => match !== config.matchMin && set({ matchMin: match })} />}
        </Field>
      </div>
      <ToolSwitch label="Apuradores podem mudar o andamento das atividades" checked={config.scorersCanUpdate} onChange={(v) => set({ scorersCanUpdate: v })} />
    </div>
  );
}

/* ----------------------------------------------------------- histórico */

const ACTION: Record<string, string> = { create: "Criou", update: "Editou", move: "Moveu", delay: "Atrasou", status: "Mudou o andamento de", delete: "Excluiu", config: "Alterou a", exception: "Aceitou um conflito:" };
const FIELD: Record<string, string> = { title: "título", dayId: "dia", start: "início", end: "término", venues: "local", category: "categoria", teamIds: "equipes", people: "responsáveis", status: "andamento", statusNote: "motivo", public: "visibilidade", trackId: "cronograma", parentId: "bloco", kind: "tipo", description: "descrição", notes: "observações", scope: "alcance", roundId: "rodada", days: "dias", tracks: "cronogramas", timezone: "fuso", minGap: "intervalo mínimo", matchMin: "duração da partida", flow: "modo de andamento", scorersCanUpdate: "permissão dos apuradores" };

export function HistoryDialog({ store, eventId, onClose }: { store: ScheduleStore; eventId: string; onClose: () => void }) {
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    getScheduleLog(eventId)
      .then((r) => on && (r.ok ? setLog(r.data) : setError(r.error)))
      .catch(() => on && setError("Sem conexão com o servidor."));
    return () => {
      on = false;
    };
  }, [eventId]);

  const { config } = store.data.state;
  const date = new Map(config.days.map((d) => [d.id, shortDate(d.date)]));
  const show = (field: string, v: unknown): string => {
    if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "vazio";
    if (field === "start" || field === "end") return hhmm(v as number);
    if (field === "dayId") return date.get(v as string) ?? "dia removido";
    if (field === "venues") return (v as string[]).map((x) => store.venueName.get(x) ?? "local removido").join(", ");
    if (field === "status") return STATUS_LABEL[v as ShownStatus] ?? String(v);
    if (field === "teamIds") return `${(v as string[]).length} equipe(s)`;
    if (field === "public") return v ? "pública" : "interna";
    if (field === "trackId") return config.tracks.find((t) => t.id === v)?.name ?? "cronograma removido";
    return typeof v === "string" ? v : "alterado";
  };
  const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: config.timezone });
  // A mesma gravação pode ter mexido em várias linhas: mostra junto.
  const groups: LogEntry[][] = [];
  for (const l of log ?? []) {
    const last = groups.at(-1);
    if (last && last[0].at === l.at && last[0].by === l.by && last[0].action === l.action) last.push(l);
    else groups.push([l]);
  }

  return (
    <ToolDialog open onClose={onClose} size="lg" title="Histórico" description="As 200 alterações mais recentes.">
      {error && <InlineAlert type="error">{error}</InlineAlert>}
      {!log && !error && <p className="py-8 text-center text-base-content/60">Carregando…</p>}
      {log?.length === 0 && <p className="py-8 text-center text-base-content/60">Nenhuma alteração ainda.</p>}
      <ol className="divide-y divide-base-300 pb-3">
        {groups.map((g) => {
          const l = g[0];
          const changes = Object.entries(l.changes).filter(([k]) => l.action !== "create" && l.action !== "delete" && k !== "key");
          return (
            <li key={l.id} className="grid gap-x-3 py-2 sm:grid-cols-[6.5rem_1fr]">
              <time className="font-mono text-xs text-base-content/60">{fmt.format(l.at)}</time>
              <div>
                <p>
                  <b>{l.by}</b> · {ACTION[l.action] ?? l.action} {g.length > 1 ? `${g.length} linhas` : l.action === "config" ? "configuração" : `“${l.title}”`}
                </p>
                {g.length > 1 ? (
                  <p className="line-clamp-2 text-xs text-base-content/60">{g.map((x) => x.title).join(", ")}</p>
                ) : (
                  changes.length > 0 && (
                    <p className="text-xs text-base-content/60">
                      {changes.map(([k, [a, b]]) => (l.action === "config" ? (FIELD[k] ?? k) : `${FIELD[k] ?? k}: ${show(k, a)} → ${show(k, b)}`)).join(" · ")}
                    </p>
                  )
                )}
                {l.reason && <p className="text-xs text-base-content/70">Justificativa: {l.reason}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </ToolDialog>
  );
}
