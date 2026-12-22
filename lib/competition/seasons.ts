/**
 * Temporadas da FLL. Separado de missions.ts para que as telas do hub usem a
 * lista sem levar data/missions.json (todas as missões) para o navegador.
 */
export const SEASONS = [
  { id: "bioglow", label: "BioGlow", year: "2026/27" },
  { id: "unearthed", label: "Unearthed", year: "2025/26" },
  { id: "submerged", label: "Submerged", year: "2024/25" },
  { id: "masterpiece", label: "Masterpiece", year: "2023/24" },
] as const;

export type SeasonId = (typeof SEASONS)[number]["id"];

export function isSeason(value: string): value is SeasonId {
  return SEASONS.some((s) => s.id === value);
}

export function seasonLabel(id: string): string {
  return SEASONS.find((s) => s.id === id)?.label ?? id.toUpperCase();
}
