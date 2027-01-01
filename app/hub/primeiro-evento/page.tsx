import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft } from "lucide-react";
import { FirstEvent } from "@/components/onboarding/FirstEvent";
import { getDb } from "@/db/client";
import { loadReadyTemplates } from "@/lib/events/ready-templates";
import { summarizeTemplate } from "@/lib/events/templates";
import { loadPrefs } from "@/lib/live/hub-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Primeiro evento" };

export default async function FirstEventPage() {
  const { userId } = await auth();
  const prefs = await loadPrefs(userId!);
  const ready = await loadReadyTemplates(await getDb(), prefs);
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/hub" className="mb-5 inline-flex items-center gap-1 text-xs text-base-content/65 hover:text-base-content">
        <ArrowLeft size={13} /> Meus eventos
      </Link>
      <FirstEvent templates={ready.map(summarizeTemplate)} defaultLocation={prefs.defaultLocation} />
    </main>
  );
}
