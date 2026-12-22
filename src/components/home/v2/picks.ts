/**
 * The decisions at the top of Home, as plain functions (tests/unit/home-picks.test.ts).
 *
 * The evening's Tonight card shows only when two people really both want
 * the same thing; the morning-after card only when last night had a real
 * plan that hasn't been logged. Everything here runs on data Home already has
 * plus, at most, one small read each (./reads.ts).
 */
import { laneOf, pickOne, pickReason, type Save } from "@/lib/people/lanes";
import type { WatchingItem } from "@/lib/db/home";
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

export type TonightInput = {
  me: string;
  saves: Save[];
  overlap: OverlapRow[];
  /** Your people, closest first (fetchRoomList). */
  people: RoomPerson[];
  today: string;
};

/**
 * Everything the evening could suggest with someone, best first. Real means
 * two people: a title on your Watch later and on theirs (best when one of you
 * saved it to watch with the other), or one you lined up for tonight with
 * them. Closer people and plans for tonight win ties; nothing is invented
 * when nothing is shared.
 */
export function tonightOffers({ me, saves, overlap, people, today }: TonightInput): TonightPick[] {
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

  // The first of equals stays: the sort is stable.
  return offers.sort((a, b) => b.score - a.score).map((o) => o.pick);
}

/** The evening's one suggestion, or nothing. */
export function pickTonight(input: TonightInput): TonightPick | null {
  return tonightOffers(input)[0] ?? null;
}

/* ── Tonight, on your own ────────────────────────────────────────────────── */

export type HeroTitle = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };

/** What Home opens on: a title, who it's with if it's with someone, and why it's this one. */
export type HeroPick = {
  title: HeroTitle;
  person: RoomPerson | null;
  /** The first three name a person. The rest are yours alone, and say so. */
  why: TonightPick["why"] | "linedUpAlone" | "finish" | "saved" | "carryOn" | "cinema";
  /** One true line about why, under the buttons: "Leaves Netflix 30 Dec", "Part-way through since 7 Dec". */
  reason: string | null;
};

export const heroKey = (t: { itemType: string; itemId: string }) => `${t.itemType}:${t.itemId}`;

const titleOf = (s: Save): HeroTitle => ({ itemId: s.itemId, itemType: s.itemType, itemName: s.itemName, imageUrl: s.imageUrl });

export function heroFrom(pick: TonightPick): HeroPick {
  return { title: titleOf(pick.save), person: pick.person, why: pick.why, reason: pick.save.note ? `Your note: “${pick.save.note}”` : null };
}

/** The same number all day, a new one tomorrow: a suggestion that doesn't reshuffle on every visit. */
function dayRandom(day: string): number {
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

/**
 * What Home opens on when nobody shares a save: something you lined up for
 * tonight; a film you're part-way through; one of your saves, chosen for the
 * day (lib/people/lanes `pickOne`: leaving soon and told-you-to come up more
 * often); or a series you're on. A film that is already the large card just
 * below ("What you're watching") gives way to a save, so the page doesn't
 * show it twice.
 */
export function pickAlone({ saves, watching, today, now = new Date() }: { saves: Save[]; watching: WatchingItem[]; today: string; now?: Date }): HeroPick | null {
  const lined = saves.find((s) => laneOf(s, today) === "tonight");
  if (lined) {
    return { title: titleOf(lined), person: lined.withPerson, why: lined.withPerson ? "linedUp" : "linedUpAlone", reason: lined.note ? `Your note: “${lined.note}”` : null };
  }
  const onTheGo = (w: WatchingItem, why: "finish" | "carryOn"): HeroPick => ({
    title: { itemId: String(w.item_id), itemType: w.item_type === "tv" ? "tv" : "movie", itemName: w.item_name, imageUrl: w.image_url },
    person: null,
    why,
    reason: `Part-way through since ${new Date(w.started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.`,
  });
  const film = watching.findIndex((w) => w.item_type !== "tv");
  if (film > 0) return onTheGo(watching[film], "finish");
  const save = pickOne(saves, new Set(), () => dayRandom(today));
  if (save) {
    const reason = pickReason(save, now);
    return { title: titleOf(save), person: null, why: "saved", reason: reason && !/[.”]$/.test(reason) ? `${reason}.` : reason };
  }
  if (film === 0) return onTheGo(watching[0], "finish");
  return watching[0] ? onTheGo(watching[0], "carryOn") : null;
}

/**
 * "Something shorter?": the next film on your Watch later that runs shorter
 * than this one — one you share with the same person first, then with anyone
 * close, then your own. Longest of the shorter ones first, so asking again
 * keeps going down. Only films whose length is known are offered.
 */
export function pickShorter({ current, minutes, saves, offers, minutesOf }: { current: HeroPick; minutes: number | null; saves: Save[]; offers: TonightPick[]; minutesOf: (key: string) => number | null }): HeroPick | null {
  if (!minutes) return null;
  const shorter = saves
    .map((save) => ({ save, m: save.itemType === "movie" ? minutesOf(heroKey(save)) : null }))
    .filter((x): x is { save: Save; m: number } => !!x.m && x.m < minutes && heroKey(x.save) !== heroKey(current.title))
    .sort((a, b) => b.m - a.m);
  if (!shorter.length) return null;
  const offerFor = (save: Save, same: boolean) => offers.find((o) => heroKey(o.save) === heroKey(save) && (!same || o.person.id === current.person?.id));
  if (current.person) {
    for (const same of [true, false]) {
      for (const { save } of shorter) {
        const offer = offerFor(save, same);
        if (offer) return heroFrom(offer);
      }
    }
  }
  const { save } = shorter[0];
  return { title: titleOf(save), person: null, why: "saved", reason: "It's on your Watch later." };
}

/* ── The evening as a line ───────────────────────────────────────────────── */

/** "9:00", "11:47": the clock as people say it in the evening. */
export function clock(d: Date): string {
  return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`;
}

/**
 * Where a film falls in what's left of the evening: it starts at the next
 * half hour that leaves you ten minutes, and the line runs from now to
 * midnight, or to the end of the film when that's later. Percentages of the line.
 */
export function eveningPlan(now: Date, minutes: number): { start: Date; done: Date; from: number; to: number; midnight: number } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), Math.ceil((now.getMinutes() + 10) / 30) * 30);
  const done = new Date(start.getTime() + minutes * 60_000);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const end = Math.max(midnight.getTime(), done.getTime());
  const at = (d: Date) => Math.round(((d.getTime() - now.getTime()) / (end - now.getTime())) * 1000) / 10;
  return { start, done, from: at(start), to: at(done), midnight: at(midnight) };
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
