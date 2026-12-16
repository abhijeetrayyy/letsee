/**
 * Room events: things that happen in a room that aren't a line someone typed
 * (docs/design/BUILD_PLAN.md, phase 5) — tonight's film locked in, a nudge to
 * decide together, a finished game. Plain functions, tested
 * (tests/unit/room-events.test.ts).
 *
 * ── How an event is stored ─────────────────────────────────────────────────
 * A one-to-one room is `messages`. Its `message_type` is a Postgres enum that
 * holds only 'text' and 'cardmix', so an event is written as an ordinary
 * 'text' message whose `metadata.event` names it, with a readable sentence in
 * `content`. That needs no schema change, and anything that only reads
 * `content` — the room list's last line, an older client — still shows a
 * sensible line. If the enum ever grows the same names (`tonight_locked`,
 * `nudge`, `game_result`), a typed row reads the same way here.
 *
 * Anything this file doesn't recognise renders as a plain line of its
 * content, never as an error.
 */

export type EventTitle = { id: string; type: "movie" | "tv"; name: string; poster: string | null };

/** One title in a Decide deck, as it travels in the nudge. Who saved it is by id, so each reader's card says "you" for themselves. */
export type DeckCard = {
  id: string;
  type: "movie" | "tv";
  name: string;
  poster: string | null;
  year: string | null;
  runtime: number | null;
  /** The service it plays on for this room, when one is known. */
  service: string | null;
  /** Ids of the people in the room who have it on their Watch later. */
  savedBy: string[];
  /** A pass to someone in the room: from whom, to whom (ids). */
  pass: { from: string; to: string } | null;
};

export type RoomEvent =
  | { kind: "tonight_locked"; session: number | null; title: EventTitle; start: string | null; runtime: number | null; service: string | null }
  | { kind: "decide"; session: number; deck: DeckCard[]; start: string | null }
  | { kind: "nudge"; text: string; href: string | null; label: string | null }
  | { kind: "game_result"; game: "frame" | "chain" | "who"; day: string | null; score: number | null; href: string; text: string }
  | { kind: "unknown"; text: string };

/** A reply that answers someone's take: the words it answers, and whose they were. */
export type Quote = { text: string; author: string; title: string | null; href: string | null };

type Loose = Record<string, unknown>;

const KNOWN = new Set(["tonight_locked", "nudge", "game_result"]);
const GAMES = new Set(["frame", "chain", "who"]);

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

function titleOf(v: unknown): EventTitle | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Loose;
  const id = str(t.id) ?? (num(t.id) !== null ? String(t.id) : null);
  const name = str(t.name);
  if (!id || !name) return null;
  return { id, type: t.type === "tv" ? "tv" : "movie", name, poster: str(t.poster) };
}

function deckOf(v: unknown): DeckCard[] {
  if (!Array.isArray(v)) return [];
  const out: DeckCard[] = [];
  for (const raw of v.slice(0, 24)) {
    const t = titleOf(raw);
    if (!t) continue;
    const r = raw as Loose;
    const pass = r.pass && typeof r.pass === "object" ? (r.pass as Loose) : null;
    out.push({
      ...t,
      year: str(r.year),
      runtime: num(r.runtime),
      service: str(r.service),
      savedBy: Array.isArray(r.savedBy) ? r.savedBy.filter((x): x is string => typeof x === "string") : [],
      pass: pass && str(pass.from) && str(pass.to) ? { from: String(pass.from), to: String(pass.to) } : null,
    });
  }
  return out;
}

/** Which event a message is, if any: `metadata.event` on a text row, or the row's own type. */
export function eventName(message: { message_type?: string | null; metadata?: unknown }): string | null {
  const meta = message.metadata && typeof message.metadata === "object" ? (message.metadata as Loose) : null;
  const tagged = meta ? str(meta.event) : null;
  if (tagged) return tagged;
  const type = message.message_type ?? "text";
  return type === "text" || type === "cardmix" ? null : type;
}

/** The event a message carries, or null for an ordinary message. */
export function roomEventOf(message: { message_type?: string | null; metadata?: unknown; content?: string | null }): RoomEvent | null {
  const name = eventName(message);
  if (!name) return null;
  const meta = (message.metadata && typeof message.metadata === "object" ? message.metadata : {}) as Loose;
  const text = (message.content ?? "").trim();
  if (!KNOWN.has(name)) return { kind: "unknown", text };

  if (name === "tonight_locked") {
    const title = titleOf(meta.title);
    if (!title) return { kind: "unknown", text };
    return { kind: "tonight_locked", session: num(meta.session), title, start: str(meta.start), runtime: num(meta.runtime), service: str(meta.service) };
  }
  if (name === "nudge") {
    const session = num(meta.session);
    if (meta.nudge === "decide" && session !== null) return { kind: "decide", session, deck: deckOf(meta.deck), start: str(meta.start) };
    const href = str(meta.href);
    return { kind: "nudge", text, href: href && href.startsWith("/") ? href : null, label: str(meta.label) };
  }
  // game_result
  const game = str(meta.game);
  if (!game || !GAMES.has(game)) return { kind: "unknown", text };
  const href = str(meta.href);
  return {
    kind: "game_result",
    game: game as "frame" | "chain" | "who",
    day: str(meta.day),
    score: num(meta.score),
    href: href && href.startsWith("/app/play") ? href : `/app/play/${game}`,
    text,
  };
}

/** The quoted take a reply carries, if it carries one. */
export function quoteOf(metadata: unknown): Quote | null {
  if (!metadata || typeof metadata !== "object") return null;
  const q = (metadata as Loose).quote;
  if (!q || typeof q !== "object") return null;
  const r = q as Loose;
  const text = str(r.text);
  const author = str(r.author);
  if (!text || !author) return null;
  const href = str(r.href);
  return { text: text.slice(0, 280), author, title: str(r.title), href: href && href.startsWith("/") ? href : null };
}

/** A quote from a link (`?quote=…&author=…&title=…`), the way Reply on a take arrives. */
export function quoteFromParams(params: URLSearchParams, fallbackAuthor: string): Quote | null {
  const text = params.get("quote")?.replace(/\s+/g, " ").trim();
  if (!text) return null;
  const take = params.get("take");
  return {
    text: text.length > 280 ? `${text.slice(0, 277)}…` : text,
    author: params.get("author")?.trim() || fallbackAuthor,
    title: params.get("title")?.trim() || null,
    href: take && /^\d+$/.test(take) ? `/app/review/${take}` : null,
  };
}

/* ── Times ──────────────────────────────────────────────────────────────── */

/** "9:00 pm" in the reader's own clock. */
export function clockLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase();
}

/** When something that starts at `start` and runs `minutes` is done, as a clock label. */
export function doneLabel(start: string, minutes: number | null): string | null {
  if (!minutes) return null;
  return clockLabel(new Date(new Date(start).getTime() + minutes * 60_000).toISOString());
}

/** "2h 47m", "46m". */
export function runtimeLabel(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

/** Whether a locked night is still tonight's: from the lock until a couple of hours after it ends. */
export function isTonight(event: { start: string | null; runtime: number | null }, lockedAt: string, now = Date.now()): boolean {
  const start = new Date(event.start ?? lockedAt).getTime();
  const end = start + ((event.runtime ?? 150) + 120) * 60_000;
  return now >= new Date(lockedAt).getTime() - 60_000 && now <= end;
}

/* ── Writing ────────────────────────────────────────────────────────────── */

/** The row for "Lock it in": a sentence anyone can read, and the event for the room to draw. */
export function tonightLockedRow(input: { session: number | null; title: EventTitle; start: string; runtime: number | null; service: string | null }) {
  return {
    content: `Tonight: ${input.title.name}, ${clockLabel(input.start)}.`,
    message_type: "text" as const,
    metadata: { event: "tonight_locked", session: input.session, title: input.title, start: input.start, runtime: input.runtime, service: input.service },
  };
}

/** The row that asks someone to decide with you, carrying the twelve you'll both swipe. */
export function decideNudgeRow(input: { session: number; deck: DeckCard[]; start: string | null }) {
  return {
    content: "Deciding tonight. Swipe with me.",
    message_type: "text" as const,
    metadata: { event: "nudge", nudge: "decide", session: input.session, deck: input.deck, start: input.start },
  };
}

/**
 * The row for a finished game, for Play to send (phase 6): `content` is the
 * sentence Play already writes, `score` means what its game says
 * (lib/play/copy). Never a film's name — someone else may still be playing.
 */
export function gameResultRow(input: { game: "frame" | "chain" | "who"; day: string; score: number | null; text: string; href?: string }) {
  return {
    content: input.text,
    message_type: "text" as const,
    metadata: { event: "game_result", game: input.game, day: input.day, score: input.score, ...(input.href ? { href: input.href } : {}) },
  };
}
