export const TABS = [
  { id: "visual", label: "Visual" },
  { id: "cenas", label: "Cenas" },
  { id: "transicoes", label: "Transições" },
  { id: "celular", label: "Celular" },
  { id: "exibicao", label: "Exibição" },
] as const;

export type TabId = (typeof TABS)[number]["id"];
