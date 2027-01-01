"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Blocks,
  CheckCircle2,
  ChevronDown,
  Flag,
  Info,
  LayoutTemplate,
  ListChecks,
  MapPin,
  Minus,
  Plus,
  Ruler,
  Scale,
  Sparkles,
  Swords,
  Timer,
  Trophy,
} from "lucide-react";
import { createEvent } from "@/app/actions/events";
import { createEventTemplate } from "@/app/actions/templates";
import { fromLocalInput } from "@/components/judging/shared";
import { ChipGroup, DialogNote, Field, FieldGroup, FormDialog, OptionCard, ToggleRow } from "@/components/stage/core/FormDialog";
import { cornerBtn } from "@/components/ui/brand";
import { useToast } from "@/components/ui/Toast";
import { arrowNav } from "@/lib/a11y/keyboard";
import { ALLIANCE_PRESETS } from "@/lib/competition/alliance-presets";
import { CHALLENGE_PRESETS, CHALLENGE_TYPES, type ChallengeType } from "@/lib/competition/challenge";
import { SEASONS } from "@/lib/competition/seasons";
import { MAX_TEAMS, parseTeamList } from "@/lib/competition/team-list";
import { EVENT_LIMITS, type CreateEventInput, type EventFormat, type PlayoffChoice } from "@/lib/events/input";
import { templateFacts } from "@/lib/events/template-facts";
import type { CreateOptions } from "@/lib/hub/create-options";
import { plural } from "@/lib/hub/thread";
import { THEME_PRESETS } from "@/lib/live/themes";

type Source = NonNullable<CreateEventInput["source"]>;
type SourceTab = "preset" | "template" | "blank";

const TYPE_ICON = { missions: ListChecks, time: Timer, judged: Scale, measure: Ruler } as const;
const FORMATS: { id: EventFormat; label: string; description: string; icon: ReactNode }[] = [
  { id: "fll", label: "FLL Challenge", description: "Missões oficiais da temporada, com a súmula da FIRST.", icon: <Trophy size={18} /> },
  { id: "fll_fe", label: "FLL Future Edition", description: "Cartões de penalidade e missões agrupadas.", icon: <Blocks size={18} /> },
  { id: "obr", label: "OBR Resgate", description: "3 arenas, soma das 2 maiores notas e desempate por tempo.", icon: <Flag size={18} /> },
  { id: "alliance", label: "Alianças", description: "FTC e similares: partidas vermelha × azul ou cooperativas.", icon: <Swords size={18} /> },
  { id: "custom", label: "Personalizado", description: "Seu próprio desafio: missões, tempo, avaliação ou medida.", icon: <Sparkles size={18} /> },
];
const PLAYOFFS: { value: PlayoffChoice; label: string }[] = [
  { value: "off", label: "Sem mata-mata" },
  { value: "final", label: "Final direta" },
  { value: "semifinal", label: "Semifinal e final" },
];

/**
 * "Novo evento", no desenho da janela que o RoboStage usa no painel: uma
 * página só, com o essencial aberto e o resto em blocos que mostram a escolha
 * atual. Com `mode="template"`, guarda um template em vez de criar o evento.
 */
export function CreateEventButton({
  prefs,
  templates,
  rubricGroups,
  suggested,
  rubricTemplates,
  eventTemplates,
  readyTemplates,
  mode = "event",
  quiet = false,
  label,
  startWith,
}: CreateOptions & {
  mode?: "event" | "template";
  /** Já há eventos: o botão principal da página é o do fio. */
  quiet?: boolean;
  label?: string;
  /** Abre a janela ao carregar: id de um template, ou "" para começar do zero. */
  startWith?: string;
}) {
  const making = mode === "event";
  const router = useRouter();
  const { addToast } = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ id: string; format: EventFormat; name: string } | null>(null);

  // Essencial
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [format, setFormat] = useState<EventFormat>(prefs.defaultFormat);
  const [season, setSeason] = useState<string>(SEASONS.some((s) => s.id === prefs.defaultSeason) ? prefs.defaultSeason : SEASONS[0].id);
  const customTemplates = templates.filter((t) => !t.alliance);
  const allianceTemplates = templates.filter((t) => t.alliance);
  const [sourceTab, setSourceTab] = useState<SourceTab>(customTemplates.length ? "template" : "preset");
  const [source, setSource] = useState<Source>(customTemplates[0] ? { kind: "template", id: customTemplates[0].id } : { kind: "preset", id: CHALLENGE_PRESETS[0].id });
  const [allianceSource, setAllianceSource] = useState<Source>({ kind: "alliance-preset", id: ALLIANCE_PRESETS[0].id });
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState(prefs.defaultLocation);
  const [rounds, setRounds] = useState(prefs.defaultRounds);
  const [mesas, setMesas] = useState(prefs.defaultMesaCount);

  // Blocos
  const [teamsText, setTeamsText] = useState("");
  const [registration, setRegistration] = useState(false);
  const [maxTeams, setMaxTeams] = useState("");
  const [judging, setJudging] = useState(false);
  const [rubricGroup, setRubricGroup] = useState<string | null>(null);
  const [ownRubrics, setOwnRubrics] = useState<string[]>([]);
  const [rooms, setRooms] = useState(1);
  const [requireApproval, setRequireApproval] = useState(prefs.defaultRequireApproval);
  const [hideScores, setHideScores] = useState(prefs.defaultHideScores);
  const [playoffs, setPlayoffs] = useState<PlayoffChoice>(prefs.defaultPlayoffs);
  const [themeId, setThemeId] = useState("");

  const list = useMemo(() => parseTeamList(teamsText), [teamsText]);
  const template = making ? [...eventTemplates, ...readyTemplates].find((t) => t.id === templateId) : undefined;
  const ready = !!template && readyTemplates.includes(template);
  const shelf = ready ? readyTemplates : eventTemplates;
  // null = ainda não escolheu: vale o sugerido para o formato. "" = nenhum modelo pronto.
  const groupId = rubricGroup ?? suggested[format];
  const group = rubricGroups.find((g) => g.id === groupId);
  const rubricCount = (group?.rubrics.length ?? 0) + ownRubrics.length;
  const nameOk = name.trim().length >= 3;
  const tooMany = list.teams.length > MAX_TEAMS;

  const applyTemplate = (id: string | null) => {
    const t = [...eventTemplates, ...readyTemplates].find((x) => x.id === id);
    setTemplateId(t?.id ?? null);
    setLocation(t ? (t.location ?? "") : prefs.defaultLocation);
    setMaxTeams(t?.maxTeams ? String(t.maxTeams) : "");
    setThemeId("");
  };

  const reset = () => {
    setName("");
    setWhen("");
    setTeamsText("");
    setRegistration(false);
    setJudging(false);
    setRubricGroup(null);
    setOwnRubrics([]);
    setError("");
    setCreated(null);
    applyTemplate(prefs.defaultEventTemplate || null);
  };
  const show = (id?: string) => {
    if (created) reset();
    if (id !== undefined) applyTemplate(id || null);
    // Só na primeira vez: fechar a janela sem criar não apaga o que foi preenchido.
    else if (!name && !templateId && making && prefs.defaultEventTemplate) applyTemplate(prefs.defaultEventTemplate);
    setOpen(true);
  };
  useEffect(() => {
    if (startWith === undefined) return;
    show(startWith);
    // Tira o pedido do endereço: recarregar a página não reabre a janela.
    router.replace("/hub", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startWith]);

  const close = () => {
    if (pending) return;
    setOpen(false);
    setError("");
  };

  const submit = () => {
    if (!nameOk || tooMany || pending) return;
    setError("");
    start(async () => {
      const input: CreateEventInput = {
        name,
        format,
        eventTemplateId: template?.id ?? null,
        season,
        source: format === "custom" ? source : format === "alliance" ? allianceSource : undefined,
        roundCount: rounds,
        startsAt: making ? fromLocalInput(when) : null,
        location,
        mesaCount: mesas,
        themeId: themeId || undefined,
        teamsText: making ? teamsText : "",
        requireApproval,
        hideScores,
        playoffs,
        registration: making && registration ? { maxTeams: Number(maxTeams) || null } : null,
        rubricGroup: judging && group ? group.id : null,
        rubricTemplateIds: judging ? ownRubrics : [],
        roomCount: rooms,
      };
      try {
        if (!making) {
          const r = await createEventTemplate(input);
          if (!r.ok) return setError(r.error);
          addToast("Template salvo. Ele já aparece em Novo evento.", "success");
          setOpen(false);
          return reset();
        }
        const r = await createEvent(input);
        if (!r.ok) return setError(r.error);
        setCreated({ id: r.data.id, format: r.data.format, name: name.trim() });
      } catch {
        setError("Sem conexão com o servidor. Confira a internet e veja a lista de eventos antes de tentar de novo.");
      }
    });
  };

  const formatMeta = FORMATS.find((f) => f.id === format)!;
  const headline = template
    ? `${template.formatLabel} · ${template.detail}`
    : [formatMeta.label, format === "fll" ? SEASONS.find((s) => s.id === season)?.label : null].filter(Boolean).join(" · ");
  const teamsValue = [
    registration ? `inscrições abertas${Number(maxTeams) ? `, ${plural(Number(maxTeams), "vaga", "vagas")}` : ""}` : null,
    list.teams.length ? plural(list.teams.length, "equipe", "equipes") : null,
  ]
    .filter(Boolean)
    .join(" e ");
  const rulesValue = [
    format === "alliance" ? null : PLAYOFFS.find((p) => p.value === playoffs)?.label.toLowerCase(),
    requireApproval ? "aprova notas" : null,
    hideScores && format !== "alliance" ? "esconde notas" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <button type="button" onClick={() => show()} className={`btn ${quiet ? "btn-outline" : "btn-primary"} ${cornerBtn}`}>
        <Plus size={18} /> {label ?? (making ? "Novo evento" : "Novo template")}
      </button>

      <FormDialog
        open={open}
        onClose={close}
        eyebrow="ShowLive"
        title={created ? "Evento criado" : making ? "Novo evento" : "Novo template de evento"}
        description={
          created ? undefined : (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: template?.colors[1] ?? "var(--color-primary)" }} aria-hidden />
              {headline}
            </span>
          )
        }
        size="lg"
        busy={pending}
        onSubmit={created ? undefined : submit}
        footer={
          created ? undefined : (
            <>
              {error && (
                <div className="w-full">
                  <DialogNote tone="error">{error}</DialogNote>
                </div>
              )}
              <p className="text-xs text-base-content/65 max-sm:hidden">{making ? "Só o nome é obrigatório. O resto muda depois." : "Data e equipes ficam para cada evento."}</p>
              <div className="ml-auto flex gap-2">
                <button type="button" className="btn btn-ghost rounded-lg" onClick={close} disabled={pending}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary gap-2 rounded-lg" disabled={pending || !nameOk || tooMany}>
                  {pending ? <span className="loading loading-spinner loading-sm" /> : <Plus size={16} />}
                  {making ? "Criar evento" : "Salvar template"}
                </button>
              </div>
            </>
          )
        }
      >
        {created ? (
          <Created
            {...created}
            onOpen={() => {
              setOpen(false);
              router.push(`/hub/${created.id}`);
            }}
            onAgain={reset}
          />
        ) : (
          <>
            {making && (
              <FieldGroup legend="Começar">
                <Tabs
                  value={!template ? "zero" : ready ? "ready" : "mine"}
                  onChange={(v) => {
                    const list = v === "ready" ? readyTemplates : v === "mine" ? eventTemplates : [];
                    applyTemplate((list.find((t) => t.id === prefs.defaultEventTemplate) ?? list[0])?.id ?? null);
                  }}
                  tabs={[
                    ["zero", "Do zero"],
                    ["ready", "Pré-prontos"],
                    ...(eventTemplates.length ? ([["mine", `Meus templates (${eventTemplates.length})`]] as ["mine", string][]) : []),
                  ]}
                />
                {template && (
                  <Options label="Template" className="mt-3 max-h-64 overflow-y-auto p-0.5">
                    {shelf.map((t) => (
                      <OptionCard
                        key={t.id}
                        active={t.id === template.id}
                        onClick={() => applyTemplate(t.id)}
                        icon={<LayoutTemplate size={18} />}
                        title={t.name}
                        badge={t.formatLabel}
                        description={t.description ?? templateFacts(t).join(", ")}
                      />
                    ))}
                  </Options>
                )}
              </FieldGroup>
            )}

            <Field label={making ? "Nome do evento" : "Nome do template"}>
              <input
                data-autofocus
                required
                minLength={3}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={making ? "Ex.: Torneio Regional de Robótica 2027" : "Ex.: Regional FLL com 3 mesas"}
                className="input input-bordered w-full"
              />
            </Field>

            {!template && (
              <>
                <FieldGroup legend="Liga">
                  <Options label="Liga">
                    {FORMATS.map((f) => (
                      <OptionCard key={f.id} active={format === f.id} onClick={() => setFormat(f.id)} icon={f.icon} title={f.label} description={f.description} />
                    ))}
                  </Options>
                </FieldGroup>

                {format === "fll" && (
                  <FieldGroup legend="Temporada">
                    <ChipGroup ariaLabel="Temporada" value={season} onChange={setSeason} options={SEASONS.map((s) => ({ value: s.id as string, label: s.label, meta: s.year }))} />
                  </FieldGroup>
                )}

                {format === "obr" && (
                  <DialogNote icon={<Info size={16} />}>
                    A OBR Resgate começa com <b>3 rodadas, uma por arena</b>, de 5 minutos, e classificação pela soma das 2 maiores notas. Você monta as arenas e os desafios extras depois de
                    criar.
                  </DialogNote>
                )}
                {format === "fll_fe" && (
                  <DialogNote icon={<Info size={16} />}>
                    Missões oficiais da <b>BioGlow Future Edition</b>, partida de 2:30 e penalidade por cartões: o terceiro zera a partida.
                  </DialogNote>
                )}

                {format === "alliance" && (
                  <FieldGroup legend="Modelo de partida" hint="Os itens da súmula são exemplos: ajuste tudo no construtor depois de criar.">
                    <Options label="Modelo de partida">
                      {allianceTemplates.map((t) => (
                        <OptionCard
                          key={t.id}
                          active={allianceSource.kind === "template" && allianceSource.id === t.id}
                          onClick={() => setAllianceSource({ kind: "template", id: t.id })}
                          title={t.name}
                          badge="Meu template"
                        />
                      ))}
                      {ALLIANCE_PRESETS.map((p) => (
                        <OptionCard
                          key={p.id}
                          active={allianceSource.kind === "alliance-preset" && allianceSource.id === p.id}
                          onClick={() => setAllianceSource({ kind: "alliance-preset", id: p.id })}
                          title={p.label}
                          badge={p.short}
                          description={p.description}
                        />
                      ))}
                    </Options>
                  </FieldGroup>
                )}

                {format === "custom" && (
                  <FieldGroup legend="Desafio" hint="Depois de criar, você ajusta tudo no construtor.">
                    <Tabs
                      value={sourceTab}
                      onChange={(v) => {
                        setSourceTab(v);
                        setSource(
                          v === "template" ? { kind: "template", id: customTemplates[0].id } : v === "preset" ? { kind: "preset", id: CHALLENGE_PRESETS[0].id } : { kind: "blank", type: "missions" },
                        );
                      }}
                      tabs={[["preset", "Modelos prontos"], ...(customTemplates.length ? ([["template", "Meus templates"]] as [SourceTab, string][]) : []), ["blank", "Em branco"]]}
                    />
                    <Options label="Desafio" className="mt-3 max-h-72 overflow-y-auto p-0.5">
                      {sourceTab === "preset" &&
                        CHALLENGE_PRESETS.map(({ id, challenge }) => (
                          <OptionCard
                            key={id}
                            active={source.kind === "preset" && source.id === id}
                            onClick={() => setSource({ kind: "preset", id })}
                            title={challenge.name}
                            badge={CHALLENGE_TYPES[challenge.type].label}
                            description={challenge.objective}
                          />
                        ))}
                      {sourceTab === "template" &&
                        customTemplates.map((t) => (
                          <OptionCard
                            key={t.id}
                            active={source.kind === "template" && source.id === t.id}
                            onClick={() => setSource({ kind: "template", id: t.id })}
                            title={t.name}
                            badge={CHALLENGE_TYPES[t.type as ChallengeType]?.label}
                          />
                        ))}
                      {sourceTab === "blank" &&
                        (Object.keys(CHALLENGE_TYPES) as ChallengeType[]).map((t) => {
                          const Icon = TYPE_ICON[t];
                          return (
                            <OptionCard
                              key={t}
                              active={source.kind === "blank" && source.type === t}
                              onClick={() => setSource({ kind: "blank", type: t })}
                              icon={<Icon size={18} />}
                              title={CHALLENGE_TYPES[t].label}
                              description={CHALLENGE_TYPES[t].short}
                            />
                          );
                        })}
                    </Options>
                  </FieldGroup>
                )}
              </>
            )}

            <FieldGroup legend={making ? "Quando e onde" : "Onde"}>
              <div className={`grid gap-3 rounded-tl-xl rounded-br-xl border border-base-300 p-3 ${making ? "sm:grid-cols-2" : ""}`}>
                {making && (
                  <Field label="Início" optional>
                    <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="input input-bordered w-full" />
                  </Field>
                )}
                <Field label="Local" optional>
                  <span className="input input-bordered flex w-full items-center gap-2">
                    <MapPin size={15} className="shrink-0 text-base-content/60" aria-hidden />
                    <input className="min-w-0 grow" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={EVENT_LIMITS.location} placeholder="Ex.: Ginásio da escola" />
                  </span>
                </Field>
              </div>
            </FieldGroup>

            {!template && (
              <FieldGroup legend="Estrutura">
                <div className="space-y-3 rounded-tl-xl rounded-br-xl border border-base-300 p-3">
                  {format !== "obr" && format !== "alliance" && (
                    <Counter label="Rodadas classificatórias" hint="Quantas vezes cada equipe joga." value={rounds} set={setRounds} max={EVENT_LIMITS.rounds} />
                  )}
                  <Counter label="Mesas de arbitragem" hint="Cada mesa ganha um código quando o evento fica ao vivo." value={mesas} set={setMesas} max={EVENT_LIMITS.mesas} />
                </div>
              </FieldGroup>
            )}

            {template && (
              <DialogNote icon={<LayoutTemplate size={16} />}>
                <b>Vem do template:</b> {[...templateFacts(template), "visual do telão", ...template.parts].join(", ")}. Nada vai ao público antes da hora, e tudo muda depois de criar.
              </DialogNote>
            )}

            <div className="divide-y divide-base-300 rounded-tl-xl rounded-br-xl border border-base-300">
              {making && (
                <Section title="Equipes e inscrições" value={teamsValue || "depois"} alert={tooMany}>
                  <ToggleRow checked={registration} onChange={setRegistration} title="Abrir inscrições por link" description="As equipes se inscrevem sozinhas e você confirma cada uma no painel." />
                  {registration && (
                    <Field label="Vagas" optional hint="Em branco, sem limite.">
                      <input inputMode="numeric" maxLength={3} value={maxTeams} onChange={(e) => setMaxTeams(e.target.value.replace(/\D/g, ""))} className="input input-bordered w-28 font-mono" />
                    </Field>
                  )}
                  <Field label="Lista de equipes" optional hint="Uma por linha. Número e escola são opcionais, e dá para colar de uma planilha.">
                    <textarea
                      value={teamsText}
                      onChange={(e) => setTeamsText(e.target.value)}
                      rows={5}
                      placeholder={"Robôs do Sertão\n12345 - Mecatrônicos\n54321; Byte Bandeirante; Escola Estadual X"}
                      className="textarea textarea-bordered w-full font-mono text-sm leading-6"
                    />
                  </Field>
                  <p role="status" className={`text-xs empty:hidden ${tooMany ? "font-semibold text-error" : "text-base-content/65"}`}>
                    {tooMany
                      ? `O limite é de ${MAX_TEAMS} equipes por evento. A lista tem ${list.teams.length}.`
                      : list.teams.length
                        ? `${plural(list.teams.length, "equipe reconhecida", "equipes reconhecidas")}${list.skipped ? `, ${plural(list.skipped, "linha repetida ignorada", "linhas repetidas ignoradas")}` : ""}.`
                        : ""}
                  </p>
                  {list.teams.length > 0 && (
                    <ul className="max-h-40 divide-y divide-base-300 overflow-y-auto rounded-lg border border-base-300" tabIndex={0} aria-label="Equipes reconhecidas">
                      {list.teams.map((t) => (
                        <li key={t.name.toLowerCase()} className="flex items-baseline gap-3 px-3 py-1.5 text-sm">
                          <span className="w-14 shrink-0 font-mono text-xs text-base-content/65">{t.number ?? ""}</span>
                          <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                          <span className="min-w-0 max-w-[45%] truncate text-xs text-base-content/65">{t.organization}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              )}

              {!template && (
                <Section title="Avaliação por rubricas" value={judging && rubricCount ? `${plural(rubricCount, "rubrica", "rubricas")} em ${plural(rooms, "sala", "salas")}` : "sem avaliação"}>
                  <ToggleRow checked={judging} onChange={setJudging} title="Avaliar em salas" description="Cria as rubricas e as salas. Nada disso aparece no telão." />
                  {judging && (
                    <>
                      <Field label="Modelo pronto" hint={group ? group.rubrics.join(", ") : undefined}>
                        <select value={groupId} onChange={(e) => setRubricGroup(e.target.value)} className="select select-bordered w-full">
                          {rubricGroups.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.label} ({g.rubrics.length})
                            </option>
                          ))}
                          <option value="">Nenhum, só as minhas</option>
                        </select>
                      </Field>
                      {rubricTemplates.length > 0 ? (
                        <fieldset>
                          <legend className="text-sm font-medium">Minhas rubricas</legend>
                          <div className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-base-300 p-1.5">
                            {rubricTemplates.map((t) => (
                              <label key={t.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-sm hover:bg-base-200">
                                <input
                                  type="checkbox"
                                  className="checkbox checkbox-sm checkbox-primary"
                                  checked={ownRubrics.includes(t.id)}
                                  onChange={(e) => setOwnRubrics(e.target.checked ? [...ownRubrics, t.id] : ownRubrics.filter((x) => x !== t.id))}
                                />
                                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                                <span className="text-xs text-base-content/65">{plural(t.criteria, "critério", "critérios")}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ) : (
                        !group && <p className="text-xs text-base-content/65">Você ainda não tem rubricas salvas. Crie em Templates, ou escolha um modelo pronto.</p>
                      )}
                      <Counter label="Salas de avaliação" hint="Dá para escolher as rubricas de cada sala depois." value={rooms} set={setRooms} max={EVENT_LIMITS.rooms} />
                    </>
                  )}
                </Section>
              )}

              {!template && (
                <Section title="Regras do dia" value={rulesValue || "padrão"}>
                  {format !== "alliance" && (
                    <FieldGroup legend="Depois das classificatórias">
                      <ChipGroup ariaLabel="Depois das classificatórias" value={playoffs} onChange={setPlayoffs} options={PLAYOFFS} />
                    </FieldGroup>
                  )}
                  <ToggleRow checked={requireApproval} onChange={setRequireApproval} title="Aprovar notas antes do telão" description="As notas das mesas esperam por você no painel. O público só vê depois." />
                  {format !== "alliance" && (
                    <ToggleRow checked={hideScores} onChange={setHideScores} title="Esconder notas até o fim da rodada" description="O telão mostra quem já jogou, sem a pontuação." />
                  )}
                </Section>
              )}

              <Section title="Visual do telão" value={THEME_PRESETS.find((t) => t.id === themeId)?.name ?? (template ? "o do template" : "o das suas configurações")}>
                <Options label="Visual do telão" className="sm:grid-cols-3">
                  <OptionCard compact active={!themeId} onClick={() => setThemeId("")} icon={<LayoutTemplate size={15} />} title={template ? "Do template" : "Automático"} />
                  {THEME_PRESETS.map((t) => (
                    <OptionCard
                      key={t.id}
                      compact
                      active={themeId === t.id}
                      onClick={() => setThemeId(t.id)}
                      icon={
                        <span className="flex size-7 overflow-hidden rounded-lg border border-base-300">
                          {t.theme.colors.map((c) => (
                            <span key={c} className="flex-1" style={{ background: c }} />
                          ))}
                        </span>
                      }
                      title={t.name}
                    />
                  ))}
                </Options>
              </Section>
            </div>
          </>
        )}
      </FormDialog>
    </>
  );
}

const NEXT_STEP: Record<EventFormat, string> = {
  fll: "",
  fll_fe: "",
  obr: ", monte as 3 arenas",
  custom: ", revise o desafio",
  alliance: ", revise a súmula das partidas",
};

function Created({ name, format, onOpen, onAgain }: { name: string; format: EventFormat; onOpen: () => void; onAgain: () => void }) {
  return (
    <div className="space-y-5 py-4 text-center" role="status">
      <CheckCircle2 size={44} className="mx-auto text-success" aria-hidden />
      <div>
        <p className="text-lg font-semibold">{name}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-base-content/65">
          Confira as equipes{NEXT_STEP[format]} e coloque o evento ao vivo quando estiver pronto. O painel mostra o que falta, e os códigos das mesas nascem nessa hora.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" data-autofocus autoFocus className="btn btn-primary gap-2 rounded-lg" onClick={onOpen}>
          Abrir evento <ArrowRight size={16} />
        </button>
        <button type="button" className="btn btn-ghost rounded-lg" onClick={onAgain}>
          Criar outro
        </button>
      </div>
    </div>
  );
}

/** Grade de opções em que as setas do teclado andam. */
function Options({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={arrowNav} className={`grid gap-2 sm:grid-cols-2 ${className}`}>
      {children}
    </div>
  );
}

function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: [T, string][] }) {
  return (
    <div role="tablist" className="tabs tabs-box tabs-sm w-fit" onKeyDown={arrowNav}>
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} className={`tab ${value === id ? "tab-active" : ""}`} onClick={() => value !== id && onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Bloco que abre e fecha e, fechado, mostra o que está escolhido. */
function Section({ title, value, alert = false, children }: { title: string; value: string; alert?: boolean; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 text-sm font-medium">{title}</span>
        <span className={`min-w-0 flex-1 truncate text-right text-xs ${alert ? "font-semibold text-error" : "text-base-content/65"}`}>{alert ? "confira a lista" : value}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0 text-base-content/60 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-4 px-3 pb-4 pt-1">{children}</div>
    </details>
  );
}

function Counter({ label, hint, value, set, max }: { label: string; hint: string; value: number; set: (n: number) => void; max: number }) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-base-content/65">{hint}</p>
      </div>
      <div className="join shrink-0">
        <button type="button" className="btn btn-sm join-item max-sm:min-h-11" disabled={value <= 1} onClick={() => set(value - 1)} aria-label="Menos">
          <Minus size={14} />
        </button>
        <output className="join-item grid w-12 place-items-center border-y border-base-300 font-mono font-bold tabular-nums">{value}</output>
        <button type="button" className="btn btn-sm join-item max-sm:min-h-11" disabled={value >= max} onClick={() => set(value + 1)} aria-label="Mais">
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
