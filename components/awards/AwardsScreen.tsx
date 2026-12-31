"use client";

import type { ReactNode } from "react";
import { WifiOff } from "lucide-react";
import type { EventTheme } from "@/db/schema";
import type { AwardsView } from "@/lib/awards/awards";
import { AwardsStage } from "./AwardsStage";

/** O que ler em voz alta quando o passo muda. */
function spoken(v: AwardsView) {
  if (v.kind === "text") return v.title;
  const now = v.shown.filter((w) => w.place === v.place);
  return v.phase === "reveal" ? `${v.title}, ${v.place}º lugar: ${now.map((w) => w.name).join(" e ")}` : v.title;
}

/** Premiação em tela cheia: substitui o telão enquanto a cerimônia está no ar. */
export function AwardsScreen({ view, theme, clockOffset, controls, offline }: { view: AwardsView; theme: EventTheme; clockOffset: number; controls?: ReactNode; offline?: boolean }) {
  return (
    <main id="conteudo" tabIndex={-1} className="fixed inset-0 z-50 overflow-hidden" style={{ background: theme.colors[0], color: theme.colors[2] }}>
      <AwardsStage view={view} theme={theme} clockOffset={clockOffset} />
      <p className="sr-only" role="status">
        {spoken(view)}
      </p>
      {controls && <div className="absolute right-4 top-4 z-10 flex items-center gap-1 opacity-0 transition hover:opacity-100 focus-within:opacity-100">{controls}</div>}
      {offline && (
        <span className="absolute bottom-3 left-3 z-10 opacity-60" title="Sem conexão" role="img" aria-label="Sem conexão">
          <WifiOff size={16} />
        </span>
      )}
    </main>
  );
}
