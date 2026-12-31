"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Copy, ExternalLink, Link2, Link2Off, Mic, Plus, Printer, Trash2 } from "lucide-react";
import { createSpeeches, deleteSpeech, orderSpeeches, saveSpeech, saveSpeechSettings, shareSpeeches } from "@/app/actions/speeches";
import { cn, IconButton, InlineAlert, ToolBadge, ToolButton, ToolInput, ToolSwitch, ToolTabs } from "@/components/stage";
import { EmptyState, Panel } from "@/components/ui/brand";
import { useConfirm } from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { toolLinkClass } from "@/components/ui/tool";
import { CUES, readingLabel, readingSeconds, readySpeech, SPEECH_LIMITS, VARIABLES, type Speech, type SpeechInput, type SpeechPrint } from "@/lib/speeches/speech";
import type { SpeechesData } from "@/lib/speeches/store";
import { NewSpeechDialog } from "./NewSpeechDialog";
import { PrintOptions } from "./PrintOptions";
import { printHelp, SpeechPreview, SpeechPrintout } from "./SpeechPages";

type Tab = "write" | "print" | "link";
const FIELDS = ["kind", "title", "award", "speaker", "winner", "reveal", "tip", "body"] as const;
const draftOf = (s: Speech): SpeechInput => ({ kind: s.kind, title: s.title, award: s.award, speaker: s.speaker, winner: s.winner, reveal: s.reveal, tip: s.tip, body: s.body });

export function SpeechesManager({ eventId, format, data, site }: { eventId: string; format: string; data: SpeechesData; site: string }) {
  const { speeches, context, colors } = data;
  const [tab, setTab] = useState<Tab>("write");
  const [id, setId] = useState<string | null>(speeches[0]?.id ?? null);
  const current = speeches.find((s) => s.id === id) ?? speeches[0] ?? null;
  const [draft, setDraft] = useState<SpeechInput | null>(current ? draftOf(current) : null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState<SpeechPrint>(data.print);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(speeches.map((s) => s.id)));
  const [withWinner, setWithWinner] = useState(false);
  const [sheets, setSheets] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const { addToast } = useToast();
  const confirm = useConfirm();
  const origin = site || (typeof window === "undefined" ? "" : window.location.origin);

  const dirty = !!current && !!draft && FIELDS.some((k) => draft[k] !== current[k]);
  // Dados novos do servidor: atualiza o formulário, sem apagar o que está sendo escrito.
  const seen = useRef(current ? `${current.id}.${current.version}` : "");
  useEffect(() => {
    const key = current ? `${current.id}.${current.version}` : "";
    if (key === seen.current) return;
    seen.current = key;
    setDraft(current ? draftOf(current) : null);
  }, [current]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const act = async <T,>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, msg?: string): Promise<T | null> => {
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) {
        addToast(r.error, "error", 6000);
        return null;
      }
      if (msg) addToast(msg, "success", 2500);
      router.refresh();
      return r.data ?? (true as T);
    } catch {
      addToast("Sem conexão com o servidor. Nada foi alterado.", "error", 6000);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const leave = async () => !dirty || (await confirm({ title: "Descartar o que você escreveu?", message: "Este discurso tem mudanças que ainda não foram salvas.", confirmLabel: "Descartar", danger: true })) !== false;
  const open = async (s: Speech) => {
    if (s.id === current?.id || !(await leave())) return;
    setId(s.id);
    seen.current = `${s.id}.${s.version}`;
    setDraft(draftOf(s));
  };
  const save = async () => {
    if (!current || !draft) return;
    await act(() => saveSpeech(eventId, current.id, current.version, draft), "Discurso salvo.");
  };
  const create = async (list: Partial<SpeechInput>[]) => {
    const r = await act(() => createSpeeches(eventId, list), list.length > 1 ? `${list.length} discursos criados.` : "Discurso criado.");
    if (!r) return;
    setCreating(false);
    setId(r.id);
    setTab("write");
  };
  // Discursos novos entram já marcados para imprimir.
  const known = useRef(new Set(speeches.map((s) => s.id)));
  useEffect(() => {
    const fresh = speeches.filter((s) => !known.current.has(s.id));
    if (!fresh.length) return;
    fresh.forEach((s) => known.current.add(s.id));
    setChosen((c) => new Set([...c, ...fresh.map((s) => s.id)]));
  }, [speeches]);

  const go = async (t: Tab) => {
    if (t !== "write" && !(await leave())) return;
    if (t !== "write" && current) setDraft(draftOf(current));
    setTab(t);
  };
  const step = (s: Speech, d: -1 | 1) => {
    const ids = speeches.map((x) => x.id);
    const i = ids.indexOf(s.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    void act(() => orderSpeeches(eventId, ids));
  };
  const insert = (t: string) => {
    const el = area.current;
    if (!el || !draft) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const body = draft.body.slice(0, a) + t + draft.body.slice(b);
    setDraft({ ...draft, body });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + t.length, a + t.length);
    });
  };
  const bold = () => {
    const el = area.current;
    if (!el || !draft) return;
    const sel = draft.body.slice(el.selectionStart, el.selectionEnd);
    insert(`**${sel || "texto"}**`);
  };
  const changePrint = (p: SpeechPrint) => {
    setPrint(p);
    if (p.art !== "image" || p.image) void act(() => saveSpeechSettings(eventId, { print: p }));
  };

  const total = speeches.reduce((n, s) => n + readingSeconds(readySpeech(s, context, "show").body), 0);
  const previewed = useMemo(() => (current && draft ? readySpeech({ ...current, ...draft }, context, "show") : null), [current, draft, context]);
  const toPrint = useMemo(() => speeches.filter((s) => chosen.has(s.id)).map((s) => readySpeech(s, context, withWinner ? "show" : "blank")), [speeches, chosen, context, withWinner]);
  const secret = speeches.filter((s) => s.shared && s.kind === "award" && s.reveal && s.winner);

  if (!speeches.length)
    return (
      <>
        <EmptyState icon={<Mic size={22} />} title="Nenhum discurso ainda" text="Comece por um modelo: abertura, agradecimentos, encerramento ou um texto para cada prêmio.">
          <ToolButton variant="primary" size="md" icon={<Plus />} onClick={() => setCreating(true)}>
            Criar discurso
          </ToolButton>
        </EmptyState>
        {creating && <NewSpeechDialog format={format} own={data.own} existing={new Set()} busy={busy} onCreate={(l) => void create(l)} onClose={() => setCreating(false)} />}
      </>
    );

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-lg font-black tracking-tight">Discursos</h2>
        <span className="text-xs text-base-content/60">
          {speeches.length} · {readingLabel(total)} de fala
        </span>
        <span className="flex-1" />
        <ToolButton variant="primary" icon={<Plus />} onClick={async () => (await leave()) && (current && setDraft(draftOf(current)), setCreating(true))}>
          Novo discurso
        </ToolButton>
      </header>
      <ToolTabs
        value={tab}
        onChange={(t) => void go(t)}
        tabs={[
          { value: "write", label: "Escrever" },
          { value: "print", label: "Imprimir" },
          { value: "link", label: "Link para voluntários", count: speeches.filter((s) => s.shared).length },
        ]}
      />

      {tab === "write" && current && draft && (
        <div className="grid gap-4 xl:grid-cols-[15rem_minmax(0,1fr)]">
          <nav aria-label="Discursos, na ordem do evento">
            <ol className="max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-base-300 bg-base-100 p-1 xl:max-h-[70vh]">
              {speeches.map((s, i) => {
                const on = s.id === current.id;
                return (
                  <li key={s.id} className={cn("flex items-center rounded-md", on && "bg-primary/10")}>
                    <button type="button" aria-current={on ? "true" : undefined} onClick={() => void open(s)} className="min-w-0 flex-1 px-2 py-1.5 text-left">
                      <span className={cn("block truncate text-[13px] font-semibold", on && "text-primary")}>
                        {i + 1}. {s.title}
                      </span>
                      <span className="block truncate text-[11px] text-base-content/60">
                        {s.kind === "award" ? "Prêmio" : "Geral"} · {readingLabel(readingSeconds(readySpeech(s, context, "show").body))}
                        {s.shared && " · no link"}
                      </span>
                    </button>
                    {on && (
                      <span className="flex pr-1">
                        <IconButton size="xs" label="Mover para antes" icon={<ArrowUp />} disabled={busy || dirty || i === 0} onClick={() => step(s, -1)} />
                        <IconButton size="xs" label="Mover para depois" icon={<ArrowDown />} disabled={busy || dirty || i === speeches.length - 1} onClick={() => step(s, 1)} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="min-w-0 space-y-4">
            <form
              className="space-y-3 rounded-lg border border-base-300 bg-base-100 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Labeled label="Título">
                  <ToolInput value={draft.title} maxLength={SPEECH_LIMITS.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                </Labeled>
                <Labeled label="Quem lê">
                  <ToolInput value={draft.speaker} maxLength={SPEECH_LIMITS.short} placeholder="Pode ficar em branco" onChange={(e) => setDraft({ ...draft, speaker: e.target.value })} />
                </Labeled>
                {draft.kind === "award" && (
                  <>
                    <Labeled label="Nome do prêmio">
                      <ToolInput value={draft.award} maxLength={SPEECH_LIMITS.short} onChange={(e) => setDraft({ ...draft, award: e.target.value })} />
                    </Labeled>
                    <Labeled label="Vencedora (só a organização vê)">
                      <ToolInput value={draft.winner} maxLength={200} list="speech-teams" placeholder="Preencha quando souber" onChange={(e) => setDraft({ ...draft, winner: e.target.value })} />
                    </Labeled>
                  </>
                )}
              </div>
              <datalist id="speech-teams">
                {data.teams.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              {draft.kind === "award" && draft.winner && (
                <>
                  <ToolSwitch label="Mostrar a vencedora no link de leitura" checked={draft.reveal} onChange={(reveal) => setDraft({ ...draft, reveal })} />
                  {draft.reveal && <InlineAlert type="warning">Quem abrir o link verá o nome antes da cerimônia. Desligado, aparece “leia o nome no envelope”.</InlineAlert>}
                </>
              )}
              <Labeled label="Orientação para quem lê (não é lida em voz alta)">
                <ToolInput value={draft.tip} maxLength={SPEECH_LIMITS.tip} onChange={(e) => setDraft({ ...draft, tip: e.target.value })} />
              </Labeled>
              <div>
                <label htmlFor="speech-body" className="mb-1 block text-xs font-medium text-base-content/70">
                  Texto
                </label>
                <div role="toolbar" aria-label="Inserir no texto" className="flex flex-wrap gap-1 rounded-t-md border border-b-0 border-base-300 bg-base-200/50 p-1.5">
                  <ToolButton size="xs" onClick={bold}>
                    <b>Negrito</b>
                  </ToolButton>
                  {VARIABLES.filter((v) => !v.awardOnly || draft.kind === "award").map((v) => (
                    <ToolButton key={v.id} size="xs" title={`Insere {${v.id}}`} onClick={() => insert(`{${v.id}}`)}>
                      {v.label}
                    </ToolButton>
                  ))}
                  {CUES.map((c) => (
                    <ToolButton key={c} size="xs" className="italic" title="Orientação de cena: não é lida" onClick={() => insert(`[${c}]`)}>
                      [{c}]
                    </ToolButton>
                  ))}
                </div>
                <textarea
                  id="speech-body"
                  ref={area}
                  rows={14}
                  maxLength={SPEECH_LIMITS.body}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  className="w-full rounded-b-md border border-base-300 bg-base-100 px-3 py-2 text-[15px] leading-relaxed focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="mt-1 text-xs text-base-content/60">
                  Cerca de {readingLabel(readingSeconds(previewed?.body ?? ""))} em voz alta. Linha em branco separa parágrafos; o que está entre colchetes é orientação.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-base-300 pt-3">
                <ToolButton
                  variant="danger"
                  icon={<Trash2 />}
                  disabled={busy}
                  onClick={async () => {
                    const ok = await confirm({ title: `Excluir “${current.title}”?`, message: "O link deste discurso para de funcionar.", confirmLabel: "Excluir", danger: true });
                    if (ok !== false && (await act(() => deleteSpeech(eventId, current.id), "Discurso excluído."))) setId(null);
                  }}
                >
                  Excluir
                </ToolButton>
                <ToolButton variant="ghost" disabled={busy || dirty} onClick={() => void create([{ ...draftOf(current), title: `${current.title} (cópia)`.slice(0, SPEECH_LIMITS.title), reveal: false }])}>
                  Duplicar
                </ToolButton>
                <span className="flex-1" />
                <span className="text-xs text-base-content/60" role="status">
                  {dirty ? "Mudanças não salvas" : "Tudo salvo"}
                </span>
                <ToolButton type="submit" variant="primary" disabled={busy || !dirty}>
                  {busy ? "Salvando…" : "Salvar"}
                </ToolButton>
              </div>
            </form>
            {previewed && (
              <section aria-label="Prévia da folha A5" className="flex gap-4 overflow-x-auto rounded-lg border border-base-300 bg-base-200/60 p-4">
                <SpeechPreview speech={previewed} scale={0.52} event={context.event} print={print} colors={colors} />
              </section>
            )}
          </div>
        </div>
      )}

      {tab === "print" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="space-y-4">
            <Panel title="Folha">
              <PrintOptions value={print} onChange={changePrint} colors={colors} event={context.event} />
            </Panel>
          </div>
          <div className="min-w-0 space-y-4">
            <Panel
              title="O que imprimir"
              action={
                <ToolButton size="xs" variant="ghost" onClick={() => setChosen(chosen.size === speeches.length ? new Set() : new Set(speeches.map((s) => s.id)))}>
                  {chosen.size === speeches.length ? "Desmarcar todos" : "Marcar todos"}
                </ToolButton>
              }
            >
              <ul className="grid max-h-60 gap-x-4 overflow-y-auto text-[13px] sm:grid-cols-2">
                {speeches.map((s) => (
                  <li key={s.id}>
                    <label className="flex cursor-pointer items-center gap-2 py-1">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-xs"
                        checked={chosen.has(s.id)}
                        onChange={(e) =>
                          setChosen((c) => {
                            const n = new Set(c);
                            if (e.target.checked) n.add(s.id);
                            else n.delete(s.id);
                            return n;
                          })
                        }
                      />
                      <span className="truncate">{s.title}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-base-300 pt-3">
                <ToolSwitch label="Imprimir o nome das vencedoras" checked={withWinner} onChange={setWithWinner} />
                <p className="text-xs text-base-content/60">{withWinner ? "Os nomes já preenchidos saem impressos. Cuidado com quem pega as folhas." : "No lugar do nome sai uma linha para preencher à mão."}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <ToolButton variant="primary" size="md" icon={<Printer />} disabled={!toPrint.length} onClick={() => window.print()}>
                  Imprimir ou salvar PDF
                </ToolButton>
                <p className="min-w-0 flex-1 basis-52 text-xs text-base-content/70">
                  {sheets} folha(s) de papel. {printHelp(print)}
                </p>
              </div>
            </Panel>
            {toPrint[0] && (
              <div className="flex gap-4 overflow-x-auto rounded-lg border border-base-300 bg-base-200/60 p-4">
                <SpeechPreview speech={toPrint[0]} scale={0.6} event={context.event} print={print} colors={colors} />
              </div>
            )}
          </div>
          <SpeechPrintout speeches={toPrint} event={context.event} print={print} colors={colors} onCount={setSheets} />
        </div>
      )}

      {tab === "link" && (
        <div className="space-y-4">
          {secret.length > 0 && (
            <InlineAlert type="warning" title="Há vencedoras visíveis no link">
              {secret.map((s) => s.title).join(", ")}. Para esconder, abra o discurso e desligue “Mostrar a vencedora”.
            </InlineAlert>
          )}
          <Panel title="Link com todos os liberados">
            <div className="space-y-3 text-[13px]">
              <p className="text-base-content/70">Uma lista única para quem vai conduzir a cerimônia. Abre sem conta, no celular ou no tablet, com letra grande.</p>
              {data.shared && data.slug ? (
                <LinkRow url={`${origin}/discurso/${data.slug}`} label="Todos os discursos liberados" onClose={() => void act(() => saveSpeechSettings(eventId, { shared: false }), "Link desativado.")} busy={busy} />
              ) : (
                <ToolButton
                  variant="primary"
                  icon={<Link2 />}
                  disabled={busy}
                  onClick={async () => {
                    const none = !speeches.some((s) => s.shared);
                    if (await act(() => saveSpeechSettings(eventId, { shared: true }), "Link criado.")) if (none) await act(() => shareSpeeches(eventId, speeches.map((s) => s.id), true));
                  }}
                >
                  Criar link com todos
                </ToolButton>
              )}
            </div>
          </Panel>
          <Panel title="Cada discurso" action={<ToolButton size="xs" variant="ghost" disabled={busy || speeches.every((s) => s.shared)} onClick={() => void act(() => shareSpeeches(eventId, speeches.map((s) => s.id), true), "Todos liberados.")}>Liberar todos</ToolButton>}>
            <p className="mb-2 text-[13px] text-base-content/70">Liberado, o discurso entra na lista e ganha um link só dele, bom para mandar a quem lê apenas aquele prêmio.</p>
            <ul className="divide-y divide-base-300">
              {speeches.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-[13px]">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-semibold">{s.title}</p>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-base-content/60">
                      {s.speaker || "Sem leitor definido"}
                      {s.kind === "award" && s.winner && <ToolBadge tone={s.reveal ? "warning" : "ink"}>{s.reveal ? "Vencedora visível" : "Vencedora escondida"}</ToolBadge>}
                    </p>
                  </div>
                  {s.shared ? (
                    <LinkRow compact url={`${origin}/discurso/${s.slug}`} label={s.title} onClose={() => void act(() => shareSpeeches(eventId, [s.id], false), "Link desativado.")} busy={busy} />
                  ) : (
                    <ToolButton size="xs" icon={<Link2 />} disabled={busy} onClick={() => void act(() => shareSpeeches(eventId, [s.id], true), "Discurso liberado.")}>
                      Liberar leitura
                    </ToolButton>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {creating && <NewSpeechDialog format={format} own={data.own} existing={new Set(speeches.map((s) => s.title.toLowerCase()))} busy={busy} onCreate={(l) => void create(l)} onClose={() => setCreating(false)} />}
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-base-content/70">{label}</span>
      {children}
    </label>
  );
}

function LinkRow({ url, label, onClose, busy, compact }: { url: string; label: string; onClose: () => void; busy: boolean; compact?: boolean }) {
  const { addToast } = useToast();
  const copy = () => navigator.clipboard.writeText(url).then(() => addToast("Link copiado.", "success", 2000), () => addToast("Não deu para copiar. Abra o link e copie o endereço.", "warning"));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!compact && <ToolInput readOnly value={url} aria-label={`Link: ${label}`} className="min-w-0 flex-1 basis-56" onFocus={(e) => e.target.select()} />}
      <ToolButton size={compact ? "xs" : "sm"} icon={<Copy />} onClick={copy} aria-label={`Copiar o link: ${label}`}>
        Copiar link
      </ToolButton>
      <a href={url} target="_blank" rel="noreferrer" aria-label={`Abrir: ${label}`} className={toolLinkClass("outline", compact ? "xs" : "sm")}>
        <ExternalLink size={14} /> Abrir
      </a>
      <IconButton size={compact ? "xs" : "sm"} variant="outline" label={`Desativar o link: ${label}`} icon={<Link2Off />} disabled={busy} onClick={onClose} />
    </div>
  );
}
