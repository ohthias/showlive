import type { MemberRole } from "@/lib/auth/access";

/**
 * Funções do painel do evento (o mesmo modelo da Bancada do RoboStage, com o
 * cargo no lugar do perfil). Ligar ou desligar muda só o que aparece: quem
 * decide o acesso continua sendo requireEventRole e requireScoreEditor.
 */
export type HubFunction = "conduzir" | "apurar" | "transmitir" | "avaliar";
export type HubFunctionPrefs = Partial<Record<MemberRole, Partial<Record<HubFunction, boolean>>>>;

export const HUB_FUNCTIONS: Record<HubFunction, { label: string; hint: string }> = {
  conduzir: { label: "Conduzir", hint: "Rodadas, cronômetro, códigos e atividade." },
  apurar: { label: "Apurar", hint: "Rodadas, classificação e atividade." },
  transmitir: { label: "Transmitir", hint: "Cena no ar, aviso e câmera do telão." },
  avaliar: { label: "Avaliar", hint: "Salas de avaliação, atrasos e fichas abertas." },
};

const ALL = Object.keys(HUB_FUNCTIONS) as HubFunction[];

export const mainFunction = (role: MemberRole): HubFunction => (role === "scorer" ? "apurar" : "conduzir");

/** O que o cargo pode ligar, com a função principal primeiro. */
export const allowedFunctions = (role: MemberRole): HubFunction[] => (role === "scorer" ? ["apurar", "avaliar"] : ALL);

/** "Avaliar" liga sozinha quando o evento tem rubricas; as outras já vêm ligadas. */
export function activeFunctions(role: MemberRole, saved: HubFunctionPrefs | undefined, hasRubrics: boolean): HubFunction[] {
  const choice = saved?.[role];
  return allowedFunctions(role).filter((f) => f === mainFunction(role) || (choice?.[f] ?? (f === "avaliar" ? hasRubrics : true)));
}

/** Nova preferência com uma função ligada ou desligada. null = o cargo não pode mexer nela. */
export function setFunction(saved: HubFunctionPrefs | undefined, role: MemberRole, fn: string, on: boolean): HubFunctionPrefs | null {
  const f = allowedFunctions(role).find((x) => x === fn);
  if (!f || f === mainFunction(role)) return null;
  return { ...saved, [role]: { ...saved?.[role], [f]: on } };
}
