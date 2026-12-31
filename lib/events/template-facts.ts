import type { EventTemplateSummary } from "@/lib/events/templates";
import { plural } from "@/lib/hub/thread";

/** "3 rodadas, 2 mesas, 3 rubricas" de um template. */
export function templateFacts(t: EventTemplateSummary) {
  return [
    t.rounds ? plural(t.rounds, "rodada", "rodadas") : null,
    t.extras ? plural(t.extras, "desafio extra", "desafios extras") : null,
    t.playoffs ? (t.playoffs === "final" ? "final direta" : "semifinal e final") : null,
    plural(t.mesas, "mesa", "mesas"),
    t.rubrics.length ? plural(t.rubrics.length, "rubrica", "rubricas") : null,
    t.rooms ? plural(t.rooms, "sala", "salas") : null,
    t.requireApproval ? "aprovação de notas" : null,
  ].filter((x): x is string => !!x);
}
