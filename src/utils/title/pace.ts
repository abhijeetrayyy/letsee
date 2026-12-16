import type { MapSeason } from "@/utils/title/seasonMap";
import type { Ep } from "@/lib/logging/episodes";

/**
 * "Where you are" on a series page (Series board): how much is left, and when
 * you'd finish at a pace people actually keep. Computed in the browser from
 * the season map and your marks, against the device's clock. No server work.
 */
export type Pace = {
  /** Aired episodes you haven't marked. */
  left: number;
  /** Their runtime in minutes. */
  minutes: number;
  /** Finishing date at one a night, starting tonight. */
  oneANight: Date | null;
  /** Finishing date at a season a weekend. */
  seasonAWeekend: Date | null;
  /** What's left of the season you're in. */
  restOfSeason: { s: number; minutes: number; left: number } | null;
};

const after = (a: Ep, b: Ep) => a.s > b.s || (a.s === b.s && a.e > b.e);

export function paceOf(map: MapSeason[], watched: Set<string>, lastAired: Ep | null, next: Ep | null, now: Date): Pace {
  const last = lastAired && lastAired.s > 0 ? lastAired : null;
  const runtimes = map.flatMap((s) => s.eps.map((e) => e[2])).filter((m): m is number => m !== null);
  const typical = runtimes.length ? Math.round(runtimes.reduce((a, b) => a + b, 0) / runtimes.length) : 0;

  let left = 0;
  let minutes = 0;
  const seasonsWithLeft = new Set<number>();
  let rest: Pace["restOfSeason"] = null;
  for (const season of map) {
    for (const [e, , runtime] of season.eps) {
      if (last && after({ s: season.s, e }, last)) continue;
      if (watched.has(`${season.s}:${e}`)) continue;
      const m = runtime ?? typical;
      left += 1;
      minutes += m;
      seasonsWithLeft.add(season.s);
      if (next && season.s === next.s) {
        rest = rest ?? { s: season.s, minutes: 0, left: 0 };
        rest.minutes += m;
        rest.left += 1;
      }
    }
  }

  const day = (n: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + n);
    return d;
  };
  const oneANight = left > 0 ? day(left - 1) : null;

  // A season a weekend: this weekend counts if it's Saturday or Sunday now,
  // and each season takes one; you finish on that weekend's Sunday.
  let seasonAWeekend: Date | null = null;
  const k = seasonsWithLeft.size;
  if (k > 0) {
    const dow = now.getDay(); // 0 Sunday … 6 Saturday
    const toSunday = dow === 0 ? 0 : 7 - dow;
    seasonAWeekend = day(toSunday + (k - 1) * 7);
  }

  // A single season isn't worth a separate line when it's all there is.
  const restOfSeason = rest && rest.left < left ? rest : null;
  return { left, minutes, oneANight, seasonAWeekend, restOfSeason };
}

/** "one evening", "two evenings": at about two and a half hours a night. */
export function evenings(minutes: number): string {
  const n = Math.max(1, Math.ceil(minutes / 150));
  const words = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return `${n <= 10 ? words[n - 1] : n} evening${n === 1 ? "" : "s"}`;
}

/** "It's been five weeks", from the last time you marked an episode. Null inside a week. */
export function sinceLine(lastWatched: Date | null, now: Date): string | null {
  if (!lastWatched) return null;
  const days = Math.floor((now.getTime() - lastWatched.getTime()) / 86400000);
  if (days < 7) return null;
  if (days < 14) return "It's been a week";
  const words = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  const weeks = Math.floor(days / 7);
  if (weeks <= 12) return `It's been ${words[weeks]} weeks`;
  const months = Math.floor(days / 30);
  if (months < 12) return `It's been ${months} months`;
  const years = Math.floor(days / 365);
  return years === 1 ? "It's been a year" : `It's been ${years} years`;
}
