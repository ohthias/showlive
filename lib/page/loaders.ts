import "server-only";
import { podiumOf } from "@/lib/competition/podium";
import { buildSnapshot } from "@/lib/live/snapshot";
import { loadPublicPage } from "@/lib/schedule/data";
import type { PageLoaders } from "./store";

/** Resultado do snapshot PÚBLICO (nada pendente ou oculto) e o cronograma como o público o vê. */
export const pageLoaders: PageLoaders = {
  podium: async (event) => podiumOf(await buildSnapshot(event, "public")),
  schedule: async (slug) => (await loadPublicPage(slug))?.schedule ?? null,
};
