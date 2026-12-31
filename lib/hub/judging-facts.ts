import type { JudgingFacts } from "./facts-types";

export interface SessionLike {
  id: string;
  teamName: string;
  roomId: string | null;
  startsAt: string | null;
  durationMin: number;
  status: "scheduled" | "in_progress" | "done" | "absent";
  sheets: { status: "draft" | "submitted" }[];
}

export function judgingFacts(rubrics: number, rooms: { id: string; name: string }[], sessions: SessionLike[], now: number): JudgingFacts {
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const open = sessions
    .filter((s) => s.startsAt && (s.status === "scheduled" || s.status === "in_progress"))
    .sort((a, b) => a.startsAt!.localeCompare(b.startsAt!));
  const item = (s: SessionLike) => ({ id: s.id, team: s.teamName, room: s.roomId ? (roomName.get(s.roomId) ?? null) : null, startsAt: s.startsAt! });
  const isLate = (s: SessionLike) => Date.parse(s.startsAt!) + s.durationMin * 60_000 < now;
  const seen = new Set<string | null>();
  return {
    rubrics,
    rooms: rooms.length,
    sessions: sessions.length,
    done: sessions.filter((s) => s.status === "done" || s.status === "absent").length,
    drafts: sessions.reduce((n, s) => n + s.sheets.filter((x) => x.status === "draft").length, 0),
    late: open.filter(isLate).map(item),
    next: open.filter((s) => !isLate(s) && !seen.has(s.roomId) && !!seen.add(s.roomId)).map(item),
  };
}
