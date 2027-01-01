import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { ArrowRight, CalendarClock } from "lucide-react";
import { Bit } from "@/components/bit/Bit";
import { CreateEventButton } from "@/components/hub/CreateEventDialog";
import { DuplicateEventButton } from "@/components/hub/DuplicateEventButton";
import { EventWhen } from "@/components/hub/EventWhen";
import { SaveEventTemplateButton } from "@/components/hub/SaveEventTemplateButton";
import { StatusPill } from "@/components/hub/StatusPill";
import { LiveThreadView } from "@/components/hub/ThreadView";
import { cornerBtn } from "@/components/ui/brand";
import { toolLinkClass } from "@/components/ui/tool";
import { getIdentity, hasRole, requireEventRole } from "@/lib/auth/access";
import { formatLabel } from "@/lib/competition/event-format";
import { loadCreateOptions } from "@/lib/hub/create-options";
import { loadHubFacts } from "@/lib/hub/facts";
import { pickFocus, plural } from "@/lib/hub/thread";
import { listMyEvents, type MyEvent } from "@/lib/live/hub-data";
import { buildSnapshot } from "@/lib/live/snapshot";

export const dynamic = "force-dynamic";

const ROLE_LABEL = { owner: "Dono", admin: "Admin", scorer: "Apurador" } as const;
const SECTIONS = [
  { status: "live", title: "Ao vivo", action: "Conduzir" },
  { status: "draft", title: "Em preparação", action: "Continuar" },
  { status: "finished", title: "Encerrados", action: "Ver resultado" },
] as const;

/** Fio do evento em foco. Falhar aqui não pode derrubar a lista de eventos. */
async function loadFocus(id: string) {
  try {
    const { event, role } = await requireEventRole(id, "scorer");
    const [snapshot, facts] = await Promise.all([buildSnapshot(event, "staff"), loadHubFacts(event)]);
    const isAdmin = hasRole(role, "admin");
    return { snapshot, facts, isAdmin, canEditScores: isAdmin || snapshot.settings.scorersCanEdit };
  } catch (err) {
    console.error("[hub] fio do evento", err);
    return null;
  }
}

/** Preparação: o que tem data vem antes, do mais próximo ao mais distante. */
function order(events: MyEvent[], status: MyEvent["status"]) {
  const list = events.filter((e) => e.status === status);
  if (status !== "draft") return list;
  return list.sort((a, b) => (a.startsAt?.getTime() ?? Infinity) - (b.startsAt?.getTime() ?? Infinity) || b.updatedAt.getTime() - a.updatedAt.getTime());
}

export default async function HubHome({ searchParams }: { searchParams: Promise<{ evento?: string | string[]; novo?: string | string[] }> }) {
  const [{ userId }, { evento, novo }] = await Promise.all([auth(), searchParams]);
  const [me, events, options] = await Promise.all([getIdentity(), listMyEvents(userId!), loadCreateOptions(userId!)]);
  const focus = pickFocus(events, typeof evento === "string" ? evento : undefined);
  const thread = focus ? await loadFocus(focus.id) : null;
  const eventTemplates = options.eventTemplates.map(({ id, name }) => ({ id, name }));
  // /hub?novo=ID abre a janela com o template marcado (botão "Usar" em Templates).
  const create = { ...options, startWith: typeof novo === "string" ? novo : undefined };
  // Quem só foi convidado para ajudar também nunca criou um evento.
  const firstTime = !events.some((e) => e.role === "owner");

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="stage-display text-3xl sm:text-4xl">Olá, {me?.name?.split(" ")[0] ?? "organizador"}</h1>
        {events.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {firstTime && (
              <Link href="/hub/primeiro-evento" className={toolLinkClass("ghost", "md")}>
                Criar com a ajuda do Bit
              </Link>
            )}
            <CreateEventButton quiet={!!thread} {...create} />
          </div>
        )}
      </div>

      {events.length === 0 && (
        <div className="mt-8">
          <div className="flex flex-col items-start gap-6 rounded-tl-[2rem] rounded-br-[2rem] rounded-tr-md rounded-bl-md bg-base-200/60 p-6 sm:flex-row sm:items-center sm:gap-10 sm:p-10">
            <Bit mood="oi" size={128} className="max-sm:[zoom:0.7]" />
            <div className="min-w-0">
              <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Vamos criar seu primeiro evento?</h2>
              <p className="mt-2 max-w-lg text-base-content/70">
                O Bit faz quatro perguntas e deixa regras, rodadas e mesas prontas. Dá para ensaiar à vontade e zerar as notas depois.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link href="/hub/primeiro-evento" className={`btn btn-primary gap-2 ${cornerBtn}`}>
                  Criar com o Bit <ArrowRight size={17} />
                </Link>
                <CreateEventButton {...create} quiet label="Criar sem ajuda" />
              </div>
              <Link href="/recursos" className="link mt-4 inline-block text-sm text-base-content/70">
                Ver o que o ShowLive faz
              </Link>
            </div>
          </div>
          <h2 className="mt-8 text-lg font-black tracking-tight">Ou comece de um pré-pronto</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {options.readyTemplates.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/hub?novo=${t.id}`}
                  className="flex h-full items-start gap-3 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100 p-4 transition-colors hover:border-base-content/40"
                >
                  <span aria-hidden className="h-10 w-3 shrink-0 rounded-tl-md rounded-br-md" style={{ background: `linear-gradient(${t.colors[1]} 45%, ${t.colors[0]} 45%)` }} />
                  <span className="min-w-0">
                    <span className="block font-bold">{t.name}</span>
                    <span className="mt-0.5 block text-[13px] text-base-content/65">{t.description}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {focus && thread && (
        <div className="mt-6">
          <LiveThreadView
            key={`${focus.id}:${focus.status}`}
            initial={thread.snapshot}
            facts={thread.facts}
            isAdmin={thread.isAdmin}
            canEditScores={thread.canEditScores}
            heading={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate text-lg font-black tracking-tight">{focus.name}</p>
                  <EventWhen
                    startsAt={focus.startsAt?.toISOString() ?? null}
                    location={focus.location}
                    relative={focus.status === "draft"}
                    className="text-[13px]"
                  />
                </div>
                <StatusPill status={focus.status} />
                <Link href={`/hub/${focus.id}`} className={toolLinkClass("outline", "md")}>
                  Abrir evento <ArrowRight size={15} />
                </Link>
              </div>
            }
          />
        </div>
      )}

      {SECTIONS.map(({ status, title, action }) => {
        const list = order(events, status);
        if (!list.length) return null;
        return (
          <section key={status} aria-labelledby={`sec-${status}`} className="mt-8">
            <h2 id={`sec-${status}`} className="text-lg font-black tracking-tight">
              {title} <span className="font-mono text-sm font-medium text-base-content/60">{list.length}</span>
            </h2>
            <ul className="mt-3 divide-y divide-base-300 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-base-300 bg-base-100">
              {list.map((e) => (
                <EventRow key={e.id} e={e} action={action} focused={e.id === focus?.id && !!thread} templates={eventTemplates} />
              ))}
            </ul>
          </section>
        );
      })}

      <p className="mt-10 flex items-center gap-2 text-xs text-base-content/60">
        <CalendarClock size={14} aria-hidden />
        Convidaram você com outro e-mail? Peça para convidarem o e-mail da sua conta RoboStage.
      </p>
    </main>
  );
}

function EventRow({ e, action, focused, templates }: { e: MyEvent; action: string; focused: boolean; templates: { id: string; name: string }[] }) {
  const label = formatLabel(e);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:grid lg:grid-cols-[0.75rem_minmax(0,1fr)_11rem_4.5rem_4.5rem_27rem]">
      <span
        aria-hidden
        className="hidden h-10 w-3 shrink-0 rounded-tl-md rounded-br-md sm:block"
        style={{ background: `linear-gradient(${e.theme.colors[1]} 45%, ${e.theme.colors[0]} 45%)` }}
      />
      <div className="min-w-0 flex-1 basis-60">
        <Link href={`/hub/${e.id}`} className="block truncate font-bold hover:text-primary">
          {e.name}
        </Link>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-base-content/65">
          <span>
            {label.kind}, {label.name}
          </span>
          <EventWhen startsAt={e.startsAt?.toISOString() ?? null} location={e.location} />
        </p>
      </div>
      <p className="text-[13px] text-base-content/65">
        {plural(e.teams, "equipe", "equipes")}
        {e.status !== "draft" && `, ${plural(e.scores, "resultado", "resultados")}`}
        {e.pending > 0 && <span className="block font-semibold text-base-content">{plural(e.pending, "espera aprovação", "esperam aprovação")}</span>}
      </p>
      <p className="text-[13px] text-base-content/65">{ROLE_LABEL[e.role]}</p>
      <p className="font-mono text-sm font-bold tracking-wider max-lg:empty:hidden">{e.code}</p>
      <div className="flex flex-wrap items-center justify-end gap-1 max-sm:w-full max-sm:justify-between">
        {e.role !== "scorer" && <DuplicateEventButton eventId={e.id} name={e.name} />}
        {e.role !== "scorer" && <SaveEventTemplateButton eventId={e.id} name={e.name} templates={templates} />}
        {focused ? (
          <span className="inline-flex h-9 items-center px-3.5 text-[13px] text-base-content/60">No topo</span>
        ) : (
          <Link href={`/hub?evento=${e.id}`} className={toolLinkClass("ghost", "md")} aria-label={`Mostrar ${e.name} no topo`}>
            Ver no topo
          </Link>
        )}
        <Link href={`/hub/${e.id}`} className={toolLinkClass("outline", "md")} aria-label={`${action}: ${e.name}`}>
          {action}
        </Link>
      </div>
    </li>
  );
}
