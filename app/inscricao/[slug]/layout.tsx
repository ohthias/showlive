import type { Metadata } from "next";
import { Logo } from "@/components/ui/brand";
import { ThemeController } from "@/components/ui/ThemeController";

export const metadata: Metadata = { title: "Inscrição", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function RegistrationLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-texture="off" className="stage-tool min-h-dvh bg-base-200/40">
      <header className="border-b border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2.5">
          <Logo size="text-base" href={null} />
          <ThemeController />
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
