import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, LayoutTemplate, ListChecks, Plus, Ruler, Scale, Swords, Timer } from "lucide-react";
import { getDb } from "@/db/client";
import { TemplateActions } from "@/components/challenge/TemplateActions";
import { CreateEventButton } from "@/components/hub/CreateEventDialog";
import { ReadyTemplateActions, TemplateCardActions } from "@/components/templates/TemplateCardActions";
import { cornerBtn, EmptyState, Panel } from "@/components/ui/brand";
import { CHALLENGE_PRESETS, CHALLENGE_TYPES, type ChallengeType } from "@/lib/competition/challenge";
import { templateFacts } from "@/lib/events/template-facts";
import type { EventTemplateSummary } from "@/lib/events/templates";
import { loadCreateOptions } from "@/lib/hub/create-options";
import { plural } from "@/lib/hub/thread";
import { allCriteria, scoreRubric } from "@/lib/judging/rubric";
import { RUBRIC_PRESET_GROUPS } from "@/lib/judging/rubric-presets";
import { loadRubricTemplates } from "@/lib/judging/rubric-templates";
import { loadTemplates } from "@/lib/live/hub-data";
import { ALLIANCE_PRESETS } from "@/lib/competition/alliance-presets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Templates" };
const ICON = { missions: ListChecks, time: Timer, judged: Scale, measure: Ruler } as const;
const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

const TABS = [
  { id: "eventos", label: "Eventos", text: "Um evento inteiro como ponto de partida: formato, rodadas, mesas, rubricas, regras e visual do telão." },
  { id: "rubricas", label: "Rubricas", text: "Escala, critérios e pesos para usar em qualquer evento seu." },
  { id: "desafios", label: "Desafios", text: "Tipo, objetivo, regras e pontuação de um desafio próprio ou de alianças." },
] as const;
const cardClass = "flex h-full flex-col rounded-tl-2xl rounded-br-2xl border border-base-300 p-4";
const pickClass = "group block h-full rounded-tl-2xl rounded-br-2xl border border-base-300 p-4 transition hover:-translate-y-0.5 hover:border-base-content/40";

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ tipo?: string | string[] }> }) {
  const [{ userId }, { tipo }] = await Promise.all([auth(), searchParams]);
  const tab = TABS.find((t) => t.id === tipo) ?? TABS[0];
  const [options, templates, rubrics] = await Promise.all([loadCreateOptions(userId!), loadTemplates(userId!), loadRubricTemplates(await getDb(), userId!)]);
  const counts = { eventos: options.eventTemplates.length, rubricas: rubrics.length, desafios: templates.length };
  return (
    <main id="conteudo" tabIndex={-1} className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/hub" className="inline-flex items-center gap-1 text-xs text-base-content/65 hover:text-base-content">
            <ArrowLeft size={13} /> Meus eventos
          </Link>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Templates</h1>
          <p className="mt-2 max-w-xl text-base-content/65">{tab.text} Cada evento guarda a própria cópia.</p>
        </div>
        {tab.id === "eventos" ? (
          <CreateEventButton mode="template" {...options} />
        ) : (
          <Link href={tab.id === "rubricas" ? "/hub/templates/rubricas/nova" : "/hub/templates/novo"} className={`btn btn-primary ${cornerBtn}`}>
            <Plus size={16} /> Novo template
          </Link>
        )}
      </div>

      <nav aria-label="Tipos de template" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/hub/templates?tipo=${t.id}`}
            aria-current={t.id === tab.id ? "page" : undefined}
            className={`btn btn-sm rounded-full ${t.id === tab.id ? "btn-neutral" : "btn-ghost border-base-300"}`}
          >
            {t.label} <span className="font-mono text-xs opacity-75">{counts[t.id]}</span>
          </Link>
        ))}
      </nav>

      {tab.id === "eventos" && <EventTemplates mine={options.eventTemplates} ready={options.readyTemplates} />}
      {tab.id === "rubricas" && <RubricTemplates list={rubrics} />}
      {tab.id === "desafios" && (
        <>
          <Panel kicker={`/ ${templates.length} SALVOS`} title="Meus templates">
            {templates.length === 0 ? (
              <EmptyState icon={<LayoutTemplate size={22} />} title="Nenhum template ainda" text="Comece do zero ou a partir de um modelo pronto abaixo." />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {templates.map((t) => {
                  const I = t.definition.alliance ? Swords : (ICON[t.type as ChallengeType] ?? ListChecks);
                  return (
                    <li key={t.id} className="flex flex-col rounded-tl-2xl rounded-br-2xl border border-base-300 p-4">
                      <div className="flex items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-tl-lg rounded-br-lg bg-primary/10 text-primary">
                          <I size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link href={`/hub/templates/${t.id}`} className="block truncate font-bold hover:underline">
                            {t.name}
                          </Link>
                          <p className="text-xs text-base-content/55">
                            {t.definition.alliance ? "Alianças" : CHALLENGE_TYPES[t.type as ChallengeType]?.label} · {t.definition.items.length} itens · editado {fmt.format(t.updatedAt)}
                          </p>
                        </div>
                      </div>
                      {t.definition.objective && <p className="mt-3 line-clamp-2 text-sm text-base-content/65">{t.definition.objective}</p>}
                      <TemplateActions id={t.id} name={t.name} />
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel kicker="/ PONTO DE PARTIDA" title="Modelos prontos">
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {CHALLENGE_PRESETS.map(({ id, challenge }) => {
                const I = ICON[challenge.type];
                return (
                  <li key={id}>
                    <Link
                      href={`/hub/templates/novo?modelo=${id}`}
                      className="group block h-full rounded-tl-2xl rounded-br-2xl border border-base-300 p-4 transition hover:-translate-y-0.5 hover:border-base-content/40"
                    >
                      <I size={18} className="text-base-content/50 group-hover:text-primary" />
                      <p className="mt-2 font-bold">{challenge.name}</p>
                      <p className="font-mono text-[10px] tracking-wider text-base-content/50">{CHALLENGE_TYPES[challenge.type].label.toUpperCase()}</p>
                      <p className="mt-2 line-clamp-3 text-xs text-base-content/60">{challenge.objective}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel kicker="/ ALIANÇAS" title="Modelos de partidas com alianças">
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {ALLIANCE_PRESETS.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/hub/templates/novo?alianca=${p.id}`}
                    className="group block h-full rounded-tl-2xl rounded-br-2xl border border-base-300 p-4 transition hover:-translate-y-0.5 hover:border-base-content/40"
                  >
                    <Swords size={18} className="text-base-content/50 group-hover:text-error" />
                    <p className="mt-2 font-bold">{p.label}</p>
                    <p className="font-mono text-[10px] tracking-wider text-base-content/50">{p.short.toUpperCase()}</p>
                    <p className="mt-2 line-clamp-3 text-xs text-base-content/60">{p.description}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </main>
  );
}

function EventTemplates({ mine, ready }: { mine: EventTemplateSummary[]; ready: EventTemplateSummary[] }) {
  const readyPanel = (
    <Panel kicker="/ MODELO SHOWLIVE" title="Pré-prontos">
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {ready.map((t) => (
          <EventCard key={t.id} t={t}>
            <ReadyTemplateActions id={t.id} name={t.name} />
          </EventCard>
        ))}
      </ul>
    </Panel>
  );
  const minePanel = (
    <Panel kicker={`/ ${mine.length} SALVOS`} title="Meus templates">
      {mine.length === 0 ? (
        <EmptyState
          icon={<LayoutTemplate size={22} />}
          title="Nenhum template de evento"
          text="Guarde um pré-pronto, monte o seu, ou use o botão Template na lista de eventos para copiar um que já existe."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {mine.map((t) => (
            <EventCard key={t.id} t={t}>
              <TemplateCardActions kind="event" id={t.id} name={t.name} description={t.description} />
            </EventCard>
          ))}
        </ul>
      )}
    </Panel>
  );
  // Quem já salvou vê os seus primeiro; quem está começando, os pré-prontos.
  return mine.length ? (
    <>
      {minePanel}
      {readyPanel}
    </>
  ) : (
    <>
      {readyPanel}
      {minePanel}
    </>
  );
}

function EventCard({ t, children }: { t: EventTemplateSummary; children: React.ReactNode }) {
  return (
    <li className={cardClass}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="h-10 w-3 shrink-0 rounded-tl-md rounded-br-md" style={{ background: `linear-gradient(${t.colors[1]} 45%, ${t.colors[0]} 45%)` }} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-bold">{t.name}</h3>
          <p className="truncate text-xs text-base-content/65">
            {t.formatLabel}, {t.detail}
          </p>
        </div>
      </div>
      {t.description && <p className="mt-3 text-sm text-base-content/75">{t.description}</p>}
      <p className="mt-2 text-xs text-base-content/65">{[...templateFacts(t), ...t.parts].join(", ")}</p>
      {children}
    </li>
  );
}

function RubricTemplates({ list }: { list: Awaited<ReturnType<typeof loadRubricTemplates>> }) {
  return (
    <>
      <Panel kicker={`/ ${list.length} SALVOS`} title="Minhas rubricas">
        {list.length === 0 ? (
          <EmptyState icon={<Scale size={22} />} title="Nenhuma rubrica salva" text="Comece do zero, de um modelo abaixo, ou guarde uma rubrica que já está em um evento." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((t) => {
              const { criteria, max } = scoreRubric(t.definition, {});
              return (
                <li key={t.id} className={cardClass}>
                  <h3 className="truncate font-bold">{t.name}</h3>
                  <p className="text-xs text-base-content/65">
                    {plural(criteria, "critério", "critérios")}, {plural(t.definition.levels.length, "nível", "níveis")}, máximo {max}, peso {t.weight}
                  </p>
                  {t.description && <p className="mt-2 line-clamp-2 text-sm text-base-content/75">{t.description}</p>}
                  <TemplateCardActions kind="rubric" id={t.id} name={t.name} description={t.description} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {RUBRIC_PRESET_GROUPS.map((g) => (
        <Panel key={g.id} kicker={g.origin === "adapted" ? "/ MODELO ADAPTADO" : "/ MODELO SHOWLIVE"} title={g.label}>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {g.presets.map((p) => (
              <li key={p.id}>
                <Link href={`/hub/templates/rubricas/nova?modelo=${g.id}:${p.id}`} className={pickClass}>
                  <p className="font-bold group-hover:text-primary">{p.name}</p>
                  <p className="text-xs text-base-content/65">{plural(allCriteria(p.definition).length, "critério", "critérios")}</p>
                  <p className="mt-2 line-clamp-3 text-xs text-base-content/70">{p.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </>
  );
}
