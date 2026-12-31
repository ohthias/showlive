import { notFound } from "next/navigation";
import { LinkSheet } from "@/components/judging/LinkSheet";
import { getDb } from "@/db/client";
import { loadLinkSheet, rubricOfSlug } from "@/lib/judging/sheets";

export const dynamic = "force-dynamic";

export default async function RubricLinkTeamPage({ params }: { params: Promise<{ slug: string; teamId: string }> }) {
  const { slug, teamId } = await params;
  const db = await getDb();
  const ctx = await rubricOfSlug(db, slug);
  const data = ctx ? await loadLinkSheet(db, ctx, teamId) : null;
  if (!ctx || !data) notFound();
  const { team, draft } = data;
  return (
    <LinkSheet
      slug={slug}
      eventId={ctx.event.id}
      locked={ctx.locked}
      sentBy={data.sentBy}
      team={{ id: team.id, name: team.name, number: team.number, organization: team.organization }}
      rubric={{ id: ctx.rubric.id, name: ctx.rubric.name, description: ctx.rubric.description, definition: ctx.rubric.definition }}
      draft={
        draft && {
          id: draft.id,
          rubricId: draft.rubricId,
          scores: draft.scores,
          comments: draft.comments,
          feedback: draft.feedback,
          status: draft.status,
          submittedByLabel: draft.submittedByLabel,
          updatedAt: draft.updatedAt.toISOString(),
        }
      }
    />
  );
}
