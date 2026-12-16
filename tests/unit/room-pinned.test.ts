import { describe, expect, it } from "vitest";
import { pickPinned, replyChips } from "@/lib/rooms/pinned";
import { decideNudgeRow, roomEventOf, tonightLockedRow } from "@/lib/rooms/events";

const ME = "me";
const SAM = "sam";
const NOW = new Date("2026-12-16T15:00:00.000Z").getTime();
const ago = (mins: number) => new Date(NOW - mins * 60_000).toISOString();

const dune = { id: "693134", type: "movie" as const, name: "Dune: Part Two", poster: null };
const msg = (id: string, from: string, at: string, row: { content: string; message_type: string; metadata: unknown }) => ({ id, sender_id: from, created_at: at, ...row });
/** A lock for a film starting half an hour after it was locked — all times from the injected NOW, never the real clock. */
const lock = (id: string, at: string, session = 7) =>
  msg(id, SAM, at, tonightLockedRow({ session, title: dune, start: new Date(new Date(at).getTime() + 30 * 60_000).toISOString(), runtime: 167, service: "Netflix" }));
const decide = (id: string, at: string, session = 7, from = SAM) => msg(id, from, at, decideNudgeRow({ session, deck: [], start: null }));
const pass = (over: Partial<{ id: number; fromMe: boolean; at: string; watchedAt: string | null; dismissedAt: string | null }> = {}) => ({
  id: 1,
  fromMe: false,
  itemId: "1",
  itemType: "movie" as const,
  itemName: "Past Lives",
  imageUrl: null,
  note: null,
  at: ago(60),
  watchedAt: null,
  dismissedAt: null,
  ...over,
});
const request = { kind: "was-there" as const, at: ago(600) };

describe("the pinned card", () => {
  it("is nothing when nothing is waiting", () => {
    expect(pickPinned({ me: ME, messages: [], passes: [], requests: [], now: NOW })).toBeNull();
  });

  it("puts tonight's lock above everything else", () => {
    const pinned = pickPinned({ me: ME, messages: [decide("d", ago(20), 8), lock("l", ago(10))], passes: [pass()], requests: [request], now: NOW });
    expect(pinned?.kind).toBe("tonight");
  });

  it("pins an invitation to decide for the evening, and not once that night is locked", () => {
    expect(pickPinned({ me: ME, messages: [decide("d", ago(30))], passes: [], requests: [], now: NOW })?.kind).toBe("decide");
    expect(pickPinned({ me: ME, messages: [decide("d", ago(9 * 60))], passes: [], requests: [], now: NOW })).toBeNull();
    // Locked yesterday for the same session: not tonight any more, but the invitation is still settled.
    const oldLock = lock("l", ago(20 * 60));
    expect(pickPinned({ me: ME, messages: [decide("d", ago(30)), oldLock], passes: [], requests: [], now: NOW })).toBeNull();
  });

  it("knows whose invitation it is", () => {
    const pinned = pickPinned({ me: ME, messages: [decide("d", ago(5), 3, ME)], passes: [], requests: [], now: NOW });
    expect(pinned).toMatchObject({ kind: "decide", fromMe: true });
  });

  it("puts a request above a waiting pass", () => {
    expect(pickPinned({ me: ME, messages: [], passes: [pass()], requests: [request], now: NOW })?.kind).toBe("request");
  });

  it("pins only their open passes, and not old ones", () => {
    expect(pickPinned({ me: ME, messages: [], passes: [pass({ fromMe: true })], requests: [], now: NOW })).toBeNull();
    expect(pickPinned({ me: ME, messages: [], passes: [pass({ watchedAt: ago(5) })], requests: [], now: NOW })).toBeNull();
    expect(pickPinned({ me: ME, messages: [], passes: [pass({ dismissedAt: ago(5) })], requests: [], now: NOW })).toBeNull();
    expect(pickPinned({ me: ME, messages: [], passes: [pass({ at: ago(30 * 24 * 60) })], requests: [], now: NOW })).toBeNull();
    const newest = pickPinned({ me: ME, messages: [], passes: [pass({ id: 1, at: ago(90) }), pass({ id: 2, at: ago(10) })], requests: [], now: NOW });
    expect(newest).toMatchObject({ kind: "pass", pass: { id: 2 } });
  });

  it("ignores a message still sending", () => {
    const pending = { ...lock("l", ago(1)), pending: true };
    expect(pickPinned({ me: ME, messages: [pending], passes: [], requests: [], now: NOW })).toBeNull();
  });
});

describe("reply chips", () => {
  it("answer what they did, not what you did", () => {
    expect(replyChips({ kind: "pass", fromMe: false })).toContain("Thank you for this one");
    expect(replyChips({ kind: "pass", fromMe: true })).toEqual([]);
    expect(replyChips({ kind: "message", fromMe: false })).toEqual([]);
    expect(replyChips(null)).toEqual([]);
  });

  it("offer a plan's replies to either of you once tonight is locked", () => {
    const ev = roomEventOf(lock("l", ago(1)));
    expect(replyChips({ kind: "event", fromMe: true, event: ev })).toContain("See you then");
  });

  it("never use an exclamation mark", () => {
    const all = [
      ...replyChips({ kind: "pass", fromMe: false }),
      ...replyChips({ kind: "together", fromMe: false }),
      ...replyChips({ kind: "event", fromMe: false, event: { kind: "game_result", game: "frame", day: null, score: 1, href: "/app/play/frame", text: "" } }),
    ];
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) expect(c).not.toMatch(/!/);
  });
});
