/**
 * The decisions at the top of Home, as plain functions (tests/unit/home-picks.test.ts).
 *
 * The evening's Tonight card shows only when two people really both want
 * the same thing; the morning-after card only when last night had a real
 * plan that hasn't been logged. Everything here runs on data Home already has
 * plus, at most, one small read each (./reads.ts).
 */
import { laneOf, type Save } from "@/lib/people/lanes";
import type { RoomPerson } from "@/lib/db/rooms";
import { positionOf, upTo, type Ep, type SeasonInfo } from "@/lib/logging/episodes";

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function yesterdayOf(now: Date): string {
  return isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
}

/** Last night, for a decision: from three in the afternoon yesterday to five this morning. */
export function lastNightWindow(now: Date): { start: Date; end: Date } {
  return {
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 15),
    end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 5),
  };
}

/* ── Tonight ─────────────────────────────────────────────────────────────── */

/** Someone else's save of a title that's on your Watch later too (./reads.ts, one read). */
export type OverlapRow = { user_id: string; item_id: string; item_type: string; save_with_user_id: string | null };

export type TonightPick = {
  save: Save;
  person: RoomPerson;
  /**
   * both: it's on both your Watch laters. withYou: and they saved it to watch
   * with you. linedUp: you lined it up for tonight, with them.
   */
  why: "both" | "withYou" | "linedUp";
};

/**
 * The evening's one suggestion, or nothing. Real means two people: a title on
 * your Watch later and on theirs (best when one of you saved it to watch with
 * the other), or one you lined up for tonight with them. Closer people and
 * plans for tonight win ties; nothing is invented when nothing is shared.
 */
export function pickTonight({
  me,
  saves,
  overlap,
  people,
  today,
}: {
  me: string;
  saves: Save[];
  overlap: OverlapRow[];
  /** Your people, closest first (fetchRoomList). */
  people: RoomPerson[];
  today: string;
}): TonightPick | null {
  const rank = new Map(people.map((p, i) => [p.id, i]));
  const byId = new Map(people.map((p) => [p.id, p]));
  const closeness = (id: string) => (rank.has(id) ? (people.length - rank.get(id)!) / Math.max(people.length, 1) : 0) * 0.5;
  const saveOf = new Map(saves.map((s) => [`${s.itemType}:${s.itemId}`, s]));

  const offers: { pick: TonightPick; score: number }[] = [];

  for (const row of overlap) {
    if (row.user_id === me) continue;
    const save = saveOf.get(`${row.item_type === "tv" ? "tv" : "movie"}:${row.item_id}`);
    const person = byId.get(row.user_id) ?? (save?.withPerson?.id === row.user_id ? save.withPerson : null);
    if (!save || !person) continue;
    const withYou = row.save_with_user_id === me;
    let score = 2 + closeness(person.id);
    if (withYou) score += 3;
    if (save.withPerson?.id === person.id) score += 2;
    if (laneOf(save, today) === "tonight") score += 2;
    offers.push({ pick: { save, person, why: withYou ? "withYou" : "both" }, score });
  }

  for (const save of saves) {
    if (!save.withPerson || laneOf(save, today) !== "tonight") continue;
    offers.push({ pick: { save, person: save.withPerson, why: "linedUp" }, score: 2 + closeness(save.withPerson.id) });
  }

  // The first of equals stays: saves arrive newest first.
  return offers.reduce<{ pick: TonightPick; score: number } | null>((a, b) => (!a || b.score > a.score ? b : a), null)?.pick ?? null;
}

/** Who to ask about, for the one read: your closest people and anyone a save names. */
export function tonightCandidates(people: RoomPerson[], saves: Save[], max = 40): string[] {
  const ids = new Set<string>();
  for (const s of saves) if (s.withPerson) ids.add(s.withPerson.id);
  for (const p of people) {
    if (ids.size >= max) break;
    ids.add(p.id);
  }
  return [...ids].slice(0, max);
}

/* ── The morning after ───────────────────────────────────────────────────── */

export type MorningPick = {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl: string | null;
  /** Who it was planned with: the others in the session, or the person on the save. */
  people: RoomPerson[];
  /** decided: a Tonight session picked it. linedUp: you lined it up for last night. opened: you opened it last evening. */
  source: "decided" | "linedUp" | "opened";
};

/** A Tonight session decided last night (./reads.ts, one read). */
export type DecidedSession = { itemId: string; itemType: "movie" | "tv"; people: RoomPerson[] };

export const morningKey = (p: { itemType: string; itemId: string }, yesterday: string) => `${p.itemType}:${p.itemId}:${yesterday}`;

/**
 * Last night's plan, if it hasn't been logged: a Tonight session's decision
 * first, then a save lined up for last night's date, then — a weaker sign,
 * asked as a plain question — a title opened last evening on this device.
 * A title already watched, or already answered this morning, is not asked.
 */
export function pickMorning({
  session,
  saves,
  opened,
  titles,
  yesterday,
  statusOf,
  answered,
}: {
  session: DecidedSession | null;
  saves: Save[];
  opened: { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null } | null;
  /** Names and posters Home already has (what you're watching, your saves), for a session's pick. */
  titles: Map<string, { name: string; image: string | null }>;
  yesterday: string;
  statusOf: (itemId: string, itemType: "movie" | "tv") => string | null;
  answered: Set<string>;
}): MorningPick | null {
  const open = (p: { itemId: string; itemType: "movie" | "tv" }) => statusOf(p.itemId, p.itemType) !== "watched" && !answered.has(morningKey(p, yesterday));

  if (session && open(session)) {
    const t = titles.get(`${session.itemType}:${session.itemId}`);
    if (t) return { itemId: session.itemId, itemType: session.itemType, itemName: t.name, imageUrl: t.image, people: session.people, source: "decided" };
  }
  const lined = saves.find((s) => s.saveFor === "date" && s.saveForDate === yesterday && open(s));
  if (lined) return { itemId: lined.itemId, itemType: lined.itemType, itemName: lined.itemName, imageUrl: lined.imageUrl, people: lined.withPerson ? [lined.withPerson] : [], source: "linedUp" };
  if (opened && open(opened)) return { ...opened, people: [], source: "opened" };
  return null;
}

/* ── Where you are in a show ─────────────────────────────────────────────── */

const LAST: Ep = { s: Number.MAX_SAFE_INTEGER, e: Number.MAX_SAFE_INTEGER };

/**
 * The aired episode after the furthest one you've marked — the same "next"
 * Home's queue has always named (lib/logging/episodes `whereLabel`), so
 * ticking it moves you on by one. Nothing marked yet: nothing, because the
 * honest question then is which episode you're on.
 */
export function nextAfterPosition(seasons: SeasonInfo[], watched: Set<string>, lastAired: Ep | null): Ep | null {
  const at = positionOf(seasons, watched, lastAired);
  if (!at) return null;
  return upTo(seasons, LAST, lastAired).find((ep) => ep.s > at.s || (ep.s === at.s && ep.e > at.e)) ?? null;
}
