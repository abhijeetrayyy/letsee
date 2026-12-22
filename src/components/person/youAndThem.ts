/**
 * The person page's decisions, as plain functions (tests/unit/person-page.test.ts):
 * what of theirs you've seen and where you know them from, their career by
 * decade, and what to watch of theirs next — each with one reason that is
 * true, from TMDB's own data and your own marks. Nothing here is fetched.
 */
import type { WorkCredit } from "@/utils/person/model";
import { genreLabel } from "@/staticData/browseFilters";

/** One title of theirs as the page sends it: the grid's credit, plus the year, billing and genres. */
export type PersonFilm = WorkCredit & { year: number | null; order?: number; genres?: number[] };

export type FilmMark = "Favourite" | "Watched" | "Watching" | "Watch later" | null;
export type Marks = { status: (type: "movie" | "tv", id: number) => string | null; favourite: (type: "movie" | "tv", id: number) => boolean };

export const filmKey = (f: { mediaType: string; id: number }) => `${f.mediaType}:${f.id}`;

export function markOf(f: PersonFilm, marks: Marks): FilmMark {
  if (marks.favourite(f.mediaType, f.id)) return "Favourite";
  const s = marks.status(f.mediaType, f.id);
  return s === "watched" ? "Watched" : s === "watching" ? "Watching" : s === "watchlist" ? "Watch later" : null;
}

/** In your diary: watched, a favourite, or a series you're part-way through. */
export const isSeenMark = (m: FilmMark) => m === "Favourite" || m === "Watched" || m === "Watching";

/* ── Pronouns ───────────────────────────────────────────────────────────── */

export type Pronouns = { him: string; his: string; His: string; he: string; He: string; hes: string };

/** From TMDB's own field (1 female, 2 male, 3 non-binary); unknown is "them". */
export function pronouns(gender: number | null | undefined): Pronouns {
  if (gender === 2) return { him: "him", his: "his", His: "His", he: "he", He: "He", hes: "he's" };
  if (gender === 1) return { him: "her", his: "her", His: "Her", he: "she", He: "She", hes: "she's" };
  return { him: "them", his: "their", His: "Their", he: "they", He: "They", hes: "they're" };
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const numberWord = (n: number) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));

/* ── You and them ───────────────────────────────────────────────────────── */

export type SeenFilm = PersonFilm & { mark: FilmMark };

/** What of theirs you've seen, favourites first, then the films people know them best for; and what's on your Watch later. */
export function youAndThem(films: PersonFilm[], marks: Marks): { seen: SeenFilm[]; later: PersonFilm[] } {
  const marked = films.map((f) => ({ ...f, mark: markOf(f, marks) }));
  const seen = marked
    .filter((f) => isSeenMark(f.mark))
    .sort((a, b) => Number(b.mark === "Favourite") - Number(a.mark === "Favourite") || b.voteCount - a.voteCount);
  const later = marked.filter((f) => f.mark === "Watch later").sort((a, b) => b.voteCount - a.voteCount);
  return { seen, later };
}

/** "You've seen three of his films, and two of them are favourites. Here's where you know him from." */
export function knownFromLine(seen: SeenFilm[], p: Pronouns): string {
  if (!seen.length) return "";
  const favs = seen.filter((f) => f.mark === "Favourite").length;
  const what = seen.every((f) => f.mediaType === "tv") ? "series" : seen.some((f) => f.mediaType === "tv") ? "films and series" : "films";
  const count = seen.length === 1 ? `one of ${p.his} ${what}` : `${numberWord(seen.length)} of ${p.his} ${what}`;
  const fav = favs === 0 ? "" : favs === seen.length ? (favs === 1 ? ", and it's a favourite" : `, and ${favs === 2 ? "both" : "all"} are favourites`) : `, and ${numberWord(favs)} ${favs === 1 ? "is a favourite" : "of them are favourites"}`;
  return `You've seen ${count}${fav}. Here's where you know ${p.him} from.`;
}

/** "As Anton Chigurh", "Directed it", or nothing. */
export function roleOf(f: PersonFilm): string | null {
  if (f.characters?.length) return `as ${f.characters[0]}`;
  if (f.jobs?.includes("Director")) return "directed it";
  if (f.jobs?.length) return f.jobs[0].toLowerCase();
  return null;
}

/** "three seen, and two of them are favourites", for a phone's narrow card. */
export function seenLine(seen: SeenFilm[]): string {
  if (!seen.length) return "None seen yet.";
  const favs = seen.filter((f) => f.mark === "Favourite").length;
  const n = numberWord(seen.length);
  const count = `${n[0].toUpperCase()}${n.slice(1)} seen`;
  if (!favs) return `${count}.`;
  if (favs === seen.length) return favs === 1 ? `${count}, and it's a favourite.` : `${count}, and ${favs === 2 ? "both" : "all"} are favourites.`;
  return `${count}, and ${numberWord(favs)} of them ${favs === 1 ? "is a favourite" : "are favourites"}.`;
}

/**
 * The line under their name, in the voice: the parts or the films people know
 * them by, straight from their credits. "Anton Chigurh in No Country for Old
 * Men, Stilgar in Dune and Silva in Skyfall." Null when there aren't two.
 */
export function knownByLine(best: { title: string; characters?: string[]; jobs?: string[] }[], department: string | null): string | null {
  const and = (w: string[]) => (w.length < 2 ? w[0] ?? "" : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);
  if (department === "Acting") {
    const parts: string[] = [];
    const used = new Set<string>();
    for (const f of best) {
      const who = f.characters?.[0]?.replace(/\s*\((voice|uncredited|archive footage)\)/gi, "").trim();
      if (!who || /^(self|himself|herself|themselves|narrator)\b/i.test(who) || used.has(who)) continue;
      used.add(who);
      parts.push(`${who} in ${f.title}`);
      if (parts.length === 3) break;
    }
    return parts.length >= 2 ? `${and(parts)}.` : null;
  }
  const verb = department === "Directing" ? "Director" : null;
  const films = [...new Set(best.filter((f) => (verb ? f.jobs?.includes(verb) : f.jobs?.length)).map((f) => f.title))].slice(0, 3);
  return films.length >= 2 ? `${and(films)}.` : null;
}

/* ── Their career, by decade ────────────────────────────────────────────── */

/** Below this many TMDB votes a credit is a short or early work: kept only if it's yours. */
export const MIN_VOTES = 20;

export type Decade = { label: string; start: number; films: (PersonFilm & { mark: FilmMark })[]; total: number; seen: number; favourites: number; later: number };

/**
 * Their work, ten years at a time: the films people know them for in each
 * decade (and every one of yours), oldest first within it. Undated and
 * barely-seen credits stay out unless they're in your diary.
 */
export function byDecade(films: PersonFilm[], marks: Marks, perDecade = 8, birthYear: number | null = null): Decade[] {
  const groups = new Map<number, (PersonFilm & { mark: FilmMark })[]>();
  for (const f of films) {
    if (!f.year || (birthYear && f.year < birthYear)) continue;
    const mark = markOf(f, marks);
    if (f.voteCount < MIN_VOTES && !mark) continue;
    const start = Math.floor(f.year / 10) * 10;
    const list = groups.get(start) ?? [];
    list.push({ ...f, mark });
    groups.set(start, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([start, list]) => {
      const mine = list.filter((f) => f.mark);
      const known = list.filter((f) => !f.mark).sort((a, b) => b.voteCount - a.voteCount);
      const shown = [...mine, ...known].slice(0, Math.max(perDecade, mine.length)).sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || (a.date || "").localeCompare(b.date || ""));
      return {
        label: `${start}s`,
        start,
        films: shown,
        total: list.length,
        seen: list.filter((f) => isSeenMark(f.mark)).length,
        favourites: list.filter((f) => f.mark === "Favourite").length,
        later: list.filter((f) => f.mark === "Watch later").length,
      };
    });
}

/** "2 seen · both favourites", "3 on your Watch later", "None seen yet". */
export function decadeNote(d: Decade): string {
  const parts: string[] = [];
  if (d.seen) parts.push(`${d.seen} seen${d.favourites ? (d.favourites === d.seen ? (d.seen === 1 ? " · a favourite" : d.seen === 2 ? " · both favourites" : " · all favourites") : ` · ${d.favourites} ${d.favourites === 1 ? "favourite" : "favourites"}`) : ""}`);
  if (d.later) parts.push(`${d.later} on your Watch later`);
  return parts.length ? parts.join(" · ") : "None seen yet";
}

/** "8 titles. Best known: Jamón Jamón." — counted, never editorialised. */
export function decadeSummary(d: Decade): string {
  const best = [...d.films].sort((a, b) => b.voteCount - a.voteCount)[0];
  return `${d.total === 1 ? "One title" : `${d.total} titles`}.${best ? ` Best known: ${best.title}.` : ""}`;
}

/* ── Next from them, and why ────────────────────────────────────────────── */

export type NextPick = { film: PersonFilm; tag: string; why: string; later: boolean };

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

/**
 * Their titles you haven't seen, each with one reason that is true: it's on
 * your Watch later; it's coming out; it shares a genre with one of theirs
 * you love (or have seen); they lead it; or it's one of their most-rated.
 * Your Watch later comes first, then the reasons about you, then the rest.
 */
export function nextFromThem(films: PersonFilm[], marks: Marks, p: Pronouns, today: string, max = 8): NextPick[] {
  const marked = films.map((f) => ({ f, mark: markOf(f, marks) }));
  const favourites = marked.filter((x) => x.mark === "Favourite").map((x) => x.f);
  const watched = marked.filter((x) => x.mark === "Watched" || x.mark === "Watching").map((x) => x.f);
  const ranked = [...films].filter((f) => f.date && f.date <= today).sort((a, b) => b.voteCount - a.voteCount);
  const rankOf = new Map(ranked.map((f, i) => [filmKey(f), i]));

  const out: (NextPick & { score: number })[] = [];
  for (const { f, mark } of marked) {
    if (isSeenMark(mark)) continue;
    const upcoming = !f.date || f.date > today;
    if (f.voteCount < MIN_VOTES * 2.5 && mark !== "Watch later" && !upcoming) continue;
    if (upcoming && !f.date) continue;
    const role = f.characters?.[0];
    const plays = role ? ` ${p.He} ${p.he === "they" ? "play" : "plays"} ${role}.` : "";
    const likeOf = (pool: PersonFilm[]) => {
      for (const g of f.genres ?? []) {
        const twin = pool.find((o) => o.genres?.includes(g));
        const label = genreLabel(String(g), f.mediaType);
        if (twin && label) return { twin, label };
      }
      return null;
    };

    if (mark === "Watch later") {
      out.push({ film: f, later: true, tag: "On your Watch later", why: `You saved it.${plays}`, score: 100 - (rankOf.get(filmKey(f)) ?? 50) / 100 });
      continue;
    }
    if (upcoming) {
      out.push({ film: f, later: false, tag: `Out ${shortDate(f.date)}`, why: `It comes out on ${shortDate(f.date)}, by TMDB's date.${plays}`, score: 60 });
      continue;
    }
    const fav = likeOf(favourites);
    if (fav) {
      const kind = `${fav.label.toLowerCase()} ${f.mediaType === "tv" ? "series" : "film"}`;
      out.push({ film: f, later: false, tag: `Like ${fav.twin.title}`, why: `${article(kind) === "an" ? "An" : "A"} ${kind}, like ${fav.twin.title}, one of your favourites.${plays}`, score: 80 - (rankOf.get(filmKey(f)) ?? 50) / 100 });
      continue;
    }
    const seen = likeOf(watched);
    if (seen) {
      const kind = `${seen.label.toLowerCase()} ${f.mediaType === "tv" ? "series" : "film"}`;
      out.push({ film: f, later: false, tag: `Like ${seen.twin.title}`, why: `${article(kind) === "an" ? "An" : "A"} ${kind}, like ${seen.twin.title}, which you've seen.${plays}`, score: 70 - (rankOf.get(filmKey(f)) ?? 50) / 100 });
      continue;
    }
    if (f.mediaType === "movie" && f.order != null && f.order <= 1 && role) {
      out.push({ film: f, later: false, tag: "In the lead", why: `${p.He} ${p.he === "they" ? "are" : "is"} billed ${f.order === 0 ? "first" : "second"}, as ${role}.`, score: 50 - (rankOf.get(filmKey(f)) ?? 50) / 100 });
      continue;
    }
    const at = rankOf.get(filmKey(f));
    if (at != null && at < 10) {
      out.push({
        film: f,
        later: false,
        tag: "Widely seen",
        why: `One of ${p.his} ten most-rated on TMDB${f.voteAverage ? `, at ${f.voteAverage.toFixed(1)}` : ""}.${plays}`,
        score: 40 - at / 100,
      });
    }
  }
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ score: _score, ...rest }) => rest);
}
