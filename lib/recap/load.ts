import "server-only";
import { getDb } from "@/db/client";
import type { EventRow } from "@/db/schema";
import { scoringOf } from "../competition/event-format";
import { podiumOf } from "../competition/podium";
import { buildSnapshot } from "../live/snapshot";
import { buildRecap } from "./recap";
import { collect, loadNotes } from "./store";

export async function loadRecap(event: EventRow) {
  const db = await getDb();
  const [snap, data, notes] = await Promise.all([buildSnapshot(event, "staff"), collect(db, event), loadNotes(db, event.id)]);
  const rounds = snap.rounds.filter((r) => r.kind !== "extra").map((r) => ({ id: r.id, name: r.name, qualifying: r.kind === "qualifying" }));
  const recap = buildRecap({ ...data, format: scoringOf(event), teams: snap.teams.map((t) => ({ id: t.id, name: t.name })), rounds });
  return { recap, notes, podium: podiumOf(snap), teams: snap.teams.length };
}
