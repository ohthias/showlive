"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { saveSheetByLink } from "@/app/actions/rubric-links";
import { EvaluationForm, type FormEvaluation, type FormRubric } from "./EvaluationForm";

const KEY = "sl_rubrica_nome";

/** Ficha aberta pelo link de voluntários: uma rubrica, uma equipe, um envio. */
export function LinkSheet({
  slug,
  eventId,
  locked,
  sentBy,
  team,
  rubric,
  draft,
}: {
  slug: string;
  eventId: string;
  locked: boolean;
  sentBy: string | null;
  team: { id: string; name: string; number: string | null; organization: string | null };
  rubric: FormRubric;
  draft: FormEvaluation | null;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const back = `/rubrica/${slug}`;
  const evaluations = useMemo(() => (draft ? [draft] : []), [draft]);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- o nome salvo só existe no navegador
      setName(localStorage.getItem(KEY) ?? "");
    } catch {}
  }, []);

  if (sentBy)
    return (
      <div className="mx-auto max-w-lg space-y-3 rounded-tl-2xl rounded-br-2xl border border-base-300 bg-base-100 p-6">
        <CheckCircle2 size={28} className="text-success" aria-hidden />
        <h1 className="break-words text-xl font-bold">{team.name} já tem resposta</h1>
        <p className="text-sm text-base-content/75">
          {rubric.name}, enviada por {sentBy}. Se foi engano, peça a um admin do evento para reabrir a ficha e volte aqui.
        </p>
        <Link href={back} className="btn btn-outline btn-sm">
          <ArrowLeft size={15} /> Ver equipes
        </Link>
      </div>
    );

  return (
    <EvaluationForm
      eventId={eventId}
      session={{ id: team.id, status: "in_progress", startsAt: null, durationMin: 0, notes: null, teamName: team.name, teamNumber: team.number, teamOrg: team.organization, roomName: null }}
      rubrics={[rubric]}
      evaluations={evaluations}
      canEdit={!locked}
      backHref={back}
      judgeLabel={name}
      link={{
        name: (
          <label className="mt-4 block max-w-sm">
            <span className="text-sm font-medium">Seu nome</span>
            <input
              id="nome-voluntario"
              className="input input-bordered mt-1 w-full"
              autoComplete="name"
              maxLength={30}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                try {
                  localStorage.setItem(KEY, e.target.value);
                } catch {}
              }}
            />
          </label>
        ),
        ready: name.trim().length >= 2,
        save: (input) => saveSheetByLink(slug, team.id, input, name),
        onSent: () => {
          router.push(back);
          router.refresh();
        },
      }}
    />
  );
}
