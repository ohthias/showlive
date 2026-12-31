import Link from "next/link";

/** Prêmios (quem ganha) e Cerimônia (como se mostra) são duas partes da mesma seção. */
export function AwardsTabs({ eventId, active }: { eventId: string; active: "premios" | "cerimonia" }) {
  const tab = (id: typeof active, href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === id ? "page" : undefined}
      className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-1 font-semibold focus-visible:outline-2 focus-visible:outline-primary ${active === id ? "border-primary" : "border-transparent text-base-content/70 hover:text-base-content"}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Premiação" className="mb-5 flex gap-6 border-b border-base-300">
      {tab("premios", `/hub/${eventId}/premiacao/premios`, "Prêmios")}
      {tab("cerimonia", `/hub/${eventId}/premiacao`, "Cerimônia")}
    </nav>
  );
}
