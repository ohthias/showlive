/**
 * Lista de equipes colada pela organização, uma por linha:
 *   "Robôs do Sertão"
 *   "12345 - Robôs do Sertão"
 *   "12345; Robôs do Sertão; Escola X"
 * Puro: a criação do evento mostra a prévia com a mesma leitura do servidor.
 */
export const MAX_TEAMS = 200;
/** 200 equipes com nome, número e organização cabem com folga. */
export const MAX_TEAMS_TEXT = 50_000;
const MAX_LINE = 300;

export interface TeamLine {
  name: string;
  number: string | null;
  organization: string | null;
}

const clean = (v: string | undefined, max: number) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function parseLine(line: string): TeamLine {
  // Sem \s* em volta do separador: em linhas com muitos espaços a expressão ficava quadrática.
  const parts = line.split(/[;\t]/).map((p) => p.trim());
  let first = clean(parts[0], 80);
  let number: string | null = null;
  const m = first.match(/^#?(\d{1,6})\s*[-–—:]\s*(.+)$/);
  if (m) {
    number = m[1];
    first = clean(m[2], 80);
  } else if (parts.length > 1 && /^\d{1,6}$/.test(first)) {
    number = first;
    first = clean(parts[1], 80);
    parts.splice(1, 1);
  }
  return { name: first.slice(0, 60), number, organization: clean(parts[1], 80) || null };
}

/** Equipes novas da lista; `skipped` conta linhas vazias de nome ou repetidas. */
export function parseTeamList(text: string, existing: Iterable<string> = []): { teams: TeamLine[]; skipped: number } {
  const seen = new Set([...existing].map((n) => n.toLowerCase()));
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const teams = lines
    .map((l) => parseLine(l.trim().slice(0, MAX_LINE)))
    .filter((t) => {
      const key = t.name.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return { teams, skipped: lines.length - teams.length };
}
