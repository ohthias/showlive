import type { Challenge } from "@/lib/competition/challenge-types";
import type { EventTheme } from "@/db/schema";
import type { RubricDefinition } from "@/lib/judging/rubric-types";
import type { ObrLeague, RoundMeta } from "@/lib/obr/obr-types";
import type { PageConfig } from "@/lib/page/page";
import type { PrizeConfig } from "@/lib/prizes/prizes";
import type { FormConfig } from "@/lib/registration/form";
import type { MapConfig } from "@/lib/venue/map";
import type { EventFormat } from "./input";

/**
 * A configuração de um evento, sem nada do que aconteceu nele: nem equipes,
 * pessoas, datas, notas ou códigos. É o que um template guarda e o que
 * duplicar e criar usam (lib/events/blueprint.ts).
 *
 * `key` é só um apelido interno, para mesas, salas e prêmios apontarem para
 * a rodada ou rubrica certa. O evento criado recebe ids novos.
 */
export interface EventBlueprint {
  version: 1;
  format: EventFormat;
  season: string;
  challenge: Challenge | null;
  /** Template de desafio de origem. */
  challengeTemplateId: string | null;
  league: ObrLeague | null;
  location: string | null;
  theme: EventTheme;
  timerDurationSec: number;
  /** Colunas de event_settings. O que faltar recebe o padrão do banco. */
  settings: Record<string, unknown>;
  rounds: { key: string; name: string; position: number; kind: "qualifying" | "semifinal" | "final" | "extra"; meta: RoundMeta | null }[];
  mesas: { label: string; active: boolean; rounds: string[] | null }[];
  rubrics: { key: string; name: string; description: string | null; definition: RubricDefinition; weight: number }[];
  rooms: { name: string; active: boolean; rubrics: string[] }[];
  registration: { autoApprove: boolean; maxTeams: number | null; info: string; rulesUrl: string | null; contact: string; form: FormConfig | null } | null;
  conduct: { enabled: boolean; body: string; contact: string } | null;
  page: PageConfig | null;
  map: MapConfig | null;
  prizes: PrizeConfig[];
}
