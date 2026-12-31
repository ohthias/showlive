"use client";

import { useId, useMemo, useState } from "react";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { InlineAlert, Segmented, ToolButton, ToolDialog, ToolInput, ToolSelect, ToolSwitch } from "@/components/stage";
import type { BulkAction, ItemInput, SequenceInput } from "@/lib/schedule/ops";
import { canNest } from "@/lib/schedule/schedule";
import { duration, parseHhmm, shortDate, timeValue } from "@/lib/schedule/time";
import { KINDS, kindInfo, kindsOf, LIMITS, type Entry, type ItemType, type Kind } from "@/lib/schedule/types";
import { areaClass, Chips, Field } from "./parts";
import type { ScheduleStore } from "./useSchedule";

export type ItemDraft = Partial<ItemInput> & { type: ItemType };

const TYPE_TEXT: Record<ItemType, { title: string; hint: string }> = {
  activity: { title: "atividade", hint: "Ocupa local, equipes e responsáveis." },
  break: { title: "pausa ou momento especial", hint: "Reserva o horário: nada mais deveria acontecer nos espaços afetados." },
  block: { title: "bloco", hint: "Agrupa atividades (etapa, sessão, período). Movê-lo leva tudo o que está dentro." },
};

/**
 * Criar ou editar uma linha do cronograma. O mesmo formulário serve às três
 * naturezas; cada uma mostra só os campos que fazem sentido para ela.
 */
export function ItemDialog({ store, entry, draft, hidden, onClose }: { store: ScheduleStore; entry: Entry | null; draft: ItemDraft | null; hidden: boolean; onClose: () => void }) {
  const { state } = store.data;
  const { config } = state;
  const init: Partial<ItemInput> & { type: ItemType } = entry ?? draft ?? { type: "activity" };
  const firstKind = kindsOf(init.type)[0];
  const [kind, setKind] = useState<Kind>(init.kind ?? (init.type === "break" ? "lunch" : firstKind));
  const type = KINDS[kind].type;
  const [title, setTitle] = useState(init.title ?? "");
  const [dayId, setDayId] = useState<string | null>(init.dayId ?? null);
  const [days, setDays] = useState<string[]>(init.dayId ? [init.dayId] : []);
  const [start, setStart] = useState(init.start != null ? timeValue(init.start) : "");
  const [end, setEnd] = useState(init.end != null ? timeValue(init.end) : "");
  const [venues, setVenues] = useState(init.venues ?? []);
  const [category, setCategory] = useState(init.category ?? "");
  const [teamIds, setTeamIds] = useState(init.teamIds ?? []);
  const [people, setPeople] = useState((init.people ?? []).map((p) => p.name).join(", "));
  const [trackId, setTrackId] = useState(init.trackId ?? config.tracks.find((t) => t.source === "manual")?.id ?? "");
  const [parentId, setParentId] = useState(init.parentId ?? "");
  const [roundId, setRoundId] = useState(init.roundId ?? "");
  const [scopeMode, setScopeMode] = useState<"all" | "some">(init.scope?.mode ?? (kindInfo(kind).partial ? "some" : "all"));
  const [scopeVenues, setScopeVenues] = useState(init.scope?.venues ?? []);
  const [scopeCats, setScopeCats] = useState((init.scope?.categories ?? []).join(", "));
  const [isPublic, setPublic] = useState(init.public ?? !kindInfo(kind).internal);
  const [description, setDescription] = useState(init.description ?? "");
  const [notes, setNotes] = useState(init.notes ?? "");
  const [series, setSeries] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [seq, setSeq] = useState({ count: 4, gap: 5, teams: false, perSlot: 1 });
  const [error, setError] = useState<string | null>(null);
  const listId = useId();

  const categories = useMemo(() => [...new Set(state.items.flatMap((i) => [i.category, ...(i.scope?.categories ?? [])]).filter((c): c is string => !!c))].sort(), [state.items]);
  const blocks = state.items.filter((i) => i.type === "block" && i.id !== entry?.id && (!dayId || i.dayId === dayId) && canNest(state.items, entry?.id ?? "", type, i.id));
  const seriesSize = entry?.seriesId ? state.items.filter((i) => i.seriesId === entry.seriesId).length : 0;
  const from = parseHhmm(start);
  const to = parseHhmm(end);

  const pickKind = (k: Kind) => {
    const old = kindInfo(kind);
    const next = kindInfo(k);
    if (!title || title === old.label) setTitle(next.label);
    if (!entry) {
      setPublic(!next.internal);
      if (next.type === "break") setScopeMode(next.partial ? "some" : "all");
      if (from !== null) setEnd(timeValue((from + next.min)));
    }
    setKind(k);
  };
  // Mudar o início mantém a duração.
  const changeStart = (v: string) => {
    const n = parseHhmm(v);
    if (n !== null) setEnd(timeValue((n + (from !== null && to !== null && to > from ? to - from : kindInfo(kind).min))));
    setStart(v);
  };

  const build = (): ItemInput => ({
    trackId,
    dayId,
    type,
    kind,
    parentId: parentId || null,
    title: title || kindInfo(kind).label,
    description,
    notes,
    start: from,
    end: to,
    venues: type === "block" ? [] : venues,
    category,
    teamIds: type === "activity" ? teamIds : [],
    people: people
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean)
      .map((name) => {
        const m = store.data.members.find((x) => x.name.toLowerCase() === name.toLowerCase());
        return m ? { id: m.id, name: m.name } : { name };
      }),
    scope: type === "break" ? { mode: scopeMode, venues: scopeVenues, categories: scopeCats.split(",").map((c) => c.trim()).filter(Boolean) } : null,
    roundId: roundId || null,
    public: isPublic,
  });

  const save = async () => {
    setError(null);
    if (from !== null && to === null) return setError("Informe o horário de término.");
    if (from !== null && to !== null && to <= from) return setError("O término precisa ser depois do início.");
    if (type === "break" && scopeMode === "some" && !scopeVenues.length && !scopeCats.trim()) return setError("Escolha os espaços ou as categorias que esta pausa afeta.");
    const item = build();
    let ok: boolean;
    if (entry) ok = await store.edit({ op: "update", id: entry.id, version: entry.version, item, series }, "Alteração salva.");
    else if (type === "activity" && repeat) {
      if (!dayId || from === null) return setError("Escolha o dia e o horário da primeira atividade.");
      const input: SequenceInput = { base: item, gap: seq.gap, count: seq.count, teamIds: seq.teams ? (teamIds.length ? teamIds : state.teams.map((t) => t.id)) : [], perSlot: seq.perSlot };
      ok = await store.edit({ op: "sequence", input }, "Sequência criada.");
    } else ok = await store.edit({ op: "create", item, dayIds: type === "break" && days.length ? days : undefined }, "Adicionado ao cronograma.");
    if (ok) onClose();
  };

  const act = async (action: BulkAction, msg: string) => {
    if (entry && (await store.edit({ op: "bulk", ids: [entry.id], action }, msg))) onClose();
  };

  const kinds = kindsOf(type).map((k) => ({ k, label: KINDS[k].label }));

  return (
    <ToolDialog
      open={!hidden}
      onClose={onClose}
      size="lg"
      title={entry ? `Editar ${TYPE_TEXT[type].title}` : `Nova ${TYPE_TEXT[type].title}`.replace("Nova bloco", "Novo bloco")}
      description={TYPE_TEXT[type].hint}
      footer={
        <>
          {entry && (
            <>
              <ToolButton variant="danger" icon={<Trash2 />} onClick={() => void act({ kind: "delete" }, "Excluída.")} disabled={store.busy}>
                Excluir
              </ToolButton>
              <ToolButton variant="ghost" onClick={() => void act({ kind: "duplicate" }, "Cópia criada logo em seguida.")} disabled={store.busy}>
                Duplicar
              </ToolButton>
              <span className="flex-1" />
            </>
          )}
          <ToolButton variant="ghost" onClick={onClose}>
            Cancelar
          </ToolButton>
          <ToolButton variant="primary" onClick={() => void save()} disabled={store.busy}>
            {store.busy ? "Salvando…" : entry ? "Salvar" : "Adicionar"}
          </ToolButton>
        </>
      }
    >
      <form
        className="space-y-4 pb-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {error && <InlineAlert type="error">{error}</InlineAlert>}

        <div className="grid gap-3 sm:grid-cols-[13rem_1fr]">
          <Field label="Tipo">
            {(id) => (
              <ToolSelect id={id} value={kind} onChange={(e) => pickKind(e.target.value as Kind)}>
                {kinds.map(({ k, label }) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </ToolSelect>
            )}
          </Field>
          <Field label="Título">
            {(id) => <ToolInput id={id} data-autofocus value={title} maxLength={LIMITS.title} placeholder={kindInfo(kind).label} onChange={(e) => setTitle(e.target.value)} />}
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem_auto] sm:items-end">
          {type === "break" && !entry && config.days.length > 1 ? (
            <Chips label="Dias em que acontece" options={config.days.map((d) => ({ id: d.id, label: d.label ? `${shortDate(d.date)} · ${d.label}` : shortDate(d.date) }))} value={days} onChange={(v) => (setDays(v), setDayId(v[0] ?? null))} />
          ) : (
            <Field label="Dia">
              {(id) => (
                <ToolSelect id={id} value={dayId ?? ""} onChange={(e) => (setDayId(e.target.value || null), setDays(e.target.value ? [e.target.value] : []), setParentId(""))}>
                  <option value="">Sem dia definido</option>
                  {config.days.map((d) => (
                    <option key={d.id} value={d.id}>
                      {shortDate(d.date)}
                      {d.label ? ` · ${d.label}` : ""}
                    </option>
                  ))}
                </ToolSelect>
              )}
            </Field>
          )}
          <Field label="Início">{(id) => <ToolInput id={id} type="time" value={start} onChange={(e) => changeStart(e.target.value)} />}</Field>
          <Field label="Término">{(id) => <ToolInput id={id} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
          <p className="pb-2 font-mono text-xs text-base-content/60" aria-live="polite">
            {from !== null && to !== null && to > from ? duration(to - from) : "—"}
          </p>
        </div>

        {type === "break" && (
          <div className="space-y-3 rounded-md border border-base-300 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-base-content/70">Quem para</span>
              <Segmented
                label="Quem para"
                value={scopeMode}
                onChange={setScopeMode}
                options={[
                  { value: "all", label: "O evento todo" },
                  { value: "some", label: "Só alguns espaços ou categorias" },
                ]}
              />
            </div>
            {scopeMode === "some" && (
              <>
                <Chips label="Espaços afetados" options={store.venues.map((v) => ({ id: v.id, label: v.name }))} value={scopeVenues} onChange={setScopeVenues} empty="Cadastre locais em Ajustes." />
                <Field label="Categorias afetadas" hint="Separe por vírgula.">
                  {(id) => <ToolInput id={id} list={listId} value={scopeCats} onChange={(e) => setScopeCats(e.target.value)} />}
                </Field>
              </>
            )}
          </div>
        )}

        {type !== "block" && (
          <Chips label={type === "break" ? "Onde acontece (opcional)" : "Local"} options={store.venues.map((v) => ({ id: v.id, label: v.name }))} value={venues} onChange={setVenues} empty="Nenhum local ainda. Cadastre em Ajustes › Locais." />
        )}

        {type === "activity" && !(repeat && seq.teams) && (
          <Chips label="Equipes participantes (nenhuma = todas)" options={state.teams.map((t) => ({ id: t.id, label: t.number ? `${t.number} · ${t.name}` : t.name }))} value={teamIds} onChange={setTeamIds} empty="Cadastre as equipes do evento em Equipes." />
        )}

        {type === "activity" && !entry && (
          <div className="rounded-md border border-base-300 p-3">
            <ToolSwitch label="Criar uma sequência de horários" checked={repeat} onChange={setRepeat} />
            {repeat && (
              <div className="mt-2 space-y-3">
                <ToolSwitch label="Distribuir as equipes do evento nos horários" checked={seq.teams} onChange={(teams) => setSeq({ ...seq, teams })} />
                {seq.teams && (
                  <Chips label={`Equipes (nenhuma marcada = todas as ${state.teams.length})`} options={state.teams.map((t) => ({ id: t.id, label: t.number ? `${t.number} · ${t.name}` : t.name }))} value={teamIds} onChange={setTeamIds} />
                )}
                <div className="grid grid-cols-2 gap-3">
                  {seq.teams ? (
                    <Field label="Equipes por atividade">{(id) => <ToolInput id={id} type="number" min={1} max={20} value={seq.perSlot} onChange={(e) => setSeq({ ...seq, perSlot: Number(e.target.value) })} />}</Field>
                  ) : (
                    <Field label="Quantas atividades">{(id) => <ToolInput id={id} type="number" min={1} max={200} value={seq.count} onChange={(e) => setSeq({ ...seq, count: Number(e.target.value) })} />}</Field>
                  )}
                  <Field label="Intervalo entre elas (min)">{(id) => <ToolInput id={id} type="number" min={0} max={240} value={seq.gap} onChange={(e) => setSeq({ ...seq, gap: Number(e.target.value) })} />}</Field>
                </div>
                <p className="text-[11px] text-base-content/60">
                  Usa os locais marcados em paralelo e pula pausas, locais ocupados e equipes em outro compromisso. No título, {"{n}"}, {"{equipe}"} e {"{local}"} são trocados em cada horário.
                </p>
              </div>
            )}
          </div>
        )}

        <details className="group rounded-md border border-base-300 p-3" open={!!entry && !!(entry.description || entry.notes || entry.category || entry.people.length || entry.parentId)}>
          <summary className="cursor-pointer text-[13px] font-semibold">Mais detalhes</summary>
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Categoria ou modalidade">{(id) => <ToolInput id={id} list={listId} value={category} maxLength={40} placeholder="Ex.: FLL Challenge" onChange={(e) => setCategory(e.target.value)} />}</Field>
              <Field label="Responsáveis" hint="Separe por vírgula. Só a organização vê.">
                {(id) => <ToolInput id={id} value={people} placeholder={store.data.members.map((m) => m.name).slice(0, 2).join(", ")} onChange={(e) => setPeople(e.target.value)} />}
              </Field>
              <Field label="Cronograma">
                {(id) => (
                  <ToolSelect id={id} value={trackId} onChange={(e) => setTrackId(e.target.value)}>
                    {config.tracks
                      .filter((t) => t.source === "manual")
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.visibility === "internal" ? " (interno)" : ""}
                        </option>
                      ))}
                  </ToolSelect>
                )}
              </Field>
              <Field label="Dentro do bloco">
                {(id) => (
                  <ToolSelect id={id} value={parentId} onChange={(e) => setParentId(e.target.value)} disabled={!blocks.length}>
                    <option value="">{blocks.length ? "Nenhum" : "Não há blocos neste dia"}</option>
                    {blocks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </ToolSelect>
                )}
              </Field>
              {type === "activity" && store.data.rounds.length > 0 && (
                <Field label="Rodada do evento" hint="Mostra quantas equipes já têm nota.">
                  {(id) => (
                    <ToolSelect id={id} value={roundId} onChange={(e) => setRoundId(e.target.value)}>
                      <option value="">Nenhuma</option>
                      {store.data.rounds.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </ToolSelect>
                  )}
                </Field>
              )}
            </div>
            <Field label="Descrição e instruções" hint="Aparece na programação pública.">
              {(id) => <textarea id={id} rows={2} className={areaClass} maxLength={LIMITS.description} value={description} onChange={(e) => setDescription(e.target.value)} />}
            </Field>
            <Field label="Observações internas" hint="Só a organização vê.">
              {(id) => <textarea id={id} rows={2} className={areaClass} maxLength={LIMITS.notes} value={notes} onChange={(e) => setNotes(e.target.value)} />}
            </Field>
          </div>
        </details>

        <ToolSwitch
          label="Mostrar na programação pública"
          checked={isPublic}
          onChange={setPublic}
        />
        <p className="flex items-center gap-1.5 text-[11px] text-base-content/60">
          {isPublic ? <Eye size={12} aria-hidden /> : <EyeOff size={12} aria-hidden />}
          {!isPublic
            ? "Só a organização vê."
            : config.tracks.find((t) => t.id === trackId)?.visibility === "internal"
              ? "O cronograma escolhido é interno, então o público não verá esta linha."
              : "Vai para a página pública quando o cronograma estiver publicado."}
        </p>
        {seriesSize > 1 && <ToolSwitch label={`Aplicar às ${seriesSize} da mesma série (cada uma mantém o seu dia)`} checked={series} onChange={setSeries} />}
        <datalist id={listId}>
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>
          Salvar
        </button>
      </form>
    </ToolDialog>
  );
}
