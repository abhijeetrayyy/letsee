import { describe, expect, it } from "vitest";
import {
  decideNudgeRow,
  doneLabel,
  eventName,
  gameResultRow,
  isTonight,
  quoteFromParams,
  quoteOf,
  roomEventOf,
  runtimeLabel,
  tonightLockedRow,
  type DeckCard,
} from "@/lib/rooms/events";

const dune = { id: "693134", type: "movie" as const, name: "Dune: Part Two", poster: "/dune.jpg" };
const card: DeckCard = { ...dune, year: "2024", runtime: 167, service: "Netflix", savedBy: ["sam"], pass: null };

describe("room events", () => {
  it("reads an ordinary message as no event", () => {
    expect(roomEventOf({ message_type: "text", metadata: null, content: "hi" })).toBeNull();
    expect(roomEventOf({ message_type: "cardmix", metadata: { media_id: "1" }, content: "" })).toBeNull();
    expect(roomEventOf({ message_type: "text", metadata: { episode: { show_id: "1" }, text: "x" }, content: "About S01 · E02" })).toBeNull();
  });

  it("round-trips tonight's lock through the row it writes", () => {
    const row = tonightLockedRow({ session: 9, title: dune, start: "2026-12-16T15:30:00.000Z", runtime: 167, service: "Netflix" });
    expect(row.message_type).toBe("text");
    expect(row.content).toMatch(/^Tonight: Dune: Part Two, /);
    const ev = roomEventOf({ ...row });
    expect(ev).toMatchObject({ kind: "tonight_locked", session: 9, title: dune, runtime: 167, service: "Netflix" });
  });

  it("reads the same event from a typed row, should the enum ever hold it", () => {
    const ev = roomEventOf({ message_type: "tonight_locked", metadata: { title: dune, start: null }, content: "Tonight: Dune" });
    expect(ev?.kind).toBe("tonight_locked");
    expect(eventName({ message_type: "nudge", metadata: null })).toBe("nudge");
  });

  it("carries the deck in a decide nudge, and drops cards it can't read", () => {
    const row = decideNudgeRow({ session: 12, deck: [card], start: null });
    const meta = { ...row.metadata, deck: [...row.metadata.deck, { id: "", name: "" }, "junk"] };
    const ev = roomEventOf({ message_type: "text", metadata: meta, content: row.content });
    expect(ev?.kind).toBe("decide");
    if (ev?.kind !== "decide") return;
    expect(ev.session).toBe(12);
    expect(ev.deck).toEqual([card]);
  });

  it("reads a game result and keeps its link inside Play", () => {
    const row = gameResultRow({ game: "frame", day: "2026-12-16", score: 1, text: "Frame of the day: got it on clue 1" });
    expect(roomEventOf(row)).toMatchObject({ kind: "game_result", game: "frame", score: 1, href: "/app/play/frame" });
    const sneaky = roomEventOf({ message_type: "text", metadata: { event: "game_result", game: "chain", href: "https://evil.example" }, content: "x" });
    expect(sneaky).toMatchObject({ kind: "game_result", href: "/app/play/chain" });
  });

  it("draws anything it doesn't know as the plain line it came with", () => {
    expect(roomEventOf({ message_type: "text", metadata: { event: "confetti" }, content: "Something new" })).toEqual({ kind: "unknown", text: "Something new" });
    expect(roomEventOf({ message_type: "text", metadata: { event: "game_result", game: "darts" }, content: "?" })).toEqual({ kind: "unknown", text: "?" });
    expect(roomEventOf({ message_type: "text", metadata: { event: "tonight_locked" }, content: "Tonight" })).toEqual({ kind: "unknown", text: "Tonight" });
    // A nudge without a session is a plain nudge; an outside link is dropped.
    expect(roomEventOf({ message_type: "text", metadata: { event: "nudge", href: "https://x.y" }, content: "Your turn" })).toEqual({ kind: "nudge", text: "Your turn", href: null, label: null });
  });

  it("reads a quoted take, and builds one from Reply's link", () => {
    expect(quoteOf({ quote: { text: "Butler is terrifying.", author: "aman", title: "Dune: Part Two" } })).toEqual({
      text: "Butler is terrifying.",
      author: "aman",
      title: "Dune: Part Two",
      href: null,
    });
    expect(quoteOf({ quote: { text: "", author: "aman" } })).toBeNull();
    const q = quoteFromParams(new URLSearchParams("quote=Slower%20and%20better&take=42"), "aman");
    expect(q).toEqual({ text: "Slower and better", author: "aman", title: null, href: "/app/review/42" });
    expect(quoteFromParams(new URLSearchParams(""), "aman")).toBeNull();
  });

  it("says how long and until when", () => {
    expect(runtimeLabel(167)).toBe("2h 47m");
    expect(runtimeLabel(46)).toBe("46m");
    expect(runtimeLabel(120)).toBe("2h");
    expect(runtimeLabel(null)).toBeNull();
    expect(doneLabel("2026-12-16T15:30:00.000Z", null)).toBeNull();
  });

  it("keeps tonight's lock as tonight's until a while after the film ends", () => {
    const locked = "2026-12-16T15:00:00.000Z";
    const start = "2026-12-16T15:30:00.000Z";
    const t = (iso: string) => new Date(iso).getTime();
    expect(isTonight({ start, runtime: 120 }, locked, t("2026-12-16T16:00:00.000Z"))).toBe(true);
    expect(isTonight({ start, runtime: 120 }, locked, t("2026-12-16T19:00:00.000Z"))).toBe(true);
    expect(isTonight({ start, runtime: 120 }, locked, t("2026-12-17T09:00:00.000Z"))).toBe(false);
  });
});
