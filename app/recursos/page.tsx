import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Bit } from "@/components/bit/Bit";
import { FeatureGuide } from "@/components/guide/FeatureGuide";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { ButtonLink } from "@/components/stage";

export const metadata: Metadata = {
  title: "Recursos",
  description: "Cada tela do ShowLive, com imagem e passo a passo: inscrições, cronograma, mesa, telão, avaliação, premiação e mais.",
};

export default function ResourcesPage() {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" tabIndex={-1}>
        <header className="mx-auto flex max-w-7xl flex-col gap-8 px-5 pb-10 pt-12 sm:px-8 md:flex-row md:items-center md:justify-between md:gap-14 md:pt-16">
          <div className="max-w-2xl">
            <h1 className="stage-display text-5xl [text-wrap:balance] sm:text-6xl">Tudo o que o ShowLive faz</h1>
            <p className="mt-5 text-lg leading-relaxed text-base-content/75 [text-wrap:pretty]">
              Cada tela com uma imagem e o passo a passo, na ordem em que você vai precisar. Leia inteiro antes do primeiro evento ou vá direto ao que procura.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <ButtonLink href="/hub/primeiro-evento" size="lg" iconRight={<ArrowRight size={20} />}>
                Criar com o Bit
              </ButtonLink>
              <Link href="/entrar" className="link">
                Tenho um código
              </Link>
            </div>
          </div>
          <Bit mood="oi" size={200} className="max-md:hidden md:mr-10" />
        </header>
        <FeatureGuide />
      </main>
      <SiteFooter />
    </>
  );
}
