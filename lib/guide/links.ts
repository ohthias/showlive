/**
 * Explicação de uma seção do evento em /recursos. A âncora é o próprio nome da
 * seção, e a Visão geral ("") tem nome fixo. Separado de features.ts para o
 * menu não levar o texto do guia inteiro ao navegador.
 */
export const guideAnchor = (section: string) => section.replace("/", "") || "visao-geral";
export const guideHref = (section: string) => `/recursos#${guideAnchor(section)}`;
