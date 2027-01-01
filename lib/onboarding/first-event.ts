import { MAX_TEAMS, parseTeamList } from "@/lib/competition/team-list";
import type { CreateEventInput, EventFormat } from "@/lib/events/input";

/**
 * Primeiro evento com o Bit: as perguntas, em ordem, e o que cada resposta
 * vira. Puro. O evento sai dos pré-prontos do ShowLive (ready-templates.ts) e
 * passa pela mesma criação de Novo evento: aqui não há regra própria.
 */
export const STEPS = [
  { id: "tipo", label: "Tipo" },
  { id: "nome", label: "Nome" },
  { id: "quando", label: "Data e local" },
  { id: "equipes", label: "Equipes" },
  { id: "conferir", label: "Conferir" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];

export interface Kind {
  id: string;
  title: string;
  text: string;
  /** Pré-prontos que atendem, o mais comum primeiro. */
  options: { template: string; label: string }[];
  /** Nome que já vem escrito. */
  name?: string;
  /** Já começa com equipes de exemplo. */
  sample?: boolean;
}

export const KINDS: Kind[] = [
  {
    id: "fll",
    title: "FIRST LEGO League",
    text: "Missões oficiais da temporada no tapete.",
    options: [
      { template: "pronto:fll-regional", label: "Torneio completo" },
      { template: "pronto:fll-amistoso", label: "Amistoso ou treino" },
      { template: "pronto:fll-fe", label: "Future Edition" },
    ],
  },
  { id: "obr", title: "OBR Resgate", text: "Três arenas e a soma das duas maiores notas.", options: [{ template: "pronto:obr-etapa", label: "Etapa OBR" }] },
  { id: "ftc", title: "FTC e alianças", text: "Partidas de dois contra dois.", options: [{ template: "pronto:ftc-qualificatoria", label: "Qualificatória" }] },
  {
    id: "robos",
    title: "Sumô ou seguidor de linha",
    text: "Duelos entre robôs ou corrida contra o relógio.",
    options: [
      { template: "pronto:duelo", label: "Sumô" },
      { template: "pronto:seguidor", label: "Seguidor de linha" },
    ],
  },
  {
    id: "escola",
    title: "Evento da escola",
    text: "Copa simples entre turmas ou mostra de projetos.",
    options: [
      { template: "pronto:escolar", label: "Copa de resgate" },
      { template: "pronto:mostra", label: "Mostra de projetos" },
    ],
  },
  {
    id: "ensaio",
    title: "Só quero experimentar",
    text: "Um evento de ensaio, com equipes inventadas.",
    options: [{ template: "pronto:fll-amistoso", label: "Ensaio" }],
    name: "Evento de ensaio",
    sample: true,
  },
];

/** Inventadas. Oito, para também fechar partidas de dois contra dois. */
export const SAMPLE_TEAMS = ["Parafuso Solto", "Turma do Torque", "Engrenagem 42", "Curto-Circuito", "Robôs da Serra", "Bateria Fraca", "Sensor de Festa", "Plano B"];

export type TeamsMode = "list" | "signup" | "sample" | "later";

export interface Draft {
  kind: string | null;
  template: string | null;
  name: string;
  /** Valor do campo datetime-local, no fuso do aparelho. */
  when: string;
  location: string;
  teamsMode: TeamsMode | null;
  teamsText: string;
  maxTeams: string;
}

export const emptyDraft = (location = ""): Draft => ({ kind: null, template: null, name: "", when: "", location, teamsMode: null, teamsText: "", maxTeams: "" });

export const findKind = (id: string | null) => KINDS.find((k) => k.id === id);

/** Trocar o tipo preserva o que a pessoa escreveu; só desfaz o que o ensaio tinha preenchido. */
export function chooseKind(d: Draft, id: string): Draft {
  const next = findKind(id);
  if (!next || next.id === d.kind) return d;
  const before = findKind(d.kind);
  const name = !d.name.trim() || d.name === before?.name ? (next.name ?? "") : d.name;
  const teamsMode = next.sample ? (d.teamsMode ?? "sample") : before?.sample && d.teamsMode === "sample" ? null : d.teamsMode;
  return { ...d, kind: next.id, template: next.options[0].template, name, teamsMode };
}

export const draftTeams = (d: Draft): string[] =>
  d.teamsMode === "sample" ? SAMPLE_TEAMS : d.teamsMode === "list" ? parseTeamList(d.teamsText).teams.map((t) => t.name) : [];

/** O que falta nesta etapa para seguir, ou null. Data e local nunca travam. */
export function stepProblem(d: Draft, step: StepId): string | null {
  if (step === "tipo") return d.template ? null : "Escolha um tipo para continuar.";
  if (step === "nome") return d.name.trim().length >= 3 ? null : "O nome precisa de pelo menos 3 letras.";
  if (step === "equipes") {
    if (!d.teamsMode) return "Escolha uma das opções.";
    if (d.teamsMode !== "list") return null;
    const n = draftTeams(d).length;
    if (!n) return "Cole pelo menos uma equipe, ou escolha outra opção.";
    return n > MAX_TEAMS ? `O limite é de ${MAX_TEAMS} equipes por evento.` : null;
  }
  return null;
}

/** Primeira etapa com pendência; sem nenhuma, a de conferir. */
export const firstOpenStep = (d: Draft): StepId => STEPS.find((s) => stepProblem(d, s.id))?.id ?? "conferir";

/** O pedido de criação. `startsAt` já vem em ISO, convertido no aparelho. */
export function toCreateInput(d: Draft, format: EventFormat, startsAt: string | null): CreateEventInput {
  const max = Math.round(Number(d.maxTeams));
  return {
    name: d.name.trim(),
    format,
    eventTemplateId: d.template,
    startsAt,
    location: d.location.trim(),
    teamsText: d.teamsMode === "sample" ? SAMPLE_TEAMS.join("\n") : d.teamsMode === "list" ? d.teamsText : "",
    registration: d.teamsMode === "signup" ? { maxTeams: max > 0 ? Math.min(max, MAX_TEAMS) : null } : null,
  };
}

/** Rascunho guardado no navegador. Qualquer coisa fora do esperado é descartada. */
export function readDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const text = (k: string, max: number) => (typeof v[k] === "string" ? (v[k] as string).slice(0, max) : "");
    const kind = KINDS.find((k) => k.id === v.kind);
    const option = kind?.options.find((o) => o.template === v.template) ?? kind?.options[0];
    const modes: TeamsMode[] = ["list", "signup", "sample", "later"];
    return {
      kind: kind?.id ?? null,
      template: option?.template ?? null,
      name: text("name", 80),
      when: text("when", 16),
      location: text("location", 120),
      teamsMode: modes.find((m) => m === v.teamsMode) ?? null,
      teamsText: text("teamsText", 50_000),
      maxTeams: text("maxTeams", 3),
    };
  } catch {
    return null;
  }
}

export interface NextStep {
  title: string;
  text: string;
  action: string;
  href: string;
}

/** Depois de criar: três passos até o evento no ar, na ordem em que fazem falta. */
export function nextSteps(id: string, format: EventFormat, mode: TeamsMode | null): NextStep[] {
  const base = `/hub/${id}`;
  const teams: NextStep =
    mode === "signup"
      ? { title: "Divulgue o link de inscrição", text: "As inscrições já estão abertas. Copie o link e mande para as equipes.", action: "Abrir Inscrições", href: `${base}/inscricoes` }
      : mode === "sample"
        ? { title: "Troque as equipes de exemplo", text: "Servem para o ensaio. Antes do evento de verdade, apague e cadastre as suas.", action: "Abrir Equipes", href: `${base}/equipes` }
        : mode === "later"
          ? { title: "Cadastre as equipes", text: "É o que falta para o evento poder ir ao vivo.", action: "Abrir Equipes", href: `${base}/equipes` }
          : { title: "Confira as equipes", text: "Corrija nomes e números antes de divulgar.", action: "Abrir Equipes", href: `${base}/equipes` };
  const rules: NextStep =
    format === "obr"
      ? { title: "Monte as três arenas", text: "Diga o que existe em cada uma. A mesa só mostra o que você marcar.", action: "Abrir Arenas", href: `${base}/arenas` }
      : format === "alliance"
        ? { title: "Revise a súmula e gere as partidas", text: "Sem partidas no cronograma, a mesa não tem o que lançar.", action: "Abrir Partidas", href: `${base}/partidas` }
        : format === "custom"
          ? { title: "Revise o desafio", text: "Objetivo, pontos e penalidades vêm de um modelo. Ajuste ao seu.", action: "Abrir Desafio", href: `${base}/desafio` }
          : { title: "Veja como fica o telão", text: "A prévia mostra o que o público vai ver, antes de qualquer código existir.", action: "Abrir prévia", href: `${base}/previa` };
  return [
    teams,
    rules,
    { title: "Coloque ao vivo", text: "No painel, mude para Ao vivo. Aí nascem os códigos do telão e das mesas.", action: "Abrir painel", href: base },
  ];
}
