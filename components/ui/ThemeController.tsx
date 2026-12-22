"use client";

import { ThemeToggle } from "@/components/stage";

/** Alternador de tema da Stage UI (mesma chave de armazenamento do RoboStage). */
export function ThemeController({ className }: { className?: string }) {
  return <ThemeToggle className={className} />;
}
