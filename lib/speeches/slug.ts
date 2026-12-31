/** Endereço de leitura: 14 caracteres sorteados, sem letras que se confundem. */
export function speechSlug() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), (n) => abc[n % abc.length]).join("");
}
