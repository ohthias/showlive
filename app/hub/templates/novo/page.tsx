import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ChallengeBuilder } from "@/components/challenge/ChallengeBuilder";
import { blankChallenge, CHALLENGE_PRESETS, CHALLENGE_TYPES, type ChallengeType } from "@/lib/competition/challenge";
import { findAlliancePreset } from "@/lib/competition/alliance-presets";

export const metadata = { title: "Novo template" };

export default async function NewTemplatePage({ searchParams }: { searchParams: Promise<{ modelo?: string; tipo?: string; alianca?: string }> }) {
  const { modelo, tipo, alianca } = await searchParams;
  const preset = (alianca ? findAlliancePreset(alianca)?.challenge : undefined) ?? CHALLENGE_PRESETS.find((p) => p.id === modelo)?.challenge;
  const type = (tipo && tipo in CHALLENGE_TYPES ? tipo : "missions") as ChallengeType;
  const initial = preset ? structuredClone(preset) : blankChallenge(type);
  return (
    <main id="conteudo" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Link href="/hub/templates?tipo=desafios" className="inline-flex items-center gap-1 text-xs text-base-content/55 hover:text-base-content">
        <ArrowLeft size={13} /> Templates
      </Link>
      <h1 className="mb-5 mt-1 text-2xl font-bold tracking-tight">{preset ? `Novo template a partir de “${preset.name}”` : "Novo template de desafio"}</h1>
      <ChallengeBuilder initial={initial} mode={{ kind: "template", templateId: null }} />
    </main>
  );
}
