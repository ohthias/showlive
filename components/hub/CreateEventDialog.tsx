"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Blocks,
  Check,
  LayoutTemplate,
  ListChecks,
  Map,
  Minus,
  Plus,
  Radio,
  Ruler,
  Scale,
  Sparkles,
  Swords,
  Timer,
  Trophy,
} from "lucide-react";
import { createEvent } from "@/app/actions/events";
import { fromLocalInput } from "@/components/judging/shared";
import { cornerBtn } from "@/components/ui/brand";
import { ToolButton, ToolDialog } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";
import { CHALLENGE_PRESETS, CHALLENGE_TYPES, type ChallengeType } from "@/lib/competition/challenge";
import { SEASONS } from "@/lib/competition/seasons";
import { ALLIANCE_PRESETS } from "@/lib/competition/alliance-presets";
import { MAX_TEAMS, parseTeamList } from "@/lib/competition/team-list";
import { EVENT_LIMITS, type CreateEventInput, type PlayoffChoice } from "@/lib/events/input";
import { plural } from "@/lib/hub/thread";
import { THEME_PRESETS } from "@/lib/live/themes";
import type { UserPrefs } from "@/lib/auth/prefs";

type Tpl = { id: string; name: string; type: string; alliance?: boolean };
type Source = NonNullable<CreateEventInput["source"]>;
/** Só o que a escolha precisa: as rubricas inteiras ficam no servidor. */
export type RubricGroupOption = { id: string; label: string; rubrics: string[] };
const ICON = { missions: ListChecks, time: Timer, judged: Scale, measure: Ruler } as const;

const STEPS = ["Formato", "Quando e onde", "Equipes", "Regras e avaliação"] as const;
/** Grupo de rubricas sugerido por formato (lib/judging/rubric-presets → suggestedPresetGroup). */
export type Suggested = Record<CreateEventInput["format"], string>;

export function CreateEventButton({
  big = false,
  quiet = false,
  prefs,
  templates = [],
  rubricGroups = [],
  suggested,
}: {
  big?: boolean;
  /** Já há eventos: o botão principal da página é o do fio. */
  quiet?: boolean;
  prefs?: UserPrefs;
  templates?: Tpl[];
  rubricGroups?: RubricGroupOption[];
  suggested?: Suggested;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const router = useRouter();
  const { addToast } = useToast();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();

  // 1. Formato
  const [name, setName] = useState("");
  const [format, setFormat] = useState<CreateEventInput["format"]>(prefs?.defaultFormat ?? "fll");
  const [season, setSeason] = useState<string>(prefs?.defaultSeason ?? SEASONS[0].id);
  const customTemplates = templates.filter((t) => !t.alliance);
  const allianceTemplates = templates.filter((t) => t.alliance);
  const [source, setSource] = useState<Source>(
    customTemplates[0] ? { kind: "template", id: customTemplates[0].id } : { kind: "preset", id: CHALLENGE_PRESETS[0].id },
  );
  const [allianceSource, setAllianceSource] = useState<Source>({ kind: "alliance-preset", id: ALLIANCE_PRESETS[0].id });

  // 2. Quando e onde
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState("");
  const [rounds, setRounds] = useState(prefs?.defaultRounds ?? 3);
  const [mesas, setMesas] = useState(prefs?.defaultMesaCount ?? 1);
  const [themeId, setThemeId] = useState("");

  // 3. Equipes
  const [teamsText, setTeamsText] = useState("");
  const [registration, setRegistration] = useState(false);
  const [maxTeams, setMaxTeams] = useState("");
  const list = useMemo(() => parseTeamList(teamsText), [teamsText]);

  // 4. Regras e avaliação
  const [requireApproval, setRequireApproval] = useState(false);
  const [hideScores, setHideScores] = useState(prefs?.defaultHideScores ?? false);
  const [playoffs, setPlayoffs] = useState<PlayoffChoice>("off");
  const [judging, setJudging] = useState(false);
  const [rubricGroup, setRubricGroup] = useState("");
  const [rooms, setRooms] = useState(1);
  const group = rubricGroups.find((g) => g.id === (rubricGroup || suggested?.[format])) ?? rubricGroups[0];

  const isSel = (s: Source) => JSON.stringify(s) === JSON.stringify(source);
  const pick = (s: Source, label?: string) => {
    setSource(s);
    if (label && !name.trim()) setName(label);
  };

  const nameOk = name.trim().length >= 3;
  const tooMany = list.teams.length > MAX_TEAMS;
  const last = step === STEPS.length - 1;

  const reset = () => {
    setStep(0);
    setName("");
    setWhen("");
    setLocation("");
    setTeamsText("");
    setRegistration(false);
    setMaxTeams("");
    setThemeId("");
    setPlayoffs("off");
    setRequireApproval(false);
    setJudging(false);
    setRubricGroup("");
  };

  const create = () =>
    start(async () => {
      const r = await createEvent({
        name,
        format,
        season,
        source: format === "custom" ? source : format === "alliance" ? allianceSource : undefined,
        roundCount: rounds,
        startsAt: fromLocalInput(when),
        location,
        mesaCount: mesas,
        themeId: themeId || undefined,
        teamsText,
        requireApproval,
        hideScores,
        playoffs,
        registration: registration ? { maxTeams: Number(maxTeams) || null } : null,
        rubricGroup: judging && group ? group.id : null,
        roomCount: rooms,
      });
      if (!r.ok) return addToast(r.error, "error");
      setOpen(false);
      reset();
      addToast("Evento criado. O painel mostra o que falta para ir ao vivo.", "success");
      router.push(`/hub/${r.data.id}`);
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameOk || tooMany) return;
    if (last) create();
    else setStep(step + 1);
  };

  const card = (active: boolean) =>
    `cursor-pointer rounded-tl-xl rounded-br-xl border-2 p-3 text-left transition ${
      active ? "border-primary bg-primary/5" : "border-base-300 hover:border-base-content/30"
    }`;

  const summary = [
    list.teams.length ? plural(list.teams.length, "equipe", "equipes") : registration ? null : "sem equipes ainda",
    registration ? `inscrições abertas${Number(maxTeams) ? ` para ${plural(Number(maxTeams), "vaga", "vagas")}` : ""}` : null,
    format === "alliance" ? null : plural(format === "obr" ? 3 : rounds, "rodada", "rodadas"),
    plural(mesas, "mesa", "mesas"),
    playoffs === "off" || format === "alliance" ? null : playoffs === "final" ? "final direta" : "semifinal e final",
    judging && group ? `${plural(group.rubrics.length, "rubrica", "rubricas")} em ${plural(rooms, "sala", "salas")}` : null,
  ].filter(Boolean);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`btn ${quiet ? "btn-outline" : "btn-primary"} ${big ? "btn-lg" : ""} ${cornerBtn}`}>
        <Plus size={18} /> Novo evento
      </button>

      {mounted &&
        createPortal(
          <div data-texture="off" className="stage-tool">
            <ToolDialog
              open={open}
              onClose={() => setOpen(false)}
              size="lg"
              title="Criar evento"
              description="Só o nome e o formato são obrigatórios. O resto dá para mudar depois."
              footer={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  {step > 0 ? (
                    <ToolButton variant="ghost" icon={<ArrowLeft />} onClick={() => setStep(step - 1)}>
                      Voltar
                    </ToolButton>
                  ) : (
                    <ToolButton variant="ghost" onClick={() => setOpen(false)}>
                      Cancelar
                    </ToolButton>
                  )}
                  <span className="flex gap-2">
                    {!last && (
                      <ToolButton variant="outline" onClick={create} disabled={pending || !nameOk || tooMany}>
                        {pending && <span className="loading loading-spinner loading-xs" />} Criar agora
                      </ToolButton>
                    )}
                    <ToolButton
                      type="submit"
                      form="create-event"
                      variant="primary"
                      icon={last ? <Radio /> : <ArrowRight />}
                      disabled={pending || !nameOk || tooMany}
                    >
                      {last ? "Criar evento" : "Continuar"}
                    </ToolButton>
                  </span>
                </div>
              }
            >
              <ol className="mb-4 flex gap-1.5" aria-label="Etapas da criação">
                {STEPS.map((label, i) => (
                  <li key={label} className="min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={i > 0 && !nameOk}
                      aria-current={i === step ? "step" : undefined}
                      onClick={() => setStep(i)}
                      className={`flex min-h-11 w-full items-center gap-1.5 border-t-2 pt-1 text-left text-xs font-semibold disabled:cursor-not-allowed ${
                        i <= step ? "border-primary" : "border-base-300"
                      } ${i === step ? "text-base-content" : "text-base-content/60"}`}
                    >
                      {i < step && <Check size={13} aria-hidden className="shrink-0 text-primary" />}
                      <span className={i === step ? "" : "sr-only sm:not-sr-only"}>{label}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <form id="create-event" onSubmit={submit}>
                {step === 0 && (
                  <div className="space-y-5 py-2">
                    <label className="block">
                      <span className="text-sm font-medium">Nome do evento</span>
                      <input
                        autoFocus
                        required
                        minLength={3}
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex.: Torneio Interno 2027"
                        className="input input-bordered mt-1 w-full"
                      />
                    </label>

                    <fieldset>
                      <legend className="text-sm font-medium">Formato</legend>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" className={card(format === "fll")} onClick={() => setFormat("fll")}>
                          <Trophy size={18} className="text-primary" />
                          <span className="mt-1 block font-bold">FLL Challenge</span>
                          <span className="text-xs text-base-content/55">Missões e regras oficiais da temporada</span>
                        </button>
                        <button type="button" className={card(format === "fll_fe")} onClick={() => setFormat("fll_fe")}>
                          <Blocks size={18} className="text-accent" />
                          <span className="mt-1 block font-bold">FLL Future Edition</span>
                          <span className="text-xs text-base-content/55">BioGlow · kits Computer Science & AI</span>
                        </button>
                        <button type="button" className={card(format === "obr")} onClick={() => setFormat("obr")}>
                          <Map size={18} className="text-info" />
                          <span className="mt-1 block font-bold">OBR Resgate</span>
                          <span className="text-xs text-base-content/55">3 arenas, soma das 2 melhores + extras</span>
                        </button>
                        <button type="button" className={card(format === "custom")} onClick={() => setFormat("custom")}>
                          <Sparkles size={18} className="text-secondary" />
                          <span className="mt-1 block font-bold">Desafio personalizado</span>
                          <span className="text-xs text-base-content/55">Você define tipo, objetivo, regras e pontos</span>
                        </button>
                        <button type="button" className={`${card(format === "alliance")} col-span-2`} onClick={() => setFormat("alliance")}>
                          <Swords size={18} className="text-error" />
                          <span className="mt-1 block font-bold">Alianças · FTC e similares</span>
                          <span className="text-xs text-base-content/55">Partidas vermelha × azul ou cooperativas, RP, vitórias e desempates</span>
                        </button>
                      </div>
                    </fieldset>

                    {format === "alliance" ? (
                      <fieldset className="space-y-4">
                        <legend className="text-sm font-medium">Modelo de partida</legend>
                        {allianceTemplates.length > 0 && (
                          <div>
                            <p className="kicker mb-2 flex items-center gap-1.5">
                              <LayoutTemplate size={12} /> Meus templates de alianças
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {allianceTemplates.slice(0, 6).map((t) => {
                                const sel = allianceSource.kind === "template" && allianceSource.id === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    className={card(sel)}
                                    onClick={() => {
                                      setAllianceSource({ kind: "template", id: t.id });
                                      if (!name.trim()) setName(t.name);
                                    }}
                                  >
                                    <span className="flex items-center gap-2 font-bold">
                                      <Swords size={15} /> <span className="truncate">{t.name}</span>
                                    </span>
                                    <span className="text-xs text-base-content/55">Template salvo</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="grid gap-2 sm:grid-cols-2">
                          {ALLIANCE_PRESETS.map((p) => {
                            const sel = allianceSource.kind === "alliance-preset" && allianceSource.id === p.id;
                            return (
                              <button key={p.id} type="button" className={card(sel)} onClick={() => setAllianceSource({ kind: "alliance-preset", id: p.id })}>
                                <span className="block font-bold">{p.label}</span>
                                <span className="font-mono text-[10px] tracking-wider text-base-content/55">{p.short.toUpperCase()}</span>
                                <span className="mt-1 block text-xs text-base-content/60">{p.description}</span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-xs text-base-content/55">
                          Os itens da súmula são exemplos: depois de criar, ajuste tudo no construtor (tamanho das alianças, RP, desempates, pontos) e salve
                          como template para reutilizar.
                        </p>
                      </fieldset>
                    ) : format === "obr" ? (
                      <div className="rounded-tl-xl rounded-br-xl border border-info/30 bg-info/10 p-4 text-sm">
                        <p className="font-bold">Como funciona a OBR Resgate aqui</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-base-content/70">
                          <li>
                            São criadas 3 rodadas, cada uma ligada a um modelo de arena que você monta em seguida (perigos, checkpoints, Desafio Surpresa).
                          </li>
                          <li>
                            Pontuação igual ao Pontuador OBR do RoboStage; classificação pela soma das 2 maiores notas e desempate pela menor soma de tempos.
                          </li>
                          <li>Se quiser, crie desafios extras com ranking próprio.</li>
                        </ul>
                      </div>
                    ) : format === "fll_fe" ? (
                      <div className="rounded-tl-xl rounded-br-xl border border-accent/40 bg-accent/10 p-4 text-sm">
                        <p className="font-bold">FLL Future Edition · BioGlow</p>
                        <p className="mt-1 text-base-content/70">
                          Missões oficiais da Future Edition com penalidades por cartões (o 3º cartão zera a partida). Partida de 2:30.
                        </p>
                      </div>
                    ) : format === "fll" ? (
                      <fieldset>
                        <legend className="text-sm font-medium">Temporada FLL</legend>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {SEASONS.map((s) => (
                            <button key={s.id} type="button" className={card(season === s.id)} onClick={() => setSeason(s.id)}>
                              <span className="block font-bold">{s.label}</span>
                              <span className="font-mono text-xs text-base-content/55">{s.year}</span>
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    ) : (
                      <fieldset className="space-y-4">
                        <legend className="text-sm font-medium">Desafio</legend>
                        {customTemplates.length > 0 && (
                          <div>
                            <p className="kicker mb-2 flex items-center gap-1.5">
                              <LayoutTemplate size={12} /> Meus templates
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {customTemplates.slice(0, 6).map((t) => {
                                const I = ICON[t.type as ChallengeType] ?? ListChecks;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    className={card(isSel({ kind: "template", id: t.id }))}
                                    onClick={() => pick({ kind: "template", id: t.id })}
                                  >
                                    <span className="flex items-center gap-2 font-bold">
                                      <I size={15} /> <span className="truncate">{t.name}</span>
                                    </span>
                                    <span className="text-xs text-base-content/55">{CHALLENGE_TYPES[t.type as ChallengeType]?.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div>
                          <p className="kicker mb-2">Modelos prontos</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {CHALLENGE_PRESETS.map(({ id, challenge }) => {
                              const I = ICON[challenge.type];
                              return (
                                <button key={id} type="button" className={card(isSel({ kind: "preset", id }))} onClick={() => pick({ kind: "preset", id })}>
                                  <span className="flex items-center gap-2 font-bold">
                                    <I size={15} /> {challenge.name}
                                  </span>
                                  <span className="text-xs text-base-content/55">{CHALLENGE_TYPES[challenge.type].label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div>
                          <p className="kicker mb-2">Em branco</p>
                          <div className="flex flex-wrap gap-2">
                            {(Object.keys(CHALLENGE_TYPES) as ChallengeType[]).map((t) => {
                              const I = ICON[t];
                              const active = isSel({ kind: "blank", type: t });
                              return (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => pick({ kind: "blank", type: t })}
                                  className={`btn btn-sm ${active ? "btn-neutral" : "btn-outline border-base-300"}`}
                                >
                                  <I size={14} /> {CHALLENGE_TYPES[t].label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <p className="text-xs text-base-content/55">Depois de criar, você ajusta tudo no construtor de desafio.</p>
                      </fieldset>
                    )}
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-5 py-2">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-sm font-medium">Data e hora de início</span>
                        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="input input-bordered mt-1 w-full" />
                      </label>
                      <label className="block">
                        <span className="text-sm font-medium">Local</span>
                        <input
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          maxLength={EVENT_LIMITS.location}
                          placeholder="Ex.: Ginásio do SESI"
                          className="input input-bordered mt-1 w-full"
                        />
                      </label>
                    </div>
                    {format !== "obr" && format !== "alliance" && (
                      <Counter
                        label="Rodadas classificatórias"
                        hint="Quantas vezes cada equipe joga."
                        value={rounds}
                        set={setRounds}
                        max={EVENT_LIMITS.rounds}
                      />
                    )}
                    <Counter
                      label="Mesas de arbitragem"
                      hint="Cada mesa ganha um código próprio quando o evento fica ao vivo."
                      value={mesas}
                      set={setMesas}
                      max={EVENT_LIMITS.mesas}
                    />
                    <fieldset>
                      <legend className="text-sm font-medium">Visual do telão</legend>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <button type="button" aria-pressed={!themeId} className={card(!themeId)} onClick={() => setThemeId("")}>
                          <span className="block font-bold">Automático</span>
                          <span className="text-xs text-base-content/60">O das suas preferências</span>
                        </button>
                        {THEME_PRESETS.map((t) => (
                          <button key={t.id} type="button" aria-pressed={themeId === t.id} className={card(themeId === t.id)} onClick={() => setThemeId(t.id)}>
                            <span aria-hidden className="mb-1.5 flex h-6 overflow-hidden rounded-sm border border-base-300">
                              <span className="flex-[3]" style={{ background: t.theme.colors[0] }} />
                              <span className="flex-1" style={{ background: t.theme.colors[1] }} />
                              <span className="flex-1" style={{ background: t.theme.colors[2] }} />
                            </span>
                            <span className="block font-bold">{t.name}</span>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-3 py-2">
                    <div className="border-y border-base-300">
                      <Toggle
                        label="Abrir inscrições por link"
                        hint="As equipes se inscrevem sozinhas e você confirma cada uma no painel."
                        on={registration}
                        set={setRegistration}
                      />
                      {registration && (
                        <label className="flex items-center justify-between gap-4 pb-3">
                          <span className="text-sm font-medium">Vagas (em branco, sem limite)</span>
                          <input
                            inputMode="numeric"
                            maxLength={3}
                            value={maxTeams}
                            onChange={(e) => setMaxTeams(e.target.value.replace(/\D/g, ""))}
                            className="input input-bordered w-24 text-right font-mono"
                          />
                        </label>
                      )}
                    </div>
                    <label className="block">
                      <span className="text-sm font-medium">Já tem a lista? Cole aqui, uma equipe por linha</span>
                      <textarea
                        value={teamsText}
                        onChange={(e) => setTeamsText(e.target.value)}
                        rows={7}
                        placeholder={"Robôs do Sertão\n12345 - Mecatrônicos\n54321; Byte Bandeirante; Escola Estadual X"}
                        className="textarea textarea-bordered mt-1 w-full font-mono text-sm leading-6"
                      />
                    </label>
                    <p role="status" className={`text-xs ${tooMany ? "font-semibold text-error" : "text-base-content/65"}`}>
                      {tooMany
                        ? `O limite é de ${MAX_TEAMS} equipes por evento. A lista tem ${list.teams.length}.`
                        : list.teams.length
                          ? `${plural(list.teams.length, "equipe reconhecida", "equipes reconhecidas")}${list.skipped ? `, ${plural(list.skipped, "linha repetida ignorada", "linhas repetidas ignoradas")}` : ""}.`
                          : "Número e escola são opcionais. Dá para colar direto de uma planilha ou deixar para depois."}
                    </p>
                    {list.teams.length > 0 && (
                      <ul
                        className="max-h-52 divide-y divide-base-300 overflow-y-auto rounded-md border border-base-300"
                        tabIndex={0}
                        aria-label="Equipes reconhecidas"
                      >
                        {list.teams.map((t) => (
                          <li key={t.name.toLowerCase()} className="flex items-baseline gap-3 px-3 py-1.5 text-sm">
                            <span className="w-14 shrink-0 font-mono text-xs text-base-content/60">{t.number ?? ""}</span>
                            <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                            <span className="min-w-0 max-w-[45%] truncate text-xs text-base-content/60">{t.organization}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5 py-2">
                    <div className="divide-y divide-base-300 border-y border-base-300">
                      <Toggle
                        label="Aprovar notas antes do telão"
                        hint="As notas das mesas esperam por você no painel. O público só vê depois."
                        on={requireApproval}
                        set={setRequireApproval}
                      />
                      {format !== "alliance" && (
                        <Toggle
                          label="Esconder notas até o fim da rodada"
                          hint="O telão mostra quem já jogou, sem a pontuação."
                          on={hideScores}
                          set={setHideScores}
                        />
                      )}
                      {rubricGroups.length > 0 && (
                        <Toggle
                          label="Avaliação por rubricas"
                          hint="Cria as rubricas e as salas dos avaliadores. O resultado nunca vai ao telão."
                          on={judging}
                          set={setJudging}
                        />
                      )}
                    </div>
                    {judging && group && (
                      <div className="space-y-4">
                        <label className="block">
                          <span className="text-sm font-medium">Modelo de rubricas</span>
                          <select value={group.id} onChange={(e) => setRubricGroup(e.target.value)} className="select select-bordered mt-1 w-full">
                            {rubricGroups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.label}
                              </option>
                            ))}
                          </select>
                          <span className="mt-1 block text-xs text-base-content/65">{group.rubrics.join(", ")}</span>
                        </label>
                        <Counter
                          label="Salas de avaliação"
                          hint="O cronograma das salas é gerado depois, em Avaliação."
                          value={rooms}
                          set={setRooms}
                          max={EVENT_LIMITS.rooms}
                        />
                      </div>
                    )}
                    {format !== "alliance" && (
                      <fieldset>
                        <legend className="text-sm font-medium">Depois das classificatórias</legend>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          {(
                            [
                              ["off", "Sem mata-mata", "Vale a classificação"],
                              ["final", "Final direta", "As 2 melhores disputam"],
                              ["semifinal", "Semifinal e final", "4 melhores, depois 2"],
                            ] as const
                          ).map(([id, label, hint]) => (
                            <button key={id} type="button" aria-pressed={playoffs === id} className={card(playoffs === id)} onClick={() => setPlayoffs(id)}>
                              <span className="block font-bold">{label}</span>
                              <span className="text-xs text-base-content/60">{hint}</span>
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    )}
                    <p className="rounded-md bg-base-200 px-3 py-2.5 text-sm">
                      <b>{name.trim()}</b>: {summary.join(", ")}.
                    </p>
                  </div>
                )}
              </form>
            </ToolDialog>
          </div>,
          document.body,
        )}
    </>
  );
}

function Counter({ label, hint, value, set, max }: { label: string; hint: string; value: number; set: (n: number) => void; max: number }) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-base-content/60">{hint}</p>
      </div>
      <div className="join shrink-0">
        <button type="button" className="btn join-item min-h-11" disabled={value <= 1} onClick={() => set(value - 1)} aria-label="Menos">
          <Minus size={14} />
        </button>
        <output className="join-item grid w-12 place-items-center border-y border-base-300 font-mono font-bold tabular-nums">{value}</output>
        <button type="button" className="btn join-item min-h-11" disabled={value >= max} onClick={() => set(value + 1)} aria-label="Mais">
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

function Toggle({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-base-content/60">{hint}</span>
      </span>
      <input type="checkbox" className="toggle toggle-primary" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}
