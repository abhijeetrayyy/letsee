import { numberWord } from "@/utils/title/forYou";
import { countryTable } from "@/utils/title/releaseStory";
import { formatStars } from "@/utils/ratingScale";
import type { CollectionPart } from "@/app/api/collection/route";
import type { Person } from "@/lib/db/room";

/**
 * The sentences on the top half of a title page, as plain functions: who made
 * it, where it sits in its saga, how it's rated, what your people did with it,
 * how much is left. No React and no requests, so they're tested as they are
 * (tests/unit/title-words.test.ts).
 */

export type CreditLine = { label: string; people: { id: number; name: string }[] };
export type RawCountry = { iso_3166_1?: string; release_dates?: { certification?: string; note?: string; release_date?: string; type?: number }[] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What a crew job reads as in the hero's one line: "From the novel by". */
const SOURCE_JOBS: [string, string][] = [
  ["Novel", "From the novel by"],
  ["Book", "From the book by"],
  ["Short Story", "From the short story by"],
  ["Graphic Novel", "From the graphic novel by"],
  ["Comic Book", "From the comic by"],
  ["Theatre Play", "From the play by"],
];

/**
 * The hero's credits, at most three: who directed (or created) it, whose story
 * it was — or who wrote it, when it isn't from anything — and the score.
 * Merged into one when the same people wrote and directed.
 */
export function heroCredits(crew: { id: number; name: string; job?: string }[] = [], leads: { label: "Directed by" | "Created by"; people: { id: number; name: string }[] }): CreditLine[] {
  const by = (jobs: string[]) => {
    const seen = new Set<number>();
    return crew.filter((c) => jobs.includes(c.job ?? "") && !seen.has(c.id) && seen.add(c.id)).map((c) => ({ id: c.id, name: c.name }));
  };
  const ids = (xs: { id: number }[]) => [...new Set(xs.map((x) => x.id))].sort((a, b) => a - b).join(",");
  const out: CreditLine[] = [];
  const source = SOURCE_JOBS.map(([job, label]) => ({ label, people: by([job]) })).find((l) => l.people.length > 0) ?? null;
  const writers = leads.label === "Directed by" ? by(["Screenplay", "Writer", "Story"]) : [];
  const both = leads.people.length > 0 && writers.length > 0 && ids(leads.people) === ids(writers);
  if (leads.people.length > 0) out.push({ label: both ? "Written and directed by" : leads.label, people: leads.people });
  if (source) out.push(source);
  else if (writers.length > 0 && !both) out.push({ label: "Written by", people: writers });
  const score = by(["Original Music Composer"]);
  if (score.length > 0) out.push({ label: "Score by", people: score });
  return out;
}

/** The small line over a series' title: "Series · Apple TV · Still running". */
export function seriesKicker(show: { status?: string | null; in_production?: boolean; networks?: { name?: string }[] | null }): string {
  const network = show.networks?.[0]?.name?.trim();
  const status = show.status?.trim();
  const state =
    status === "Returning Series" ? "Still running" : status === "Canceled" ? "Cancelled" : status === "Ended" ? "Ended" : status === "In Production" || status === "Planned" ? "On its way" : show.in_production ? "Still running" : null;
  return ["Series", network, state].filter(Boolean).join(" · ");
}

/** How a country is written mid-sentence: "the US", "the UK", "India". */
const SHORT: Record<string, string> = { US: "the US", GB: "the UK", AE: "the UAE", NL: "the Netherlands", PH: "the Philippines" };
const region = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
export function inCountry(code: string): string {
  if (SHORT[code]) return SHORT[code];
  try {
    return region?.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "Rated PG-13 in the US, 12A in the UK." and, quieter, the next one and whether yours is missing. */
export function ratedLine(releaseDates: RawCountry[], country: string): { lead: string; rest: string | null } | null {
  const rows = countryTable(releaseDates, country, 12);
  const rated = rows.filter((r) => r.rated).map((r) => `${r.rated} in ${inCountry(r.country)}`);
  if (rated.length === 0) return null;
  const mine = rows.find((r) => r.country === country);
  const rest = [rated[2] ? `${rated[2]}.` : null, mine && !mine.rated ? `Nothing listed for ${inCountry(country)}.` : null].filter(Boolean).join(" ");
  return { lead: `Rated ${rated.slice(0, 2).join(", ")}.`, rest: rest || null };
}

/** Where a film sits among its parts, and whether you've done the ones before. */
export function sequelLine(parts: CollectionPart[] | null, currentId: number, seen: ((id: number) => boolean) | null): { lead: string; rest: string | null; done: boolean } | null {
  if (!parts || parts.length < 2) return null;
  const i = parts.findIndex((p) => p.id === currentId);
  if (i < 0) return null;
  const of = numberWord(parts.length);
  if (i === 0) return { lead: `It's the first of ${of}.`, rest: "Nothing to watch before it.", done: false };
  const prev = parts[i - 1];
  const named = `${prev.title}${prev.releaseDate ? ` (${prev.releaseDate.slice(0, 4)})` : ""}`;
  const missing = seen ? parts.slice(0, i).filter((p) => !seen(p.id)) : [];
  const lead = `It's part ${numberWord(i + 1)} of ${of}.`;
  if (seen && missing.length === 0) return { lead, rest: `You've done the homework: you've seen ${i === 1 ? named : `all ${numberWord(i)} before it`}.`, done: true };
  if (seen && i > 1) return { lead, rest: `You haven't marked ${missing.length === 1 ? missing[0].title : `${numberWord(missing.length)} of the ones before it`}.`, done: false };
  return { lead, rest: `${named} comes first.`, done: false };
}

/** "Back in cinemas since 13 November": a second run where the reader is, in the last two months or the next. */
export function backInCinemas(releaseDates: RawCountry[], country: string, now: Date): { date: string; ahead: boolean } | null {
  const runs = (releaseDates.find((c) => c.iso_3166_1 === country)?.release_dates ?? [])
    .filter((r) => r.type === 2 || r.type === 3)
    .map((r) => (r.release_date ?? "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const day = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
  const again = runs.filter((d) => day(d) - day(runs[0]) > 180 * 86_400_000).at(-1);
  if (!again) return null;
  const days = Math.round((day(again) - now.getTime()) / 86_400_000);
  return days < -60 || days > 60 ? null : { date: again, ahead: days > 0 };
}

/** "The Lord of the Rings Collection" → "the Lord of the Rings saga". */
export function sagaName(collection: string | null | undefined): string | null {
  const name = collection?.replace(/\s*(?:\(?collection\)?|film series|series)\s*$/i, "").replace(/^the\s+/i, "").trim();
  return name ? `the ${name} saga` : null;
}

/** What's left after this one, in a line: "One more after this, out Fri 18 Dec." */
export function afterThis(parts: CollectionPart[], currentId: number, today: string, day: (iso: string) => string): string | null {
  const i = parts.findIndex((p) => p.id === currentId);
  if (i < 0) return null;
  const rest = parts.slice(i + 1);
  if (rest.length === 0) return `The last of the ${numberWord(parts.length)}, so far.`;
  const ahead = rest.filter((p) => !p.releaseDate || p.releaseDate > today);
  const n = `${cap(numberWord(rest.length))} more after this`;
  if (ahead.length === 0) return `${n}, and ${rest.length === 1 ? "it's" : "they're all"} out.`;
  const first = ahead[0];
  if (rest.length === 1) return first.releaseDate ? `${n}, out ${day(first.releaseDate)}.` : `${n}. It has no date yet.`;
  return ahead.length === rest.length ? `${n}, still to come.` : `${n}. ${cap(numberWord(ahead.length))} still to come.`;
}

/** What someone did with it, as the rest of a sentence that starts with their name. */
export function didWhat(p: Pick<Person, "status" | "score" | "rated">): string {
  const stars = p.score !== null ? ` · ${formatStars(p.score)} ${p.score === 2 ? "star" : "stars"}` : "";
  switch (p.status) {
    case "watched":
      return `watched it${stars}`;
    case "watching":
      return `is watching it${stars}`;
    case "on_hold":
      return `has it on hold${stars}`;
    case "dropped":
      return `dropped it${stars}`;
    case "watchlist":
      return "wants to watch it";
    default:
      return p.rated ? `rated it${stars}` : "wrote about it";
  }
}

/** "priya, sam and aman have it marked", "priya, sam and 4 others have it marked". */
export function markedLine(names: string[]): string {
  const said = names.length <= 3 ? names : [...names.slice(0, 2), `${names.length - 2} others`];
  const list = said.length === 1 ? said[0] : `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}`;
  return `${list} ${names.length === 1 ? "has" : "have"} it marked`;
}

/** "about 25½ hours", "about 45 minutes": to the half hour, because that's how anyone would say it. */
export function hoursPhrase(minutes: number): string | null {
  if (minutes <= 0) return null;
  if (minutes < 60) return `about ${Math.max(5, Math.round(minutes / 5) * 5)} minutes`;
  const halves = Math.round(minutes / 30);
  const whole = Math.floor(halves / 2);
  return `about ${whole}${halves % 2 ? "½" : ""} hour${halves === 2 ? "" : "s"}`;
}
