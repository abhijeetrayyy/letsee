/**
 * The one thing pinned at the top of a room: what matters between you right
 * now (boards RoomSam, RoomAman, RoomNeha). Chosen from what the room already
 * read — never its own fetch — and tested (tests/unit/room-pinned.test.ts).
 *
 * In order: tonight's film once it's locked in, an open invitation to decide
 * tonight, something they're asking of you, then a film they passed you
 * that's still waiting. One at a time; the rest stay in the timeline.
 */
import { isTonight, roomEventOf, type RoomEvent } from "@/lib/rooms/events";

type Msg = { id: string; sender_id: string; content: string | null; message_type?: string | null; metadata?: unknown; created_at: string; pending?: boolean; failed?: boolean };
type PassLike = { id: number; fromMe: boolean; itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; note: string | null; at: string; watchedAt: string | null; dismissedAt: string | null };
type RequestLike = { kind: "follow" | "was-there"; at: string };

export type Pinned<P extends PassLike = PassLike, R extends RequestLike = RequestLike> =
  | { kind: "tonight"; messageId: string; fromMe: boolean; at: string; event: Extract<RoomEvent, { kind: "tonight_locked" }> }
  | { kind: "decide"; messageId: string; fromMe: boolean; at: string; event: Extract<RoomEvent, { kind: "decide" }> }
  | { kind: "request"; request: R }
  | { kind: "pass"; pass: P };

/** An invitation to decide is live for the evening it was sent. */
const DECIDE_HOURS = 8;
/** A pass waits at the top for three weeks; after that it lives in Between you. */
const PASS_DAYS = 21;

export function pickPinned<P extends PassLike, R extends RequestLike>(input: { me: string; messages: Msg[]; passes: P[]; requests: R[]; now?: number }): Pinned<P, R> | null {
  const now = input.now ?? Date.now();
  const settled = input.messages.filter((m) => !m.pending && !m.failed);
  const newestFirst = [...settled].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const lockedSessions = new Set<number>();
  for (const m of newestFirst) {
    const ev = roomEventOf(m);
    if (ev?.kind === "tonight_locked" && ev.session !== null) lockedSessions.add(ev.session);
  }

  for (const m of newestFirst) {
    const ev = roomEventOf(m);
    if (ev?.kind === "tonight_locked" && isTonight(ev, m.created_at, now)) {
      return { kind: "tonight", messageId: m.id, fromMe: m.sender_id === input.me, at: m.created_at, event: ev };
    }
  }
  for (const m of newestFirst) {
    const ev = roomEventOf(m);
    if (ev?.kind !== "decide") continue;
    if (now - new Date(m.created_at).getTime() > DECIDE_HOURS * 3600_000) break;
    if (lockedSessions.has(ev.session)) continue;
    return { kind: "decide", messageId: m.id, fromMe: m.sender_id === input.me, at: m.created_at, event: ev };
  }
  const request = [...input.requests].sort((a, b) => b.at.localeCompare(a.at))[0];
  if (request) return { kind: "request", request };
  const pass = input.passes
    .filter((p) => !p.fromMe && !p.watchedAt && !p.dismissedAt && now - new Date(p.at).getTime() <= PASS_DAYS * 864e5)
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  if (pass) return { kind: "pass", pass };
  return null;
}

/* ── Reply chips ────────────────────────────────────────────────────────── */

/**
 * A few things to say back to the last thing they did, when it wasn't a
 * message (board RoomPhone's "Reply to priya"). Each sends as an ordinary
 * message, with Undo.
 */
export function replyChips(last: { kind: "pass" | "together" | "event" | "message"; fromMe: boolean; event?: RoomEvent | null } | null): string[] {
  if (!last) return [];
  if (last.kind === "event" && last.event?.kind === "tonight_locked") return ["See you then", "I'll bring snacks", "Phones in the other room"];
  if (last.fromMe) return [];
  if (last.kind === "pass") return ["Thank you for this one", "This weekend, promise", "Calling you after"];
  if (last.kind === "together") return ["That ending", "Again soon", "Your pick next time"];
  if (last.kind === "event" && last.event?.kind === "game_result") return ["Don't tell me anything", "Playing it now", "Tomorrow's mine"];
  return [];
}
