"use client";

import { useEffect } from "react";

/** Prepara esta página para abrir sem internet. Só em produção: em desenvolvimento os arquivos mudam a cada edição. */
export function useOfflinePage(scope: "/mesa/" | "/credenciamento/") {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let off = false;
    void (async () => {
      try {
        // Não dá para usar serviceWorker.ready: quem entra pelo código chega aqui sem recarregar, e ele
        // só responde para o endereço em que o documento nasceu (/entrar).
        const reg = await navigator.serviceWorker.register("/sw.js", { scope });
        const worker = reg.active ?? reg.waiting ?? reg.installing;
        if (worker && worker.state !== "activated")
          await new Promise<void>((ok) => worker.addEventListener("statechange", () => worker.state === "activated" && ok()));
        // Espera a página terminar de baixar o que usa.
        await new Promise((ok) => setTimeout(ok, 2500));
        if (off || !navigator.onLine) return;
        const assets = new Set<string>();
        for (const e of performance.getEntriesByType("resource")) {
          const u = new URL(e.name, location.href);
          if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) assets.add(u.pathname);
        }
        document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src],link[href]").forEach((el) => {
          const u = new URL("src" in el ? el.src : el.href, location.href);
          if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) assets.add(u.pathname);
        });
        reg.active?.postMessage({ type: "keep", path: location.pathname, assets: [...assets] });
      } catch {
        // Navegador sem suporte ou modo privado: a mesa funciona, só não reabre sem internet.
      }
    })();
    return () => {
      off = true;
    };
  }, [scope]);
}

/** Ao sair da mesa: o próximo a usar o aparelho não encontra os dados do evento. */
export async function forgetOffline(eventId: string) {
  try {
    localStorage.removeItem(`showlive:mesa:${eventId}`);
    const reg = await navigator.serviceWorker?.getRegistration("/mesa/");
    reg?.active?.postMessage({ type: "forget" });
  } catch {}
}
