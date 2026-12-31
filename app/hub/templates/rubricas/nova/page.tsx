import { RubricTemplateEditor } from "@/components/templates/RubricTemplateEditor";
import { findPresetGroup } from "@/lib/judging/rubric-presets";

export const metadata = { title: "Novo template de rubrica" };

/** ?modelo=GRUPO:RUBRICA começa de um modelo pronto. */
export default async function NewRubricTemplatePage({ searchParams }: { searchParams: Promise<{ modelo?: string | string[] }> }) {
  const { modelo } = await searchParams;
  const [groupId, presetId] = typeof modelo === "string" ? modelo.split(":") : [];
  const preset = groupId ? findPresetGroup(groupId)?.presets.find((p) => p.id === presetId) : undefined;
  return (
    <main id="conteudo" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <RubricTemplateEditor id={null} initial={preset ? { name: preset.name, description: preset.description, weight: preset.weight ?? 1, definition: preset.definition } : null} />
    </main>
  );
}
