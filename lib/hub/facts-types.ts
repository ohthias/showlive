/** O que o fio e os blocos precisam e o snapshot ao vivo não traz. Só contagens. */
export interface HubFacts {
  rulesProblem: string | null;
  /** Mesas ativas e total. */
  mesas: number;
  mesasTotal: number;
  screenTouched: boolean;
  judging: JudgingFacts;
  awards: { slides: number; live: boolean };
  recapNotes: number;
}

export interface JudgingFacts {
  rubrics: number;
  rooms: number;
  sessions: number;
  done: number;
  /** Fichas em rascunho. */
  drafts: number;
  /** Sessões que já deviam ter terminado e continuam abertas. */
  late: { id: string; team: string; room: string | null; startsAt: string }[];
  /** Próxima sessão de cada sala. */
  next: { id: string; team: string; room: string | null; startsAt: string }[];
}
