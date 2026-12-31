/** Endereço secreto de um link aberto: 14 caracteres sorteados, sem letras que se confundem. */
export function linkSlug() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), (n) => abc[n % abc.length]).join("");
}
export const isLinkSlug = (v: string) => /^[a-z0-9]{14}$/.test(v);
