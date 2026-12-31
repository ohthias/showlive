"use client";

import { Globe, HeartHandshake, Lightbulb, ListChecks, MapPinned, Radar, UserPlus } from "lucide-react";
import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { BookOpen, ChartNoAxesCombined, LifeBuoy, UserCheck, Mic, CalendarDays, ClipboardList, Gauge, KeyRound, Map as MapIcon, NotebookPen, Palette, Settings2, Sparkles, Swords, Trophy, Users } from "lucide-react";

const ITEMS = [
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

  // Na faixa horizontal (celular/tablet), mantém a aba ativa visível.
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: el.offsetLeft - nav.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }, [path]);

  return (
    <nav
      ref={navRef}
      aria-label="Seções do evento"
      className="no-scrollbar -mx-1 flex snap-x [mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%-28px),transparent)] lg:[mask-image:none] gap-1 overflow-x-auto scroll-px-4 px-1 lg:mx-0 lg:snap-none lg:flex-col lg:gap-0.5 lg:overflow-visible lg:rounded-lg lg:border lg:border-base-300 lg:bg-base-100 lg:p-1.5"
    >
      {ITEMS.filter(
        (i) => (isAdmin || !i.admin || ("scoresEditor" in i && canEditScores)) && (!("only" in i) || i.only === format) && (!("not" in i) || i.not !== format),
      )
        .sort((a, b) => groupOf(a.href) - groupOf(b.href))
        .map(({ href, label, icon: Icon }, i, list) => {
          const group = groupOf(href);
          const first = group > 0 && (i === 0 || groupOf(list[i - 1].href) !== group);
          const full = base + href;
          const active = href ? path.startsWith(full) : path === base;
          return (
            <Fragment key={href + label}>
              {first && <p className="hidden px-2 pb-1 pt-3 text-xs font-semibold text-base-content/60 lg:block">{GROUPS[group].label}</p>}
              <Link
                href={full}
                aria-current={active ? "page" : undefined}
                className={`group flex shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-md py-1.5 pl-1.5 pr-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary lg:gap-2.5 lg:px-2 ${
                  active ? "bg-primary/10 text-primary" : "text-base-content/75 hover:bg-base-content/[0.05] hover:text-base-content"
                }`}
              >
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-md transition-colors lg:size-7 ${
                    active ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/70"
                  }`}
                >
                  <Icon size={15} />
                </span>
                {label}
              </Link>
            </Fragment>
          );
        })}
    </nav>
  );
}
