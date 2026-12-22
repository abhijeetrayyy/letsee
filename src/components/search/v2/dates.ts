/**
 * When things open and air, in words, as plain functions
 * (tests/unit/home-picks.test.ts): shared by Find and Home.
 */
import type { CinemaFilm } from "@/app/api/in-cinemas/route";
import type { ShowNext } from "@/app/api/show-next/route";

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
const sayDate = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

/**
 * When a film in cinemas opened, or will: "Since 20 Nov", "Opens tomorrow",
 * "Opens Fri 18 Dec". TMDB lists a film a few days before it opens, and lists
 * an old one again when it comes back: that one says so instead of claiming
 * it has been on since 2021.
 */
export function cinemaWhen(film: Pick<CinemaFilm, "releaseDate">, today: string = isoOf(new Date())): { line: string; opensIn: number | null } {
  const date = film.releaseDate;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { line: "In cinemas now", opensIn: null };
  const ahead = daysBetween(today, date);
  if (ahead > 1) return { line: `Opens ${sayDate(date, ahead < 7 ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" })}`, opensIn: ahead };
  if (ahead === 1) return { line: "Opens tomorrow", opensIn: 1 };
  if (ahead === 0) return { line: "Opens today", opensIn: null };
  return { line: ahead > -180 ? `Since ${sayDate(date, { day: "numeric", month: "short" })}` : "Back in cinemas", opensIn: null };
}

/** "Friday 18 Dec": the day a film opens, for its own card. */
export function openingDay(iso: string): string {
  return sayDate(iso, { weekday: "long", day: "numeric", month: "short" });
}

/** Next episode's date alone, "Fri 18 Dec", and its place, "Season 4 · Episode 10". */
export function nextAirParts(next: ShowNext["next"]): { when: string; episode: string } | null {
  if (!next) return null;
  return { when: sayDate(next.airDate, { weekday: "short", day: "numeric", month: "short" }), episode: `Season ${next.s} · Episode ${next.e}` };
}
