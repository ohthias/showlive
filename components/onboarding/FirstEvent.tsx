"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Clock3, FlaskConical, Link2, List, MapPin } from "lucide-react";
import { createEvent } from "@/app/actions/events";
import { Bit, BitSays, type Mood } from "@/components/bit/Bit";
import { fromLocalInput } from "@/components/judging/shared";
import { confetti } from "@/components/stage";
import { ChipGroup, DialogNote, Field, OptionCard } from "@/components/stage/core/FormDialog";
import { cornerBtn } from "@/components/ui/brand";
import { toolLinkClass } from "@/components/ui/tool";
import { arrowNav } from "@/lib/a11y/keyboard";
import { MAX_TEAMS, parseTeamList } from "@/lib/competition/team-list";
import type { EventFormat } from "@/lib/events/input";
import { templateFacts } from "@/lib/events/template-facts";
import type { EventTemplateSummary } from "@/lib/events/templates";
import { plural } from "@/lib/hub/thread";
import {
  KINDS,
  STEPS,
  chooseKind,
  draftTeams,
  emptyDraft,
  findKind,
  firstOpenStep,
  nextSteps,
  readDraft,
  stepProblem,
  toCreateInput,
  type Draft,
  type StepId,
  type TeamsMode,
} from "@/lib/onboarding/first-event";

const KEY = "showlive:primeiro-evento";
const store = {
  read: () => {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  write: (v: string | null) => {
    try {
      if (v) sessionStorage.setItem(KEY, v);
      else sessionStorage.removeItem(KEY);
    } catch {
      // Sem armazenamento o rascunho só vale enquanto a página estiver aberta.
    }
  },
};

const TEAM_MODES: { id: TeamsMode; title: string; text: string; icon: ReactNode }[] = [
  { id: "list", title: "Tenho a lista", text: "Cole os nomes, um por linha.", icon: <List size={18} /> },
  { id: "signup", title: "As equipes se inscrevem", text: "O ShowLive abre uma página de inscrição.", icon: <Link2 size={18} /> },
  { id: "sample", title: "Usar equipes de exemplo", text: "Oito nomes inventados, para ver funcionando.", icon: <FlaskConical size={18} /> },
  { id: "later", title: "Vejo isso depois", text: "O evento é criado sem equipes.", icon: <Clock3 size={18} /> },
];

const whenFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const sayWhen = (v: string) => {
  const iso = fromLocalInput(v);
  return iso ? whenFmt.format(new Date(iso)) : null;
};

/** O que o Bit diz em cada etapa: uma pergunta e, no máximo, uma explicação. */
function speech(step: StepId, d: Draft): { mood: Mood; ask: string; say: string } {
  const teams = draftTeams(d).length;
  switch (step) {
    case "tipo":
      return {
        mood: d.kind ? "feliz" : "oi",
        ask: "Oi, eu sou o Bit. Que evento vamos criar?",
        say: d.kind ? "Boa escolha. As regras já vêm prontas, e dá para mudar depois." : "São quatro perguntas rápidas. No fim, você confere tudo antes de criar.",
      };
    case "nome":
      return { mood: "ouvindo", ask: "Como ele vai se chamar?", say: "É o nome que aparece grande no telão. Olhe a prévia enquanto escreve." };
    case "quando":
      return { mood: "pensando", ask: "Quando e onde vai ser?", say: "Se ainda não sabe, pode continuar. Os dois campos ficam nas configurações do evento." };
    case "equipes":
      return {
        mood: teams ? "feliz" : "ouvindo",
        ask: "E as equipes?",
        say: teams && teams <= MAX_TEAMS ? `Já conheço ${plural(teams, "equipe", "equipes")}. Elas aparecem na prévia.` : "É a única coisa que não pode faltar na hora de ir ao vivo. Escolha o que for mais fácil agora.",
      };
    case "conferir":
      return {
        mood: "pensando",
        ask: "Confere comigo?",
        say:
          d.teamsMode === "signup"
            ? "Ao criar, o evento fica em preparação. Só a página de inscrição já nasce aberta."
            : "Ao criar, o evento fica em preparação: só a organização vê, e dá para ensaiar e zerar as notas.",
      };
  }
}

export function FirstEvent({ templates, defaultLocation }: { templates: EventTemplateSummary[]; defaultLocation: string }) {
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(defaultLocation));
  const [step, setStep] = useState<StepId>("tipo");
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [created, setCreated] = useState<{ id: string; format: EventFormat; draft: Draft } | null>(null);
  const askRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Recarregar a página não perde as respostas. Depois de montar, para não divergir do servidor.
  useEffect(() => {
    const saved = readDraft(store.read());
    if (saved?.kind) {
      setDraft(saved);
      setStep(firstOpenStep(saved));
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded && !created) store.write(draft.kind ? JSON.stringify(draft) : null);
  }, [draft, loaded, created]);

  // Ao trocar de etapa, o foco vai para a pergunta: leitor de tela e teclado seguem dali.
  useEffect(() => {
    if (!moved.current) return;
    askRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, created]);

  const index = STEPS.findIndex((s) => s.id === step);
  const template = templates.find((t) => t.id === draft.template);
  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setProblem(null);
  };
  const go = (id: StepId) => {
    moved.current = true;
    setProblem(null);
    setStep(id);
  };

  const create = () => {
    if (!template || pending) return;
    start(async () => {
      try {
        const r = await createEvent(toCreateInput(draft, template.format, fromLocalInput(draft.when)));
        if (!r.ok) return setProblem(r.error);
        store.write(null);
        moved.current = true;
        setCreated({ id: r.data.id, format: r.data.format, draft });
        confetti();
      } catch {
        setProblem("Sem conexão com o servidor. Confira a internet e veja a lista de eventos antes de tentar de novo.");
      }
    });
  };
  const next = () => {
    const p = stepProblem(draft, step);
    if (p) return setProblem(p);
    if (step !== "conferir") return go(STEPS[index + 1].id);
    // Rascunho recuperado pode ter ficado incompleto: volta para onde falta.
    const open = firstOpenStep(draft);
    return open === "conferir" ? create() : go(open);
  };

  if (created) return <Done {...created} askRef={askRef} />;

  const { mood, ask, say } = speech(step, draft);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
      <form
        className="min-w-0"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        <Progress index={index} draft={draft} onGo={go} />

        <div className="mt-6 flex items-end gap-4 sm:gap-6">
          <Bit mood={mood} size={88} className="mb-1 max-sm:[zoom:0.72]" />
          <BitSays className="min-w-0 flex-1">
            <h1 ref={askRef} tabIndex={-1} className="text-xl font-black tracking-tight outline-none sm:text-2xl">
              {ask}
            </h1>
            <p aria-live="polite" className="mt-1 text-base-content/70">
              {say}
            </p>
          </BitSays>
        </div>

        <div className="mt-7 min-h-64">
          {step === "tipo" && <KindStep draft={draft} templates={templates} onKind={(id) => patch(chooseKind(draft, id))} onTemplate={(t) => patch({ template: t })} />}

          {step === "nome" && (
            <Field label="Nome do evento" hint={`${draft.name.length} de 80 letras`}>
              <input
                autoFocus
                maxLength={80}
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="Ex.: Copa de Robótica da Escola Aurora"
                aria-invalid={!!problem}
                aria-describedby={problem ? "bit-problema" : undefined}
                className="input input-bordered input-lg w-full"
              />
            </Field>
          )}

          {step === "quando" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Início" optional hint={sayWhen(draft.when) ?? undefined}>
                <input type="datetime-local" value={draft.when} onChange={(e) => patch({ when: e.target.value })} className="input input-bordered w-full" />
              </Field>
              <Field label="Local" optional>
                <span className="input input-bordered flex w-full items-center gap-2">
                  <MapPin size={15} className="shrink-0 text-base-content/60" aria-hidden />
                  <input className="min-w-0 grow" maxLength={120} value={draft.location} onChange={(e) => patch({ location: e.target.value })} placeholder="Ex.: Ginásio da escola" />
                </span>
              </Field>
            </div>
          )}

          {step === "equipes" && <TeamsStep draft={draft} patch={patch} />}
          {step === "conferir" && template && <Review draft={draft} template={template} onGo={go} />}
        </div>

        {problem && (
          <div id="bit-problema" className="mt-5">
            <DialogNote tone="error">{problem}</DialogNote>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-5">
          {index > 0 ? (
            <button type="button" className="btn btn-ghost gap-2" onClick={() => go(STEPS[index - 1].id)} disabled={pending}>
              <ArrowLeft size={16} /> Voltar
            </button>
          ) : (
            <Link href="/hub?novo=" className="link link-hover text-sm text-base-content/70">
              Prefiro preencher tudo sozinho
            </Link>
          )}
          <button type="submit" className={`btn btn-primary gap-2 ${cornerBtn}`} disabled={pending}>
            {step === "conferir" ? "Criar evento" : step === "quando" && !draft.when && !draft.location.trim() ? "Ainda não sei" : "Continuar"}
            {pending ? <span className="loading loading-spinner loading-sm" /> : step === "conferir" ? <Check size={16} /> : <ArrowRight size={16} />}
          </button>
        </div>
      </form>

      {/* No celular a prévia só aparece na conferência, para não empurrar a pergunta. */}
      <aside className={`lg:sticky lg:top-20 lg:block lg:self-start ${step === "conferir" ? "" : "hidden"}`}>
        <ScreenSketch draft={draft} template={template} />
      </aside>
    </div>
  );
}

function Progress({ index, draft, onGo }: { index: number; draft: Draft; onGo: (id: StepId) => void }) {
  // Só volta para etapa já respondida; para a frente, pelo botão.
  const reach = STEPS.findIndex((s) => s.id === firstOpenStep(draft));
  return (
    <nav aria-label="Etapas">
      <ol className="grid grid-cols-5 gap-1.5">
        {STEPS.map((s, i) => {
          const current = i === index;
          const done = i < index;
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={current || i > index || i > reach}
                aria-current={current ? "step" : undefined}
                onClick={() => onGo(s.id)}
                className="group block w-full rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span aria-hidden className={`block h-1.5 rounded-full transition-colors ${current ? "bg-primary" : done ? "bg-base-content/60 group-enabled:group-hover:bg-primary" : "bg-base-300"}`} />
                <span className={`mt-1.5 block truncate text-xs max-sm:sr-only ${current ? "font-bold" : "text-base-content/65"}`}>
                  {s.label}
                  {done && <span className="sr-only">, respondida</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-base-content/65 sm:hidden" aria-hidden>
        {index + 1} de {STEPS.length}: {STEPS[index].label}
      </p>
    </nav>
  );
}

function KindStep({ draft, templates, onKind, onTemplate }: { draft: Draft; templates: EventTemplateSummary[]; onKind: (id: string) => void; onTemplate: (id: string) => void }) {
  const kind = findKind(draft.kind);
  const template = templates.find((t) => t.id === draft.template);
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Tipo de evento" onKeyDown={arrowNav} className="grid gap-2.5 sm:grid-cols-2">
        {KINDS.map((k) => {
          const colors = templates.find((t) => t.id === k.options[0].template)?.colors;
          return (
            <OptionCard
              key={k.id}
              active={k.id === draft.kind}
              onClick={() => onKind(k.id)}
              icon={
                k.sample ? (
                  <FlaskConical size={18} />
                ) : (
                  <span aria-hidden className="h-6 w-2.5 rounded-tl-md rounded-br-md" style={{ background: colors ? `linear-gradient(${colors[1]} 45%, ${colors[0]} 45%)` : undefined }} />
                )
              }
              title={k.title}
              description={k.text}
            />
          );
        })}
      </div>
      {kind && template && (
        <div className="rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md bg-base-200/60 p-4">
          {kind.options.length > 1 && (
            <div className="mb-3">
              <p className="mb-2 text-sm font-medium">Qual deles?</p>
              <ChipGroup ariaLabel="Modelo" value={template.id} onChange={onTemplate} options={kind.options.map((o) => ({ value: o.template, label: o.label }))} />
            </div>
          )}
          {!kind.sample && <p className="text-sm">{template.description}</p>}
          <p className={`text-sm text-base-content/70 ${kind.sample ? "" : "mt-1"}`}>Já vem com {templateFacts(template).join(", ")}.</p>
        </div>
      )}
    </div>
  );
}

function TeamsStep({ draft, patch }: { draft: Draft; patch: (p: Partial<Draft>) => void }) {
  const list = useMemo(() => parseTeamList(draft.teamsText), [draft.teamsText]);
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Como cadastrar as equipes" onKeyDown={arrowNav} className="grid gap-2.5 sm:grid-cols-2">
        {TEAM_MODES.map((m) => (
          <OptionCard key={m.id} active={draft.teamsMode === m.id} onClick={() => patch({ teamsMode: m.id })} icon={m.icon} title={m.title} description={m.text} />
        ))}
      </div>
      {draft.teamsMode === "list" && (
        <Field
          label="Lista de equipes"
          hint={
            list.teams.length
              ? `${plural(list.teams.length, "equipe lida", "equipes lidas")}${list.skipped ? `, ${plural(list.skipped, "linha repetida ou vazia", "linhas repetidas ou vazias")}` : ""}`
              : "Número e escola são opcionais. Copiar de uma planilha também funciona."
          }
        >
          <textarea
            rows={7}
            value={draft.teamsText}
            onChange={(e) => patch({ teamsText: e.target.value })}
            placeholder={"Robôs do Sertão\n12345 - Mecatrônicos\n54321; LEGOlândia; Escola Estadual"}
            className="textarea textarea-bordered w-full font-mono text-sm"
          />
        </Field>
      )}
      {draft.teamsMode === "signup" && (
        <Field label="Quantas vagas?" optional hint="O link fica em Inscrições, depois de criar. Você confere cada pedido antes de a equipe entrar." className="max-w-sm">
          <input type="number" inputMode="numeric" min={1} max={MAX_TEAMS} value={draft.maxTeams} onChange={(e) => patch({ maxTeams: e.target.value.slice(0, 3) })} placeholder="Sem limite" className="input input-bordered w-full" />
        </Field>
      )}
    </div>
  );
}

function Review({ draft, template, onGo }: { draft: Draft; template: EventTemplateSummary; onGo: (id: StepId) => void }) {
  const teams = draftTeams(draft).length;
  const kind = findKind(draft.kind);
  const option = kind?.options.find((o) => o.template === draft.template);
  const rows: { step: StepId; label: string; value: string }[] = [
    { step: "tipo", label: "Tipo", value: kind?.sample ? "Ensaio, com as regras do Amistoso FLL" : [kind?.title, kind && kind.options.length > 1 ? option?.label : null].filter(Boolean).join(", ") },
    { step: "nome", label: "Nome", value: draft.name.trim() },
    { step: "quando", label: "Data e local", value: [sayWhen(draft.when), draft.location.trim()].filter(Boolean).join(", ") || "A definir" },
    {
      step: "equipes",
      label: "Equipes",
      value:
        draft.teamsMode === "signup"
          ? `Inscrição por link${Number(draft.maxTeams) > 0 ? `, ${plural(Number(draft.maxTeams), "vaga", "vagas")}` : ""}`
          : draft.teamsMode === "sample"
            ? `${teams} de exemplo`
            : teams
              ? plural(teams, "equipe", "equipes")
              : "Cadastrar depois",
    },
  ];
  return (
    <div className="space-y-5">
      <dl className="divide-y divide-base-300 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100">
        {rows.map((r) => (
          <div key={r.step} className="flex items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1 sm:flex sm:gap-4">
              <dt className="w-28 shrink-0 text-sm text-base-content/65">{r.label}</dt>
              <dd className="min-w-0 font-semibold [overflow-wrap:anywhere]">{r.value}</dd>
            </div>
            <button type="button" onClick={() => onGo(r.step)} className={toolLinkClass("ghost", "sm")} aria-label={`Mudar ${r.label.toLowerCase()}`}>
              Mudar
            </button>
          </div>
        ))}
      </dl>
      <div>
        <h2 className="text-sm font-bold">O que já deixo pronto</h2>
        <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {[...templateFacts(template), ...template.parts.filter((p) => p === "prêmios")].map((f) => (
            <li key={f} className="flex items-center gap-2">
              <Check size={15} className="shrink-0 text-success" aria-hidden /> {f}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** O telão como vai ficar, com o que já foi respondido. É um esboço: o de verdade abre na prévia do evento. */
function ScreenSketch({ draft, template }: { draft: Draft; template?: EventTemplateSummary }) {
  const [bg, accent, text] = template?.colors ?? ["#1f1c18", "#e04444", "#f3ecdc"];
  const teams = draftTeams(draft);
  const shown = teams.slice(0, 6);
  const name = draft.name.trim();
  return (
    <figure>
      <div className="overflow-hidden rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md p-5" style={{ background: bg, color: text }}>
        <p className="text-xs opacity-75">{template ? template.formatLabel : "Seu evento"}</p>
        <p className={`mt-1 line-clamp-3 text-2xl font-black leading-tight tracking-tight [overflow-wrap:anywhere] ${name ? "" : "opacity-40"}`}>{name || "Nome do evento"}</p>
        <span aria-hidden className="mt-3 block h-1 w-12" style={{ background: accent }} />
        <p className="mt-3 min-h-10 text-[13px] leading-5 opacity-80">{[sayWhen(draft.when), draft.location.trim()].filter(Boolean).join(", ")}</p>
        <ol className="mt-3 space-y-1.5">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex h-8 items-center gap-2.5 rounded-tl-lg rounded-br-lg px-2.5 text-[13px]" style={{ background: `color-mix(in oklab, ${text} 9%, transparent)` }}>
              {shown[i] ? (
                <>
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: accent }} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{shown[i]}</span>
                </>
              ) : (
                <span aria-hidden className="h-1.5 rounded-full" style={{ width: `${62 - i * 6}%`, background: `color-mix(in oklab, ${text} 18%, transparent)` }} />
              )}
            </li>
          ))}
        </ol>
        <p className="mt-2 h-5 text-xs opacity-75">{teams.length > 6 ? `e mais ${teams.length - 6}` : ""}</p>
      </div>
      <figcaption className="mt-2 text-xs text-base-content/65">Esboço do telão com o que você já respondeu.</figcaption>
    </figure>
  );
}

function Done({ id, format, draft, askRef }: { id: string; format: EventFormat; draft: Draft; askRef: React.RefObject<HTMLHeadingElement | null> }) {
  const steps = nextSteps(id, format, draft.teamsMode);
  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-end gap-4 sm:gap-6">
        <Bit mood="feliz" size={112} className="mb-1 max-sm:[zoom:0.65]" />
        <BitSays className="min-w-0 flex-1">
          <h1 ref={askRef} tabIndex={-1} className="text-xl font-black tracking-tight outline-none sm:text-2xl">
            Pronto, seu evento existe!
          </h1>
          <p className="mt-1 text-base-content/70">
            <b className="text-base-content [overflow-wrap:anywhere]">{draft.name.trim()}</b> está em preparação. Este é o caminho até o público ver:
          </p>
        </BitSays>
      </div>
      <ol className="mt-8 divide-y divide-base-300 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-tl-lg rounded-br-lg bg-base-200 font-black">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-56">
              <h2 className="font-bold">{s.title}</h2>
              <p className="mt-0.5 text-sm text-base-content/70">{s.text}</p>
            </div>
            <Link href={s.href} className={toolLinkClass("outline", "md")}>
              {s.action}
            </Link>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <Link href="/recursos" className="link text-sm">
          Conhecer os recursos do ShowLive
        </Link>
        <Link href={`/hub/${id}`} className={`btn btn-primary gap-2 ${cornerBtn}`}>
          Abrir meu evento <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
