import { notFound } from "next/navigation";
import { RubricTeamList } from "@/components/judging/RubricTeamList";
import { getDb } from "@/db/client";
import { loadAnswers, rubricOfSlug } from "@/lib/judging/sheets";

export const dynamic = "force-dynamic";

export default async function RubricLinkPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = await getDb();
  const ctx = await rubricOfSlug(db, slug);
  if (!ctx) notFound();
  const answers = (await loadAnswers(db, ctx.event.id, [ctx.rubric.id]))[ctx.rubric.id];
  return (
    <RubricTeamList
      slug={slug}
      eventName={ctx.event.name}
      rubricName={ctx.rubric.name}
      locked={ctx.locked}
      teams={answers.map(({ teamId, teamName, teamNumber, teamOrg, state, by }) => ({ teamId, teamName, teamNumber, teamOrg, state, by }))}
    />
  );
}
