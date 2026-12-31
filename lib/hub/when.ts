/** "hoje", "amanhã", "em 5 dias", "há 2 dias": conta dias do calendário, não blocos de 24 h. */
export function relativeDay(at: Date, now: Date): string {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  const n = day(at) - day(now);
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  if (n === -1) return "ontem";
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`;
}
