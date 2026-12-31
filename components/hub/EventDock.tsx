"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDot, ClipboardList, Timer, Tv } from "lucide-react";

/** Barra de baixo no celular, com o evento ao vivo: a organização anda pelo ginásio. */
export function EventDock({
  eventId,
  format,
  canEditScores,
  isAdmin,
  transmits,
  code,
}: {
  eventId: string;
  format: string;
  canEditScores: boolean;
  isAdmin: boolean;
  transmits: boolean;
  code: string;
}) {
  const path = usePathname();
  const base = `/hub/${eventId}`;
  // Telas com barra de ação própria ou em tela cheia: o espaço é do trabalho.
  if (/\/(creator|premiacao|planta|cronograma|avaliacao\/(sessao|rubricas))/.test(path)) return null;
  const scores = canEditScores ? `${base}/${format === "alliance" ? "partidas" : "pontuacoes"}` : `${base}#classificacao`;
  const items = [
    { href: `${base}#agora`, label: "Agora", icon: CircleDot, active: path === base },
    { href: scores, label: "Notas", icon: ClipboardList, active: canEditScores && path === scores },
    { href: `${base}#tempo`, label: "Tempo", icon: Timer },
    isAdmin
      ? { href: transmits ? `${base}#telao` : `${base}/creator`, label: "Telão", icon: Tv }
      : { href: `/e/${code}`, label: "Telão", icon: Tv, blank: true },
  ];
  return (
    <>
      {/* Reserva a altura da barra para ela não cobrir o fim da página. */}
      <div aria-hidden className="h-20 lg:hidden" />
      <nav
        aria-label="Atalhos do evento ao vivo"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-base-300 bg-base-100 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {items.map(({ href, label, icon: Icon, active, blank }: { href: string; label: string; icon: typeof Tv; active?: boolean; blank?: boolean }) => (
          <Link
            key={label}
            href={href}
            target={blank ? "_blank" : undefined}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${active ? "text-primary" : "text-base-content/75"}`}
          >
            <Icon size={20} aria-hidden /> {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
