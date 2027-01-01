"use client";

import { CircleHelp, Globe, HeartHandshake, Lightbulb, ListChecks, MapPinned, Radar, UserPlus } from "lucide-react";
import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ToolDialog } from "@/components/stage";
import { guideHref } from "@/lib/guide/links";
import { BookOpen, ChartNoAxesCombined, LifeBuoy, UserCheck, Mic, CalendarDays, ClipboardList, Gauge, KeyRound, LayoutGrid, Map as MapIcon, NotebookPen, Palette, Settings2, Sparkles, Swords, Trophy, Users } from "lucide-react";

/** Seção nova precisa de explicação em lib/guide/features.ts (tests/guide.test.ts confere). */
export const SECTIONS = [
  { href: "", label: "Visão geral", icon: Gauge, admin: false },
  { href: "/central", label: "Central", icon: Radar, admin: false },
  { href: "/fila", label: "Fila", icon: ListChecks, admin: false },
  { href: "/assistente", label: "Assistente", icon: Lightbulb, admin: false },
  { href: "/planta", label: "Planta", icon: MapPinned, admin: true },
  { href: "/resumo", label: "Resumo", icon: ChartNoAxesCombined, admin: true },
  { href: "/desafio", label: "Desafio", icon: Sparkles, admin: true, only: "custom" },
  { href: "/desafio", label: "Súmula e alianças", icon: Sparkles, admin: true, only: "alliance" },
  { href: "/desafio", label: "Regras", icon: BookOpen, admin: false, only: "fll_fe" },
  { href: "/arenas", label: "Arenas e extras", icon: MapIcon, admin: true, only: "obr" },
  { href: "/equipes", label: "Equipes", icon: Users, admin: true },
  { href: "/inscricoes", label: "Inscrições", icon: UserPlus, admin: true },
  { href: "/credenciamento", label: "Credenciamento", icon: UserCheck, admin: false },
  { href: "/cronograma", label: "Cronograma", icon: CalendarDays, admin: false },
  { href: "/pontuacoes", label: "Pontuações", icon: ClipboardList, admin: true, scoresEditor: true, not: "alliance" },
  { href: "/partidas", label: "Partidas", icon: Swords, admin: true, scoresEditor: true, only: "alliance" },
  { href: "/avaliacao", label: "Avaliação", icon: NotebookPen, admin: false },
  { href: "/chamados", label: "Chamados", icon: LifeBuoy, admin: false },
  { href: "/discursos", label: "Discursos", icon: Mic, admin: true },
  { href: "/premiacao", label: "Premiação", icon: Trophy, admin: true },
  { href: "/pagina", label: "Página do evento", icon: Globe, admin: true },
  { href: "/creator", label: "Creator", icon: Palette, admin: true },
  { href: "/conduta", label: "Conduta", icon: HeartHandshake, admin: true },
  { href: "/acessos", label: "Acessos", icon: KeyRound, admin: true },
  { href: "/configuracoes", label: "Configurações", icon: Settings2, admin: true },
];

/**
 * Em que momento do evento cada seção é usada. As seções continuam todas à
 * vista; seção nova sem grupo aqui cai em "Conduzir".
 */
const GROUPS: { label: string; hrefs: string[] }[] = [
  { label: "Evento", hrefs: [""] },
  { label: "Preparar", hrefs: ["/desafio", "/arenas", "/inscricoes", "/equipes", "/cronograma", "/planta", "/credenciamento"] },
  { label: "Conduzir", hrefs: ["/central", "/fila", "/assistente", "/pontuacoes", "/partidas", "/avaliacao"] },
  { label: "Mostrar", hrefs: ["/pagina", "/creator", "/premiacao", "/discursos"] },
  { label: "Gestão", hrefs: ["/conduta", "/resumo", "/acessos", "/configuracoes"] },
];
const groupOf = (href: string) => {
  const i = GROUPS.findIndex((g) => g.hrefs.includes(href));
  return i < 0 ? 2 : i;
};

export function EventNav({ eventId, isAdmin, format, canEditScores = false }: { eventId: string; isAdmin: boolean; format: string; canEditScores?: boolean }) {
  const path = usePathname();
  const base = `/hub/${eventId}`;
  const navRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  // Na faixa horizontal (celular/tablet), mantém a aba ativa visível.
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: el.offsetLeft - nav.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }, [path]);

  const items = SECTIONS.filter(
    (i) => (isAdmin || !i.admin || ("scoresEditor" in i && canEditScores)) && (!("only" in i) || i.only === format) && (!("not" in i) || i.not !== format),
  ).sort((a, b) => groupOf(a.href) - groupOf(b.href));
  const isActive = (href: string) => (href ? path.startsWith(base + href) : path === base);
  const current = items.find((i) => i.href && isActive(i.href));
  const help = { href: guideHref(current?.href ?? ""), target: "_blank", "aria-label": `Como usar: ${current?.label ?? "Visão geral"} (abre em outra aba)` };
  const link = (active: boolean) =>
    `flex items-center gap-2.5 whitespace-nowrap rounded-md px-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
      active ? "bg-primary/10 text-primary" : "text-base-content/75 hover:bg-base-content/[0.05] hover:text-base-content"
    }`;

  return (
    <div className="flex items-center gap-2 lg:block">
      <nav
        ref={navRef}
        aria-label="Seções do evento"
        // No computador a lista rola por dentro: as últimas seções ficam à mão em tela baixa.
        className="no-scrollbar flex min-w-0 flex-1 snap-x gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] lg:max-h-[calc(100dvh-6.5rem)] lg:snap-none lg:flex-col lg:gap-0 lg:overflow-y-auto lg:rounded-lg lg:border lg:border-base-300 lg:bg-base-100 lg:p-1.5 lg:[mask-image:none]"
      >
        {items.map(({ href, label, icon: Icon }, i) => {
          const group = groupOf(href);
          const first = group > 0 && (i === 0 || groupOf(items[i - 1].href) !== group);
          return (
            <Fragment key={href + label}>
              {first && <p className="hidden px-2.5 pb-0.5 pt-2.5 text-xs text-base-content/65 lg:block">{GROUPS[group].label}</p>}
              <Link href={base + href} aria-current={isActive(href) ? "page" : undefined} className={`${link(isActive(href))} min-h-9 shrink-0 snap-start lg:min-h-[1.875rem]`}>
                <Icon size={15} aria-hidden className="shrink-0" />
                {label}
              </Link>
            </Fragment>
          );
        })}
        <Link {...help} className={`${link(false)} hidden min-h-[1.875rem] shrink-0 border-t border-base-300 lg:mt-1.5 lg:flex lg:min-h-10 lg:rounded-t-none`}>
          <CircleHelp size={15} aria-hidden className="shrink-0" />
          Como usar esta tela
        </Link>
      </nav>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-base-300 bg-base-100 px-3 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-primary lg:hidden"
      >
        <LayoutGrid size={15} aria-hidden /> Todas
      </button>
      {/* No body: a faixa tem desfoque de fundo, que prenderia a janela dentro dela. */}
      {open &&
        createPortal(
          <ToolDialog open onClose={() => setOpen(false)} size="md" title="Seções do evento">
            <div className="space-y-3 pb-2">
              {GROUPS.map((g, gi) => {
                const list = items.filter((i) => groupOf(i.href) === gi);
                if (!list.length) return null;
                return (
                  <section key={g.label}>
                    {gi > 0 && <h3 className="px-2.5 pb-1 text-xs text-base-content/65">{g.label}</h3>}
                    <ul className="grid grid-cols-2 gap-1">
                      {list.map(({ href, label, icon: Icon }) => (
                        <li key={href + label} className={gi === 0 ? "col-span-2" : ""}>
                          <Link href={base + href} onClick={() => setOpen(false)} aria-current={isActive(href) ? "page" : undefined} className={`${link(isActive(href))} min-h-11`}>
                            <Icon size={16} aria-hidden className="shrink-0" />
                            <span className="truncate">{label}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              <Link {...help} onClick={() => setOpen(false)} className={`${link(false)} min-h-11 border-t border-base-300 pt-2`}>
                <CircleHelp size={16} aria-hidden className="shrink-0" /> Como usar esta tela
              </Link>
            </div>
          </ToolDialog>,
          document.body,
        )}
    </div>
  );
}
