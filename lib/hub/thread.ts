import { computePlayoffs, currentRound, roundProgress } from "@/lib/competition/ranking";
import type { LiveSnapshot } from "@/lib/live/live-types";
import type { HubFacts } from "./facts-types";
import { liveBlockers } from "./readiness";

/**
 * O fio do evento: responde "o que precisa de mim agora?" conforme a fase.
 * Puro: recebe o snapshot da organização e os fatos do banco, devolve etapas.
 */
export type StepState = "feita" | "vez" | "falta" | "livre";

export interface Step {
  id: string;
  label: string;
  detail: string;
  state: StepState;
  /** Não é preciso para seguir. */
  optional?: boolean;
  /** Não impede nada, mas merece atenção. */
  warn?: boolean;
  /** Troca o rótulo do estado quando "Depois" ou "Na vez" não dizem a verdade. */
  tag?: string;
  /** `run` muda o estado do evento e sempre pede confirmação. */
  action?: { label: string; href: string } | { label: string; run: "live" | "finish" };
}

export interface Thread {
  title: string;
  steps: Step[];
  /** Etapas obrigatórias prontas e total. Ausente no ciclo ao vivo, que não é uma lista que termina. */
  progress?: { done: number; total: number };
}

type Draft = Omit<Step, "state"> & { done: boolean };

/** Só uma etapa fica na vez: a primeira obrigatória que falta. */
export function sequence(drafts: Draft[]): Step[] {
  const next = drafts.findIndex((d) => !d.done && !d.optional);
  return drafts.map(({ done, ...step }, i) => ({
    ...step,
    state: done ? "feita" : i === next ? "vez" : step.optional ? "livre" : "falta",
  }));
}

export interface ThreadInput {
  snapshot: LiveSnapshot;
  facts: HubFacts;
  isAdmin: boolean;
  canEditScores: boolean;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildThread(input: ThreadInput): Thread {
  const { status } = input.snapshot.event;
  return status === "draft" ? preparation(input) : status === "live" ? liveCycle(input) : closing(input);
}

/** Tira das etapas o que o cargo não pode abrir. */
const strip = (steps: Step[], allowed: (s: Step) => boolean) => steps.map((s) => (s.action && !allowed(s) ? { ...s, action: undefined } : s));

/* --------------------------------------------------------- preparação */

function preparation({ snapshot: s, facts, isAdmin }: ThreadInput): Thread {
  const base = `/hub/${s.event.id}`;
  const f = s.event.format;
  const teams = s.teams.length;
  const blockers = liveBlockers(teams, facts.rulesProblem);
  const quals = s.rounds.filter((r) => r.kind === "qualifying").length;
  const isAlliance = f === "alliance";
  const { rubrics, rooms, sessions } = facts.judging;
  const reg = facts.registration;
  const judgingMissing = [!rubrics && "rubricas", !rooms && "salas", !sessions && "horários"].filter(Boolean).join(", ");

  const drafts: Draft[] = [
    {
      id: "teams",
      label: "Equipes",
      done: !blockers.some((b) => b.step === "teams"),
      detail:
        (teams
          ? plural(teams, "equipe cadastrada", "equipes cadastradas")
          : reg.open
            ? "As inscrições estão abertas"
            : "Cole a lista inteira ou abra as inscrições") +
        (reg.pending ? `, ${plural(reg.pending, "inscrição para conferir", "inscrições para conferir")}.` : "."),
      warn: reg.pending > 0,
      action:
        reg.pending || (!teams && reg.open)
          ? { label: "Ver inscrições", href: `${base}/inscricoes` }
          : { label: teams ? "Ver equipes" : "Cadastrar equipes", href: `${base}/equipes` },
    },
    {
      id: "rules",
      label: isAlliance ? "Súmula das alianças" : f === "obr" ? "Arenas" : f === "custom" ? "Desafio" : "Regras",
      done: !facts.rulesProblem,
      detail: facts.rulesProblem ?? (f === "fll" || f === "fll_fe" ? `Oficiais: ${s.event.seasonLabel}` : "Prontas para a mesa. Vale revisar."),
      action:
        f === "fll"
          ? { label: "Ver regras", href: `${base}/configuracoes` }
          : { label: facts.rulesProblem ? "Resolver" : "Revisar", href: `${base}/${f === "obr" ? "arenas" : "desafio"}` },
    },
    isAlliance
      ? {
          id: "rounds",
          label: "Partidas",
          done: s.matches.length > 0,
          optional: true,
          warn: !s.matches.length,
          detail: s.matches.length ? plural(s.matches.length, "partida no cronograma", "partidas no cronograma") : "Sem partidas, a mesa não tem o que lançar.",
          action: { label: s.matches.length ? "Ver partidas" : "Gerar partidas", href: `${base}/partidas` },
        }
      : {
          id: "rounds",
          label: "Rodadas",
          done: quals > 0,
          optional: true,
          warn: !quals,
          detail: quals ? plural(quals, "rodada classificatória", "rodadas classificatórias") : "Sem rodadas, a mesa não tem o que lançar.",
          action: { label: quals ? "Ajustar" : "Criar rodadas", href: `${base}/configuracoes` },
        },
    {
      id: "mesas",
      label: "Mesas",
      done: facts.mesas > 0,
      optional: true,
      warn: !facts.mesas && facts.mesasTotal > 0,
      detail: facts.mesas
        ? plural(facts.mesas, "mesa ativa", "mesas ativas")
        : facts.mesasTotal
          ? "Todas as mesas estão desativadas."
          : "Nenhuma ainda: o ShowLive cria ao ficar ao vivo.",
      action: { label: "Ver acessos", href: `${base}/acessos` },
    },
    {
      id: "screen",
      label: "Telão",
      done: facts.screenTouched,
      optional: true,
      detail: facts.screenTouched ? "Visual ou cenas personalizados." : "Usa o visual padrão se você não mexer.",
      action: { label: "Abrir Creator", href: `${base}/creator` },
    },
    {
      id: "judging",
      label: "Avaliação",
      done: !judgingMissing,
      optional: true,
      // Começou e não terminou: aí sim avisa.
      warn: rubrics > 0 && !!judgingMissing,
      detail: !judgingMissing
        ? `${plural(rubrics, "rubrica", "rubricas")} em ${plural(rooms, "sala", "salas")}`
        : rubrics || rooms
          ? `Falta: ${judgingMissing}.`
          : "Só se o evento usa rubricas.",
      action: { label: "Preparar", href: `${base}/avaliacao${!rubrics ? "/rubricas" : !rooms ? "/salas" : ""}` },
    },
    {
      id: "page",
      label: "Página do evento",
      done: facts.page,
      optional: true,
      detail: facts.page ? "No ar para as equipes e as famílias." : "Um endereço para divulgar: data, local, regras e equipes.",
      action: { label: facts.page ? "Abrir" : "Montar", href: `${base}/pagina` },
    },
    {
      id: "schedule",
      label: "Cronograma",
      done: facts.schedule.exists,
      optional: true,
      detail: facts.schedule.published
        ? "Publicado para as equipes."
        : facts.schedule.exists
          ? "Montado, mas só a organização vê."
          : "Dias, horários e atividades do evento.",
      action: { label: facts.schedule.exists ? "Abrir" : "Montar", href: `${base}/cronograma` },
    },
    {
      id: "awards",
      label: "Premiação",
      done: facts.awards.slides > 0,
      optional: true,
      detail: facts.awards.slides
        ? `Cerimônia com ${plural(facts.awards.slides, "slide", "slides")}`
        : "Dá para montar antes e preencher as vencedoras depois.",
      action: { label: facts.awards.slides ? "Abrir" : "Montar", href: `${base}/premiacao` },
    },
    {
      id: "checkin",
      label: "Credenciamento",
      done: teams > 0 && facts.checkin.ready >= teams,
      optional: true,
      detail: facts.checkin.arrived
        ? `${facts.checkin.arrived} de ${plural(teams, "equipe chegou", "equipes chegaram")}, ${facts.checkin.ready} com tudo conferido.`
        : "No dia, marque quem chegou e o que falta entregar.",
      action: { label: "Abrir", href: `${base}/credenciamento` },
    },
    {
      id: "live",
      label: "Ir ao vivo",
      done: false,
      detail: blockers.length ? "Liberado quando as etapas obrigatórias estiverem prontas." : "Gera os códigos do telão e das mesas.",
      action: blockers.length ? undefined : { label: "Ir ao vivo", run: "live" },
    },
  ];
  const required = drafts.filter((d) => !d.optional && d.id !== "live");
  return {
    title: "O que falta para ir ao vivo",
    // Cronograma e credenciamento são abertos a qualquer membro do evento.
    steps: strip(sequence(drafts), (x) => isAdmin || x.id === "checkin" || x.id === "schedule"),
    progress: { done: required.filter((d) => d.done).length, total: required.length },
  };
}

/* ------------------------------------------------------------ ao vivo */

/** Onde a competição está. Também usado pelo fio do encerramento. */
export function competitionState(s: LiveSnapshot) {
  if (s.alliance) {
    const finals = s.matches.filter((m) => m.status === "final").length;
    const open = s.matches.filter((m) => m.status === "scheduled");
    const name = (id: string) => s.teams.find((t) => t.id === id)?.name ?? "?";
    const next = open[0];
    const sides = next ? [next.red, next.blue].filter((x) => x.length).map((x) => x.map((t) => name(t.teamId)).join(" + ")) : [];
    return {
      over: s.matches.length > 0 && finals === s.matches.length,
      missing: s.matches.length - finals,
      now: { label: "Partidas", detail: s.matches.length ? `${finals} de ${s.matches.length} com resultado` : "Nenhuma partida no cronograma" },
      next: next
        ? { label: `Próxima: Q${next.number}`, detail: sides.join(" × ") }
        : { label: "Próxima partida", detail: s.matches.length ? "Todas já foram jogadas" : "Gere o cronograma de partidas" },
      pending: s.matches.filter((m) => m.status === "pending").length,
    };
  }
  const progress = roundProgress(s.teams, s.rounds, s.scores);
  const current = currentRound(s.teams, s.rounds, s.scores);
  const playoffs = computePlayoffs(s.teams, s.rounds, s.scores, s.settings);
  const pending = s.scores.filter((x) => x.pending).length;
  const missing = progress.reduce((n, p) => n + p.total - p.done, 0);

  if (current) {
    const i = progress.findIndex((p) => p.round.id === current.id);
    const after = progress.slice(i + 1).find((p) => !p.complete)?.round;
    const wantsPlayoffs = playoffs.phase === "waiting";
    return {
      over: false,
      missing,
      now: { label: current.name, detail: `${progress[i].done} de ${progress[i].total} notas` },
      next: after
        ? { label: `Próxima: ${after.name}`, detail: "Começa quando a atual terminar" }
        : wantsPlayoffs
          ? { label: s.settings.playoffFormat === "semifinal" ? "Próxima: Semifinal" : "Próxima: Final", detail: "As equipes saem da classificação" }
          : { label: "Próxima: nenhuma", detail: "Esta é a última rodada" },
      pending,
    };
  }
  if (playoffs.phase === "semifinal" || playoffs.phase === "final") {
    const slots = playoffs.phase === "semifinal" ? playoffs.semifinal : playoffs.final;
    const done = slots.filter((x) => x.points !== undefined).length;
    return {
      over: false,
      missing: slots.length - done,
      now: {
        label: playoffs.phase === "semifinal" ? "Semifinal" : "Final",
        detail: `${done} de ${slots.length} notas · ${slots
          .filter((x) => x.points === undefined)
          .map((x) => x.team.name)
          .join(", ")}`,
      },
      next:
        playoffs.phase === "semifinal"
          ? { label: "Próxima: Final", detail: "Passam as 2 melhores da semifinal" }
          : { label: "Próxima: nenhuma", detail: "Esta é a última disputa" },
      pending,
    };
  }
  const has = progress.length > 0 && s.teams.length > 0;
  return {
    over: has && !pending,
    missing: 0,
    now: {
      label: has ? "Rodadas concluídas" : "Rodadas",
      detail: has ? (playoffs.champion ? `Campeã: ${playoffs.champion.name}` : "Todas as notas lançadas") : "Nenhuma rodada configurada",
    },
    next: { label: "Próxima rodada", detail: has ? "Não há mais rodadas" : "Crie rodadas nas configurações" },
    pending,
  };
}

/** Ciclo, não lista: as casas nunca mudam de lugar, só a vez passa de uma para outra. */
function liveCycle({ snapshot: s, facts, isAdmin, canEditScores }: ThreadInput): Thread {
  const base = `/hub/${s.event.id}`;
  const c = competitionState(s);
  const sheet = s.alliance ? "partidas" : "pontuacoes";
  const turn = c.pending && canEditScores ? "approve" : c.over ? "finish" : "now";
  const state = (id: string, done = false): StepState => (turn === id ? "vez" : done ? "feita" : id === "awards" ? "livre" : "falta");
  const ready = facts.awards.slides > 0;

  const steps: Step[] = [
    {
      id: "now",
      ...c.now,
      state: state("now", c.over),
      tag: turn !== "now" && !c.over ? "Em andamento" : undefined,
      action: { label: s.alliance ? "Ver partidas" : "Ver notas", href: `${base}/${sheet}` },
    },
    {
      id: "approve",
      label: "Aprovar notas",
      state: state("approve", !c.pending),
      detail: c.pending
        ? `${plural(c.pending, "resultado espera", "resultados esperam")} ${canEditScores ? "por você" : "a organização"}. O público só vê depois.`
        : s.settings.requireApproval
          ? "Nada esperando"
          : "O evento não exige aprovação",
      action: c.pending ? { label: "Conferir e aprovar", href: `${base}#esperando` } : undefined,
    },
    { id: "next", ...c.next, state: "falta" },
    {
      id: "awards",
      label: "Premiação",
      state: state("awards", facts.awards.live),
      detail: facts.awards.live ? "No telão agora" : ready ? "Pronta. Só vai ao telão com o evento ao vivo." : "Cerimônia ainda não montada",
      action: { label: ready ? "Apresentar" : "Montar", href: `${base}/premiacao${ready ? "/apresentar" : ""}` },
    },
    {
      id: "finish",
      label: "Encerrar",
      state: state("finish"),
      warn: turn === "finish" && ready,
      detail:
        turn === "finish"
          ? ready
            ? "Tudo lançado. Apresente a premiação antes de encerrar."
            : "Tudo lançado. O telão passa a mostrar o resultado final."
          : "Quando rodadas e finais terminarem",
      action: turn === "finish" ? { label: "Encerrar evento", run: "finish" } : undefined,
    },
  ];
  return {
    title: "Agora",
    steps: strip(steps, (x) => isAdmin || (canEditScores && (x.id === "now" || x.id === "approve"))),
  };
}

/* ---------------------------------------------------------- encerrado */

function closing({ snapshot: s, facts, isAdmin, canEditScores }: ThreadInput): Thread {
  const base = `/hub/${s.event.id}`;
  const c = competitionState(s);
  const { rubrics, drafts: openSheets } = facts.judging;
  const waiting = [
    c.pending && plural(c.pending, "resultado sem aprovar", "resultados sem aprovar"),
    openSheets && plural(openSheets, "ficha de avaliação aberta", "fichas de avaliação abertas"),
  ].filter(Boolean);
  const sheet = s.alliance ? "partidas" : "pontuacoes";

  const drafts: Draft[] = [
    {
      id: "check",
      label: "Conferir pendências",
      done: !waiting.length,
      detail: waiting.length ? `${waiting.join(" e ")}.` : "Nada ficou para trás",
      action: waiting.length ? { label: "Conferir", href: c.pending ? `${base}#esperando` : `${base}/avaliacao` } : undefined,
    },
    {
      id: "result",
      label: "Resultado final",
      done: c.over && !c.pending,
      optional: true,
      warn: !c.over && c.missing > 0,
      detail: c.over ? c.now.detail : c.missing ? `${plural(c.missing, "resultado não foi lançado", "resultados não foram lançados")}.` : c.now.detail,
      action: { label: "Ver classificação", href: `${base}#classificacao` },
    },
    ...(rubrics
      ? [
          {
            id: "feedback",
            label: "Folhas de retorno",
            done: false,
            optional: true,
            detail: "Imprima o retorno da avaliação de cada equipe.",
            action: { label: "Abrir resultados", href: `${base}/avaliacao/resultados` },
          },
        ]
      : []),
    {
      id: "csv",
      label: "Baixar CSV",
      done: false,
      optional: true,
      detail: "Todas as notas em planilha.",
      action: { label: s.alliance ? "Abrir partidas" : "Abrir pontuações", href: `${base}/${sheet}` },
    },
    {
      id: "recap",
      label: "Resumo do evento",
      done: facts.recapNotes > 0,
      detail: facts.recapNotes
        ? plural(facts.recapNotes, "anotação da organização", "anotações da organização")
        : "Anote o que melhorar no próximo, enquanto está fresco.",
      action: { label: facts.recapNotes ? "Ver resumo" : "Abrir resumo", href: `${base}/resumo` },
    },
  ];
  const required = drafts.filter((d) => !d.optional);
  return {
    title: "Fechar o evento",
    steps: strip(
      sequence(drafts),
      (x) => isAdmin || x.id === "result" || (x.id === "check" && (!c.pending || canEditScores)) || (canEditScores && x.id === "csv") || x.id === "feedback",
    ),
    progress: { done: required.filter((d) => d.done).length, total: required.length },
  };
}

/** Evento que abre no topo do /hub: ao vivo, depois a preparação mexida por último. */
export function pickFocus<T extends { id: string; status: "draft" | "live" | "finished" }>(events: T[], wanted?: string): T | null {
  return events.find((e) => e.id === wanted) ?? events.find((e) => e.status === "live") ?? events.find((e) => e.status === "draft") ?? null;
}
