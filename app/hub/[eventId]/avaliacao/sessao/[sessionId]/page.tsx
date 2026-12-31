import { notFound } from "next/navigation";
import { EvaluationForm } from "@/components/judging/EvaluationForm";
import { loadHubEvent } from "@/lib/live/hub-data";
import { hasRole } from "@/lib/auth/access";
import { getJudge, judgeCanEdit, judgingSettings, loadSessionForJudging } from "@/lib/judging/judging";
import { toFormProps } from "@/lib/judging/judging-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ficha de avaliação" };

export default async function HubSessionPage({ params }: { params: Promise<{ eventId: string; sessionId: string }> }) {
  const { eventId, sessionId } = await params;
  const { event } = await loadHubEvent(eventId);
  const [data, judge, settings] = await Promise.all([loadSessionForJudging(event.id, sessionId), getJudge(event), judgingSettings(event.id)]);
  if (!data || !judge) notFound();
  return (
    <EvaluationForm
      eventId={event.id}
      {...toFormProps(data)}
      canEdit={judgeCanEdit(judge, settings.locked)}
      backHref={`/hub/${event.id}/avaliacao`}
      judgeLabel={judge.label}
      canReopen={hasRole(judge.role ?? null, "admin")}
    />
  );
}
