import type { Db } from "@/db/client";
import { mergePrefs, type UserPrefs } from "@/lib/auth/prefs";
import { newPrize, NO_RULES, type PrizeConfig } from "@/lib/prizes/prizes";
import type { EventBlueprint } from "./blueprint-types";
import type { CreateEventInput } from "./input";

/**
 * Eventos pré-prontos do ShowLive. Ninguém salva nem edita: a configuração é
 * montada na hora pelas mesmas regras de Novo evento, e quem quiser mudar
 * guarda uma cópia na conta.
 */
export const READY_PREFIX = "pronto:";
export const isReadyId = (id: unknown): id is string => typeof id === "string" && id.startsWith(READY_PREFIX);

interface ReadyPrize extends Pick<PrizeConfig, "title" | "description"> {
  places?: 1 | 3;
  /** Nome da rubrica, "robot" (arena), "overall" (geral) ou nada: o júri decide. */
  from?: string;
}
export interface ReadyTemplate {
  id: string;
  name: string;
  description: string;
  input: Omit<CreateEventInput, "name">;
  timerSec?: number;
  settings?: Record<string, unknown>;
  prizes?: ReadyPrize[];
  /** Uma mesa por rodada, com este nome: na OBR, cada arena tem a sua. */
  mesaPerRound?: string;
}

/** Cuidados de evento grande: nada chega ao público sem conferir. */
const OFFICIAL = { requireTeamConfirmation: true, refereeEditWindowMin: 5, showTimer: true, showQrCode: true };
/** Dia leve: a mesa resolve sozinha. */
const CASUAL = { refereeEditWindowMin: 30, volunteersSeeRanking: true, showTimer: true };
const ROBOT: ReadyPrize = { title: "Desempenho do Robô", description: "A maior pontuação na arena.", places: 3, from: "robot" };
const PODIUM: ReadyPrize = { title: "Classificação", description: "As três primeiras colocadas.", places: 3, from: "robot" };

export const READY_TEMPLATES: ReadyTemplate[] = [
  {
    id: "pronto:fll-regional",
    name: "Regional FLL",
    description: "Torneio completo: arena, três salas de avaliação, semifinal e prêmios.",
    input: { format: "fll", roundCount: 3, mesaCount: 4, playoffs: "semifinal", rubricGroup: "fll", roomCount: 3, requireApproval: true },
    settings: OFFICIAL,
    prizes: [
      { title: "Champion’s Award", description: "Excelência em tudo: valores, projeto, design e arena.", from: "overall" },
      ROBOT,
      { title: "Projeto de Inovação", description: "Uma solução para o desafio da temporada.", from: "Projeto de Inovação" },
      { title: "Design do Robô", description: "Mecânica, estratégia e programação.", from: "Design do Robô" },
      { title: "Core Values", description: "Trabalho em equipe, inclusão e diversão.", from: "Valores Fundamentais" },
    ],
  },
  {
    id: "pronto:fll-amistoso",
    name: "Amistoso FLL",
    description: "Só arena, para treinar com outras equipes. A mesa vê a classificação e corrige a própria nota.",
    input: { format: "fll", roundCount: 3, mesaCount: 2, playoffs: "off", requireApproval: false },
    settings: CASUAL,
  },
  {
    id: "pronto:fll-fe",
    name: "Encontro Future Edition",
    description: "Missões da BioGlow Future Edition, cartões e a rubrica integrada.",
    input: { format: "fll_fe", roundCount: 3, mesaCount: 2, playoffs: "off", rubricGroup: "fll-fe", roomCount: 2, requireApproval: true },
    settings: OFFICIAL,
    prizes: [ROBOT],
  },
  {
    id: "pronto:obr-etapa",
    name: "Etapa OBR Resgate",
    description: "Três arenas, cada uma com a sua mesa, soma das duas maiores notas e pódio.",
    input: { format: "obr", playoffs: "off", requireApproval: true },
    settings: { ...OFFICIAL, refereeEditWindowMin: 10 },
    mesaPerRound: "Arena",
    prizes: [PODIUM],
  },
  {
    id: "pronto:ftc-qualificatoria",
    name: "Qualificatória FTC",
    description: "Partidas 2 × 2 com pontos de ranking, avaliação de portfólio e entrevista.",
    input: { format: "alliance", source: { kind: "alliance-preset", id: "ftc" }, mesaCount: 2, rubricGroup: "ftc", roomCount: 2, requireApproval: true },
    settings: OFFICIAL,
    prizes: [{ title: "Prêmio dos Juízes", description: "Uma equipe única, que não cabe em outra categoria." }, PODIUM],
  },
  {
    id: "pronto:duelo",
    name: "Torneio de sumô",
    description: "Duelos 1 × 1 com vitória por ring out. Serve também para futebol e combate.",
    input: { format: "alliance", source: { kind: "alliance-preset", id: "1v1" }, mesaCount: 2, requireApproval: false },
    settings: CASUAL,
    prizes: [PODIUM],
  },
  {
    id: "pronto:seguidor",
    name: "Copa de seguidor de linha",
    description: "Contra o relógio, com final entre os melhores tempos. O menor tempo vence.",
    input: { format: "custom", source: { kind: "preset", id: "seguidor-de-linha" }, roundCount: 3, mesaCount: 1, playoffs: "final", requireApproval: false, themeId: "placar" },
    timerSec: 180,
    settings: CASUAL,
    prizes: [PODIUM],
  },
  {
    id: "pronto:escolar",
    name: "Copa escolar de resgate",
    description: "Primeiro torneio da escola: missões simples, duas rodadas e avaliação com escala fácil.",
    input: { format: "custom", source: { kind: "preset", id: "resgate" }, roundCount: 2, mesaCount: 2, playoffs: "off", rubricGroup: "sl-beginners", roomCount: 1, requireApproval: false },
    settings: CASUAL,
    prizes: [PODIUM, { title: "Destaque da banca", description: "A equipe que mais chamou a atenção dos avaliadores." }],
  },
  {
    id: "pronto:mostra",
    name: "Mostra de projetos",
    description: "Feira de ciências ou de robótica: apresentação com nota da banca e rubricas de método e pôster.",
    input: { format: "custom", source: { kind: "preset", id: "apresentacao" }, roundCount: 1, mesaCount: 2, playoffs: "off", rubricGroup: "sl-shows", roomCount: 2, requireApproval: true, themeId: "claro" },
    settings: { showQrCode: true, celebrateScores: false },
    timerSec: 600,
    prizes: [PODIUM],
  },
];

/** Configuração completa. Do usuário vêm só a temporada, o local, quem organiza e o contato. */
async function readyBlueprint(db: Db, t: ReadyTemplate, prefs: UserPrefs): Promise<EventBlueprint> {
  // Import tardio: create.ts também usa este arquivo.
  const { blueprintFromInput } = await import("./create");
  const { organizer, contact, defaultLocation, defaultSeason } = prefs;
  const bp = await blueprintFromInput(db, "", t.name, { ...t.input, name: t.name }, mergePrefs({ defaultTheme: "season", organizer, contact, defaultLocation, defaultSeason }));
  const source = (from?: string) => {
    if (!from || from === "robot" || from === "overall") return from ?? null;
    const r = bp.rubrics.find((x) => x.name === from);
    if (!r) throw new Error(`Modelo ${t.id}: rubrica "${from}" não existe.`);
    return `rubric:${r.key}`;
  };
  return {
    ...bp,
    timerDurationSec: t.timerSec ?? bp.timerDurationSec,
    settings: { ...bp.settings, ...t.settings },
    mesas: t.mesaPerRound ? bp.rounds.map((r, i) => ({ label: `${t.mesaPerRound} ${i + 1}`, active: true, rounds: [r.key] })) : bp.mesas,
    prizes: (t.prizes ?? []).map(({ from, ...p }) => newPrize({ ...p, source: source(from), rules: NO_RULES })),
  };
}

const row = async (db: Db, t: ReadyTemplate, prefs: UserPrefs) => ({ id: t.id, name: t.name, description: t.description, updatedAt: new Date(0), blueprint: await readyBlueprint(db, t, prefs) });

export async function loadReadyTemplate(db: Db, id: string, prefs: UserPrefs) {
  const t = READY_TEMPLATES.find((x) => x.id === id);
  return t ? row(db, t, prefs) : null;
}
export const loadReadyTemplates = (db: Db, prefs: UserPrefs) => Promise.all(READY_TEMPLATES.map((t) => row(db, t, prefs)));
