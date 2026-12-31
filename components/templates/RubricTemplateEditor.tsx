"use client";

import { useRouter } from "next/navigation";
import { saveRubricTemplate } from "@/app/actions/templates";
import { RubricEditor, type RubricDraft } from "@/components/judging/RubricEditor";

export function RubricTemplateEditor({ id, initial }: { id: string | null; initial: RubricDraft | null }) {
  const router = useRouter();
  return <RubricEditor noun="template" isNew={!id} initial={initial} onSave={(input) => saveRubricTemplate(id, input)} onClose={() => router.push("/hub/templates?tipo=rubricas")} />;
}
