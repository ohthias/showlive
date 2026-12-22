/**
 * Endereço do fundo para exibição. Os fundos de temporada têm versão .webp,
 * ~7× a 10× menor que o .png; o tema salvo no evento continua com o caminho
 * .png, então eventos já criados também se beneficiam, sem migração.
 */
export function backgroundSrc(url: string) {
  return url.replace(/^(\/images\/backgrounds\/background_(?:masterpiece|submerged|unearthed))\.png$/, "$1.webp");
}
