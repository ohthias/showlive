import type { ChallengeType } from "@/lib/competition/challenge-types";

export type EventFormat = "fll" | "fll_fe" | "obr" | "custom" | "alliance";
export type PlayoffChoice = "off" | "final" | "semifinal";

/** Tudo o que dá para decidir ao criar um evento. Só nome e formato são obrigatórios. */
export interface CreateEventInput {
  name: string;
  format: EventFormat;
  season?: string;
  /**
   * Desafio personalizado: modelo pronto (preset), template salvo, ou em branco por tipo.
   * Alianças: modelo de alianças (alliance-preset) ou template salvo com alianças.
   */
  source?: { kind: "preset"; id: string } | { kind: "template"; id: string } | { kind: "blank"; type: ChallengeType } | { kind: "alliance-preset"; id: string };
  roundCount?: number;
  /**
   * Template de evento salvo na conta ou pré-pronto ("pronto:..."). Formato, regras, rodadas, mesas,
   * avaliação e visual vêm dele; daqui valem só nome, data, local, equipes,
   * inscrições e tema.
   */
  eventTemplateId?: string | null;

  /** ISO 8601. */
  startsAt?: string | null;
  location?: string | null;
  /** Mesas de arbitragem (os códigos só nascem ao vivo). */
  mesaCount?: number;
  /** Tema do telão. Vazio = preferência de quem cria. */
  themeId?: string;
  /** Lista colada, uma equipe por linha (lib/competition/team-list.ts). */
  teamsText?: string;
  /** Grupo de rubricas (lib/judging/rubric-presets) e quantas salas criar. */
  rubricGroup?: string | null;
  /** Rubricas salvas na conta, além das do grupo. */
  rubricTemplateIds?: string[];
  roomCount?: number;
  requireApproval?: boolean;
  hideScores?: boolean;
  playoffs?: PlayoffChoice;
  /** Abre a página pública de inscrição. */
  registration?: { maxTeams?: number | null } | null;
  /** Evento do calendário do RoboStage. Repetir devolve o mesmo evento. */
  robostageEventId?: string | null;
}

export const EVENT_LIMITS = { rounds: 8, mesas: 10, rooms: 10, location: 120 } as const;

/** Data do evento, ou null se vazia. Lança em data inválida ou fora do razoável. */
export function parseStartsAt(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(String(value));
  const y = d.getUTCFullYear();
  if (Number.isNaN(d.getTime()) || y < 2015 || y > 2100) throw new Error("Data do evento inválida.");
  return d;
}
