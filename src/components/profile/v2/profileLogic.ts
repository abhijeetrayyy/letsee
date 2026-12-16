/**
 * The profile's words and small decisions, as plain functions so they can be
 * tested without a browser (board Profile, BUILD_PLAN.md phase 7).
 */
import { readyYear } from "@/lib/profile/yearWindow";

/** "priya follows you", "priya and sam follow you", "priya, sam, aman and others follow you". Never a number. */
export function followersLine(names: string[], total: number): string | null {
  const shown = names.filter(Boolean);
  if (!shown.length) return null;
  const more = total > shown.length;
  if (shown.length === 1 && !more) return `${shown[0]} follows you`;
  if (more) {
    const head = shown.slice(0, 3);
    return `${head.join(", ")} and others follow you`;
  }
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]} follow you`;
}

/** "a", "a and b", "a, b and c". */
export function andList(words: string[]): string {
  const w = words.filter(Boolean);
  if (w.length <= 1) return w[0] ?? "";
  return `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
}

export type Audience = {
  /** Who besides you can open the profile at all. */
  who: "everyone" | "followers" | "nobody";
  /** Whether the diary strip shows to them. */
  diary: boolean;
  /** Whether public takes show to them. */
  takes: boolean;
};

/**
 * What someone else sees of your profile, from the settings the rest of the
 * app already honours: `users.visibility` (and RLS behind it),
 * `profile_show_diary` and `profile_show_public_reviews`.
 */
export function audienceOf(p: { visibility: string | null | undefined; showDiary?: boolean | null; showReviews?: boolean | null }): Audience {
  const v = String(p.visibility ?? "public").toLowerCase().trim();
  const who: Audience["who"] = v === "private" ? "nobody" : v === "followers" ? "followers" : "everyone";
  const open = who !== "nobody";
  return { who, diary: open && p.showDiary !== false, takes: open && p.showReviews !== false };
}

/** The line across the top of "View as others". */
export function previewLine(a: Audience, yearPublic: boolean): string {
  if (a.who === "nobody") return "Your profile is private. Everyone else sees your name and nothing more.";
  const hidden = [a.diary ? null : "your diary", "Later", yearPublic ? null : "your year", a.takes ? "private takes" : "your takes"].filter((x): x is string => !!x);
  const who = a.who === "followers" ? "This is how the people you accept see you; everyone else sees only your name." : "This is how everyone sees you.";
  const list = andList(hidden);
  return `${who} ${list.charAt(0).toUpperCase()}${list.slice(1)} stay hidden.`;
}

export type EpisodeRow = { season: number; episode: number; watchedAt: string | null };

/**
 * Where someone is in a series, from the episodes they ticked: the furthest
 * episode, how many of that season they've seen, the one after it, and the
 * last day they watched any. No episode counts from TMDB — this reads only
 * what the person did.
 */
export function seriesPlace(rows: EpisodeRow[]): { season: number; seen: number; next: { s: number; e: number }; last: string | null } | null {
  const real = rows.filter((r) => r.season > 0 && r.episode > 0);
  if (!real.length) return null;
  let top = real[0];
  for (const r of real) if (r.season > top.season || (r.season === top.season && r.episode > top.episode)) top = r;
  const seen = real.filter((r) => r.season === top.season).length;
  const last = real.reduce<string | null>((m, r) => (r.watchedAt && (!m || r.watchedAt > m) ? r.watchedAt : m), null);
  return { season: top.season, seen, next: { s: top.season, e: top.episode + 1 }, last };
}

export type LaterKey = "all" | "movie" | "tv" | "passed";
export type LaterItem = { itemType: "movie" | "tv"; from: string | null };

export function laterFilters(items: LaterItem[]): { key: LaterKey; label: string; count: number }[] {
  const films = items.filter((i) => i.itemType === "movie").length;
  const passed = items.filter((i) => i.from).length;
  return [
    { key: "all" as const, label: "All", count: items.length },
    { key: "movie" as const, label: "Films", count: films },
    { key: "tv" as const, label: "Series", count: items.length - films },
    { key: "passed" as const, label: "Passed to you", count: passed },
  ].filter((f) => f.key === "all" || (f.count > 0 && f.count < items.length) || (f.key === "passed" && f.count > 0));
}

export function keepLater(item: LaterItem, key: LaterKey): boolean {
  if (key === "all") return true;
  if (key === "passed") return !!item.from;
  return item.itemType === key;
}

/** "92 waiting. Nothing here expires." */
export function laterLine(n: number): string {
  if (!n) return "Nothing saved yet. Tap Watch later on anything and it waits here.";
  return `${n.toLocaleString("en-GB")} waiting. Nothing here expires.`;
}

/**
 * The year entry on your own profile. From 15 December to 15 January the
 * story is "ready" (the same window Home uses, lib/profile/yearWindow.ts);
 * the rest of the year it is your year so far.
 */
export function yearEntry(now: Date): { year: number; ready: boolean; eyebrow: string; lead: string; play: string; cardLead: string } {
  const ready = readyYear(now);
  const year = ready ?? now.getFullYear();
  const ended = year < now.getFullYear();
  return {
    year,
    ready: ready !== null,
    eyebrow: ready !== null ? `Your ${year} · ready` : `Your ${year} so far`,
    lead:
      ready !== null
        ? "A few short screens: the honest numbers, the people you watched with, and the one film you would keep. It stays yours unless you share it."
        : "It fills in as you log: the honest numbers, the people you watched with, and the one film you would keep. It stays yours unless you share it.",
    play: ready !== null ? `Play your ${year}` : `Open your ${year}`,
    cardLead: ended
      ? "The card your diary filled in. See what made it, and what stayed empty."
      : "A card that fills itself from your diary. See what is still empty before the year is out.",
  };
}

/** The quiet line at the very end: "530 films and 115 series watched · 92 on Watch later". */
export function totalsLine(s: { movieCount: number; tvCount: number; episodesCount: number; watchlistCount: number }, mine: boolean): string | null {
  const n = (v: number) => v.toLocaleString("en-GB");
  const watched = [s.movieCount ? `${n(s.movieCount)} ${s.movieCount === 1 ? "film" : "films"}` : null, s.tvCount ? `${n(s.tvCount)} series` : null].filter(Boolean).join(" and ");
  const parts = [
    watched ? `${watched} watched` : null,
    s.episodesCount ? `${n(s.episodesCount)} ${s.episodesCount === 1 ? "episode" : "episodes"}` : null,
    mine && s.watchlistCount ? `${n(s.watchlistCount)} on Watch later` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** "01" … "04". */
export const slotNumber = (i: number) => String(i + 1).padStart(2, "0");
