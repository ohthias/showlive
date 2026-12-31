"use client";

import { useEffect, useState } from "react";
import type { PageNotice } from "@/lib/page/page";
import type { LivePart } from "@/lib/page/store";

/** Mantém avisos, chamadas e agenda em dia sem recarregar a página. Sem `slug` (prévia), fica com o que recebeu. */
export function useLivePage(slug: string | null, first: LivePart, notices: PageNotice[]) {
  const [fresh, setFresh] = useState<(LivePart & { notices: PageNotice[] }) | null>(null);
  const [offset, setOffset] = useState(() => first.now - Date.now());
  const [, beat] = useState(0);
  useEffect(() => {
    const clock = setInterval(() => beat((n) => n + 1), 15_000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    if (!slug) return;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/evento/${slug}`);
        if (!r.ok) return;
        const next = await r.json();
        setFresh((cur) => (cur && next.now < cur.now ? cur : next));
        // A resposta pode ter saído do cache há alguns segundos; o relógio só importa em minutos.
        setOffset(next.now - Date.now());
      } catch {
        // Sem internet a página continua com a última informação.
      }
    };
    const id = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [slug]);
  return { live: fresh ?? first, notices: fresh?.notices ?? notices, now: Date.now() + offset };
}
