import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft } from "lucide-react";
import { GeneralSettings } from "@/components/hub/GeneralSettings";
import { getIdentity } from "@/lib/auth/access";
import { loadCreateOptions } from "@/lib/hub/create-options";

export const dynamic = "force-dynamic";
export const metadata = { title: "Configurações gerais" };

export default async function GeneralSettingsPage() {
  const { userId } = await auth();
  const [me, { prefs, eventTemplates, readyTemplates, rubricTemplates, templates }] = await Promise.all([getIdentity(), loadCreateOptions(userId!)]);
  // As funções do painel têm ação própria e não passam por este formulário.
  const { hubFunctions: _functions, ...initial } = prefs;
  return (
    <main id="conteudo" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/hub" className="inline-flex items-center gap-1 text-xs text-base-content/65 hover:text-base-content">
        <ArrowLeft size={13} /> Meus eventos
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Configurações gerais</h1>
      <p className="mb-6 mt-2 max-w-xl text-base-content/65">Da sua conta. Valem para os eventos que você criar daqui para frente; os que já existem não mudam.</p>
      <GeneralSettings
        initial={initial}
        eventTemplates={eventTemplates.map(({ id, name }) => ({ id, name }))}
        readyTemplates={readyTemplates.map(({ id, name }) => ({ id, name }))}
        account={{ name: me?.name ?? null, email: me?.email ?? "", eventTemplates: eventTemplates.length, rubricTemplates: rubricTemplates.length, challengeTemplates: templates.length }}
        robostage={process.env.NEXT_PUBLIC_ROBOSTAGE_URL ?? "https://www.robostage.com.br"}
      />
    </main>
  );
}
