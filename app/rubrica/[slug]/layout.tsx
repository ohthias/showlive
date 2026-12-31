import type { Metadata } from "next";
import { Logo } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";

export const metadata: Metadata = { title: "Rubrica", robots: { index: false, follow: false } };

/** Rubrica por link, sem conta: /rubrica/SLUG */
export default function RubricLinkLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-texture="off" className="min-h-dvh bg-base-200/40">
      <header className="border-b border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <Logo size="text-base" href={null} />
          <ThemeController />
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-5">
        {children}
      </main>
    </div>
  );
}
