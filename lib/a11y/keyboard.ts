import type { KeyboardEvent } from "react";

const NEXT = new Set(["ArrowRight", "ArrowDown"]);
const PREV = new Set(["ArrowLeft", "ArrowUp"]);

/**
 * Setas, Home e End dentro de um grupo de `role="radio"` ou `role="tab"`,
 * como o teclado faz num grupo nativo. Use no `onKeyDown` do contêiner.
 *
 * `activate: false` só move o foco: é o certo quando escolher tem efeito
 * imediato (mudar o status do evento, por exemplo).
 */
export function arrowNav(e: KeyboardEvent<HTMLElement>, { activate = true }: { activate?: boolean } = {}) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled), [role="tab"]:not(:disabled)'));
  const i = items.indexOf(document.activeElement as HTMLElement);
  if (i < 0) return;
  const n = items.length;
  const to = NEXT.has(e.key) ? (i + 1) % n : PREV.has(e.key) ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
  if (to < 0) return;
  e.preventDefault();
  const el = items[to];
  el.focus();
  // Clicar num rádio já marcado o desmarcaria em algumas súmulas.
  if (activate && el.getAttribute("aria-checked") !== "true" && el.getAttribute("aria-selected") !== "true") el.click();
}
