import type { HubFunctionPrefs } from "@/lib/hub/functions";

/**
 * Preferências do usuário (por conta RoboStage). Viram os valores padrão de
 * cada evento novo e ajustam a mesa quando ele mesmo arbitra.
 */
export interface UserPrefs {
  // Organização: já vêm preenchidos em cada evento novo
  /** Quem organiza. Aparece na página do evento, quando ela for publicada. */
  organizer: string;
  /** E-mail ou telefone para as equipes. Idem. */
  contact: string;
  defaultLocation: string;
  // Evento novo
  /** Template de evento já marcado ao criar. Vazio = começar do zero. */
  defaultEventTemplate: string;
  defaultFormat: "fll" | "fll_fe" | "obr" | "custom" | "alliance";
  defaultSeason: string;
  defaultRounds: number;
  defaultTheme: string;
  defaultTimerSec: number;
  defaultRankingMode: "best" | "sum";
  defaultHideScores: boolean;
  defaultShowTimer: boolean;
  defaultCelebrate: boolean;
  /** Quantas mesas (códigos) criar se o evento ficar ao vivo sem nenhuma. */
  defaultMesaCount: number;
  defaultPlayoffs: "off" | "final" | "semifinal";
  defaultRequireApproval: boolean;
  defaultShowQrCode: boolean;
  defaultTeamDetails: boolean;
  defaultRowsPerPage: number;
  // Voluntários do evento novo
  defaultTeamConfirmation: boolean;
  /** Minutos para a mesa corrigir a própria nota (0 = não pode). */
  defaultEditWindowMin: number;
  defaultVolunteersTimer: boolean;
  defaultVolunteersRanking: boolean;
  defaultMissionImages: boolean;
  // Mesa
  mesaConfirmBeforeSend: boolean;
  mesaKeepScreenOn: boolean;
  // Hub
  hubCompactLists: boolean;
  /** Funções ligadas no painel, por cargo. Fora de DEFAULT_PREFS: tem ação própria (app/actions/hub.ts). */
  hubFunctions?: HubFunctionPrefs;
}

export const DEFAULT_PREFS: UserPrefs = {
  organizer: "",
  contact: "",
  defaultLocation: "",
  defaultEventTemplate: "",
  defaultFormat: "fll",
  defaultSeason: "bioglow",
  defaultRounds: 3,
  defaultTheme: "robostage",
  defaultTimerSec: 150,
  defaultRankingMode: "best",
  defaultHideScores: false,
  defaultShowTimer: false,
  defaultCelebrate: true,
  defaultMesaCount: 1,
  defaultPlayoffs: "off",
  defaultRequireApproval: false,
  defaultShowQrCode: false,
  defaultTeamDetails: true,
  defaultRowsPerPage: 10,
  defaultTeamConfirmation: false,
  defaultEditWindowMin: 0,
  defaultVolunteersTimer: true,
  defaultVolunteersRanking: false,
  defaultMissionImages: true,
  mesaConfirmBeforeSend: true,
  mesaKeepScreenOn: true,
  hubCompactLists: false,
};

export function mergePrefs(saved: Partial<UserPrefs> | null | undefined): UserPrefs {
  return { ...DEFAULT_PREFS, ...(saved ?? {}) };
}

const RANGE: Partial<Record<keyof UserPrefs, [number, number]>> = {
  defaultRounds: [1, 8],
  defaultTimerSec: [10, 3600],
  defaultMesaCount: [1, 10],
  defaultRowsPerPage: [5, 30],
  defaultEditWindowMin: [0, 60],
};
const CHOICES: Partial<Record<keyof UserPrefs, readonly string[]>> = {
  defaultFormat: ["fll", "fll_fe", "obr", "custom", "alliance"],
  defaultRankingMode: ["best", "sum"],
  defaultPlayoffs: ["off", "final", "semifinal"],
};
const TEXT_MAX: Partial<Record<keyof UserPrefs, number>> = { organizer: 80, contact: 120, defaultLocation: 120 };

/** Só as chaves conhecidas, com o tipo certo e dentro dos limites. O resto é descartado. */
export function cleanPrefs(patch: unknown): Partial<UserPrefs> {
  const src = (patch && typeof patch === "object" ? patch : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(DEFAULT_PREFS)) {
    const k = key as keyof UserPrefs;
    const v = src[k];
    if (typeof v !== typeof fallback) continue;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) continue;
      const [lo, hi] = RANGE[k] ?? [0, 100];
      out[k] = Math.min(hi, Math.max(lo, Math.round(v)));
    } else if (typeof v === "string") {
      if (CHOICES[k] && !CHOICES[k].includes(v)) continue;
      out[k] = v.replace(/\s+/g, " ").trim().slice(0, TEXT_MAX[k] ?? 40);
    } else out[k] = v;
  }
  return out as Partial<UserPrefs>;
}
