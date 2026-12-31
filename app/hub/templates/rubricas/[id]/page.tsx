import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { RubricTemplateEditor } from "@/components/templates/RubricTemplateEditor";
import { loadRubricTemplatesById } from "@/lib/judging/rubric-templates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editar template de rubrica" };

export default async function RubricTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { userId }] = await Promise.all([params, auth()]);
  const [t] = await loadRubricTemplatesById(await getDb(), userId!, [id]);
  if (!t) notFound();
  return (
    <main id="conteudo" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <RubricTemplateEditor id={t.id} initial={{ name: t.name, description: t.description, weight: t.weight, definition: t.definition }} />
    </main>
  );
}
