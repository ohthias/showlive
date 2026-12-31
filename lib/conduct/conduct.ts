/** Código de conduta e ocorrências: tipos, modelo e regras puras. */

export const CONDUCT_KINDS = {
  respect: "Falta de respeito",
  safety: "Risco à segurança",
  rules: "Descumprimento de regra",
  interference: "Interferência em outra equipe ou na mesa",
  other: "Outro",
} as const;
export type ConductKind = keyof typeof CONDUCT_KINDS;

export const CONDUCT_ACTIONS = {
  guidance: "Orientação",
  warning: "Advertência",
  escalated: "Levado à coordenação",
} as const;
export type ConductAction = keyof typeof CONDUCT_ACTIONS;

export const CONDUCT_MAX = 6000;

/** Texto inicial. Escrito para o ShowLive: a organização revisa e adapta. */
export const CONDUCT_TEMPLATE = `Este código vale para competidores, técnicos, voluntários e público, do credenciamento ao encerramento.

O que esperamos
• Trate todas as pessoas com respeito, dentro e fora da arena.
• Ajude outras equipes quando puder. Competir bem inclui torcer por quem está do lado.
• Deixe que os competidores montem, programem e falem pelo próprio trabalho.
• Aceite as decisões da arbitragem. Dúvidas vão pelo capitão ou técnico, com calma, à mesa.
• Cuide do espaço e do material, seu e dos outros.

O que não aceitamos
• Ofensa, ameaça, assédio ou discriminação por qualquer motivo.
• Mexer em robô, material ou anotação de outra equipe sem permissão.
• Pressionar voluntários, juízes ou competidores.
• Fotografar ou publicar imagem de criança ou adolescente sem autorização.

Segurança
• Use proteção para os olhos onde a organização pedir.
• Crianças e adolescentes ficam sempre com um adulto responsável da equipe.

Se algo acontecer
• Procure qualquer pessoa da organização. O relato é tratado com discrição.
• A organização pode orientar, advertir ou retirar do evento quem descumprir este código.`;

export function cleanConduct(body: unknown): string {
  return String(body ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, CONDUCT_MAX);
}
