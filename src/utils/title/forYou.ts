import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";
import type { CollectionPart } from "@/app/api/collection/route";
import type { MapSeason } from "@/utils/title/seasonMap";

/**
 * "Why this one, for you", "Faces you know" and the makers shelf, computed in
 * the browser from marks the page already has (MediaInteractionProvider) and
 * the edge-cached `/api/person-work` and `/api/collection` reads. No server
 * work, nothing stored. A reason appears only when it's true of you; with no
 * real reason the strip isn't there.
 */

export type Marks = { statuses: Record<string, string>; favorites: Set<string> };

const key = (type: string, id: number | string) => `${type === "tv" ? "tv" : "movie"}:${id}`;

/** In your diary: marked watched (a series you're watching counts), or a favourite. */
export function isSeen(marks: Marks, type: "movie" | "tv", id: number): boolean {
  const k = key(type, id);
  const s = marks.statuses[k];
  return s === "watched" || (type === "tv" && s === "watching") || marks.favorites.has(k);
}

export type SeenCredit = WorkItem & { favourite: boolean };

/** What of a person's work is in your diary, favourites first, then newest. The current title is never counted. */
export function seenIn(
  work: PersonWorkResponse,
  marks: Marks,
  exclude: { id: number; type: "movie" | "tv" },
  lists: ("acted" | "directed" | "created")[] = ["acted", "directed", "created"],
): SeenCredit[] {
  const seen = new Map<string, SeenCredit>();
  for (const list of lists) {
    for (const item of work[list] ?? []) {
      if (item.id === exclude.id && item.type === exclude.type) continue;
      const k = key(item.type, item.id);
      if (seen.has(k) || !isSeen(marks, item.type, item.id)) continue;
      seen.set(k, { ...item, favourite: marks.favorites.has(k) });
    }
  }
  return [...seen.values()].sort((a, b) => Number(b.favourite) - Number(a.favourite) || (b.year ?? "").localeCompare(a.year ?? ""));
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const numberWord = (n: number) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "A", "A and B", "A, B and C". */
export function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const surname = (name: string) => name.trim().split(/\s+/).pop() ?? name;

export type Reason = {
  key: string;
  title: string;
  body: string;
  /** The section on the page this reason is about. */
  anchor: string;
  image: { kind: "poster" | "profile"; path: string | null };
};

export type CastMember = { id: number; name: string; character?: string | null; profile_path?: string | null };

/** "Javier Bardem is Stilgar · In two of your favourites: …" — at most `max`, the strongest first. */
export function castReasons(cast: CastMember[], work: Map<number, PersonWorkResponse>, marks: Marks, current: { id: number; type: "movie" | "tv" }, max = 2): Reason[] {
  const scored = cast
    .map((c, billing): { score: number; reason: Reason } | null => {
      const w = work.get(c.id);
      if (!w) return null;
      const seen = seenIn(w, marks, current, ["acted"]);
      const favs = seen.filter((s) => s.favourite);
      // One film in common is "a face you know", not a reason to watch.
      if (favs.length === 0 && seen.length < 2) return null;
      const role = c.character?.split("/")[0]?.trim();
      const body =
        favs.length > 0
          ? `In ${numberWord(favs.length)} of your favourites: ${listOf(favs.slice(0, 2).map((f) => f.title))}.`
          : `You've seen ${listOf(seen.slice(0, 2).map((f) => f.title))}${seen.length > 2 ? ` and ${numberWord(seen.length - 2)} more` : ""}.`;
      return {
        score: favs.length * 3 + seen.length - billing * 0.1,
        reason: {
          key: `cast-${c.id}`,
          title: role ? `${c.name} is ${role}` : `${c.name} is in it`,
          body,
          anchor: "faces",
          image: { kind: "profile", path: c.profile_path ?? null },
        },
      };
    })
    .filter((x): x is { score: number; reason: Reason } => !!x)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((s) => s.reason);
}

/** "Four Villeneuve films in your diary · Prisoners, Enemy, Blade Runner 2049 and Dune." */
export function makerReason(person: { id: number; name: string; profile_path?: string | null }, work: PersonWorkResponse | undefined, marks: Marks, current: { id: number; type: "movie" | "tv" }, role: "director" | "creator"): Reason | null {
  if (!work) return null;
  const seen = seenIn(work, marks, current, [role === "director" ? "directed" : "created"]);
  if (seen.length === 0) return null;
  const what = role === "director" ? "films" : "series";
  const titles = seen.slice(0, 4).map((s) => s.title);
  return {
    key: `maker-${person.id}`,
    title: seen.length === 1 ? `You've seen ${seen[0].title}` : `${cap(numberWord(seen.length))} ${surname(person.name)} ${what} in your diary`,
    body: seen.length === 1 ? `${person.name} ${role === "director" ? "directed" : "made"} that one too.` : `${listOf(titles)}${seen.length > 4 ? ` and ${numberWord(seen.length - 4)} more` : ""}.`,
    anchor: "makers",
    image: { kind: "poster", path: seen[0].posterPath },
  };
}

const longDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "long" });
};

/**
 * From the collection: the part before this one (seen, or still to see) and
 * the next part if it isn't out yet. `today` is YYYY-MM-DD from the device.
 */
export function collectionReasons(parts: CollectionPart[], currentId: number, marks: Marks, today: string): Reason[] {
  const ordered = [...parts].filter((p) => p.releaseDate).sort((a, b) => (a.releaseDate ?? "").localeCompare(b.releaseDate ?? ""));
  const at = ordered.findIndex((p) => p.id === currentId);
  if (at < 0) return [];
  const out: Reason[] = [];
  const prev = ordered[at - 1];
  if (prev) {
    const year = prev.releaseDate?.slice(0, 4);
    out.push(
      isSeen(marks, "movie", prev.id)
        ? { key: "saga-prev", title: `You've seen ${prev.title}`, body: `${prev.title}${year ? ` (${year})` : ""} is in your diary. This one picks up after it.`, anchor: "watch-order", image: { kind: "poster", path: prev.posterPath } }
        : { key: "saga-prev", title: `${prev.title} comes first`, body: `It isn't in your diary yet. This one picks up after it.`, anchor: "watch-order", image: { kind: "poster", path: prev.posterPath } },
    );
  }
  const next = ordered[at + 1];
  if (next?.releaseDate && next.releaseDate > today) {
    out.push({ key: "saga-next", title: `${next.title} is on its way`, body: `Out ${longDate(next.releaseDate)}. This is the one to catch up on first.`, anchor: "watch-order", image: { kind: "poster", path: next.posterPath } });
  }
  return out;
}

/** "It gets better as it goes": the first season is the lowest rated and every later one scores higher. */
export function climbReason(map: MapSeason[] | null): Reason | null {
  if (!map || map.length < 2) return null;
  const avgs = map.map((s) => {
    const r = s.eps.map((e) => e[1]).filter((x): x is number => x !== null);
    return r.length >= 2 ? r.reduce((a, b) => a + b, 0) / r.length : null;
  });
  if (avgs.some((a) => a === null)) return null;
  const [first, ...rest] = avgs as number[];
  if (!rest.every((a) => a >= first + 0.1)) return null;
  return {
    key: "climb",
    title: "It gets better as it goes",
    body: map.length === 2 ? "Season 1 is its lowest rated on TMDB. Season 2 scores higher." : `Season 1 is its lowest rated on TMDB. All ${numberWord(map.length - 1)} later seasons score higher.`,
    anchor: "season-map",
    image: { kind: "poster", path: null },
  };
}
