import type { CountryRow } from "@/utils/title/releaseStory";

/**
 * How it came out, as up to six dated steps along one line (Main board): the
 * world premiere, the premieres after it, cinemas, to watch at home, the
 * service it streams on, and a return to cinemas. All of it from TMDB's
 * `release_dates`, already on the page, led by the reader's own country:
 * "In cinemas" is the day it opened where you are, with who else had it that
 * day. A step TMDB has no date for isn't there. Pure, so a test can hold it.
 */
type Entry = { certification?: string; note?: string; release_date?: string; type?: number };
type Country = { iso_3166_1?: string; release_dates?: Entry[] };

export type ReleaseStep = {
  key: "premiere" | "premieres" | "cinemas" | "home" | "disc" | "streaming" | "again";
  label: string;
  /** YYYY-MM-DD, and the last day when the step ran over several. */
  date: string;
  until: string | null;
  /** Places or a service, as TMDB wrote them ("Le Grand Rex", "HBO Max"). */
  notes: string[];
  /** Country codes that shared the day, the reader's first, then the big markets. */
  where: string[];
};

const MARKETS = ["US", "GB", "IN", "FR", "DE", "JP", "KR", "MX", "BR", "CA", "AU"];
/** A second theatrical date this long after the first is a return, not a rollout. */
const RETURN_DAYS = 300;
export const MAX_STEPS = 6;

type Row = { country: string; date: string; type: number; note: string };

const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

export function releaseSteps(results: Country[], region: string): ReleaseStep[] {
  const rows: Row[] = results
    .flatMap((c) => (c.release_dates ?? []).map((e) => ({ country: c.iso_3166_1 ?? "", date: (e.release_date ?? "").slice(0, 10), type: e.type ?? 0, note: e.note?.trim() ?? "" })))
    .filter((r) => r.country && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const rank = (c: string) => (c === region ? -1 : MARKETS.includes(c) ? MARKETS.indexOf(c) : MARKETS.length);
  const places = (list: Row[]) => [...new Set(list.map((r) => r.country))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

  /** The day that matters among these: the reader's own if their country has one, else the day most countries share. */
  const mainDay = (list: Row[]): Row[] => {
    const own = list.find((r) => r.country === region);
    const count = new Map<string, number>();
    for (const r of list) count.set(r.date, (count.get(r.date) ?? 0) + 1);
    const day = own?.date ?? [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    return list.filter((r) => r.date === day);
  };
  /** Each country's first of these types. */
  const firsts = (types: number[], keep: (r: Row) => boolean = () => true) => {
    const seen = new Set<string>();
    return rows.filter((r) => types.includes(r.type) && keep(r) && !seen.has(r.country) && !!seen.add(r.country));
  };

  const out: ReleaseStep[] = [];
  const add = (key: ReleaseStep["key"], label: string, list: Row[], extra: Partial<ReleaseStep> = {}) => {
    if (list.length > 0) out.push({ key, label, date: list[0].date, until: null, notes: [], where: places(list), ...extra });
  };

  const theatrical = firsts([3, 2]);
  const cinemas = mainDay(theatrical);
  const opened = cinemas[0]?.date ?? null;

  const premieres = rows.filter((r) => r.type === 1 && (!opened || r.date < opened));
  if (premieres.length > 0) {
    const [first, ...later] = premieres;
    add("premiere", "World premiere", [first], { notes: first.note ? [first.note] : [] });
    const notes = [...new Set(later.map((r) => r.note).filter(Boolean))];
    const last = later[later.length - 1]?.date;
    add("premieres", later.length === 1 ? "Premiere" : "Premieres", later, { until: last && last !== later[0].date ? last : null, notes: notes.slice(0, 2) });
  }
  add("cinemas", "In cinemas", cinemas);

  // A digital date with nothing written on it is the shops; one with a name on it is that service.
  add("home", "To watch at home", mainDay(firsts([4], (r) => !r.note)));
  const named = mainDay(firsts([4], (r) => !!r.note));
  if (named.length >= 3 || named.some((r) => r.country === region)) {
    const own = named.find((r) => r.country === region) ?? named[0];
    add("streaming", "Streaming", named.filter((r) => r.note === own.note), { notes: [own.note] });
  }
  const disc = mainDay(firsts([5]));
  add("disc", "On disc", disc, { notes: disc[0]?.note ? [disc[0].note] : [] });

  const started = new Map(theatrical.map((r) => [r.country, r.date]));
  const returns = rows
    .filter((r) => (r.type === 2 || r.type === 3) && started.has(r.country) && daysBetween(started.get(r.country)!, r.date) >= RETURN_DAYS)
    .sort((a, b) => rank(a.country) - rank(b.country) || b.date.localeCompare(a.date));
  if (returns.length > 0) add("again", /\bimax\b/i.test(returns[0].note) ? "Back in IMAX" : "Back in cinemas", [returns[0]]);

  // Six fit the line. The disc is the first to go, then the later premieres.
  const spare: ReleaseStep["key"][] = ["disc", "premieres"];
  let steps = out;
  while (steps.length > MAX_STEPS && spare.length > 0) {
    const drop = spare.shift();
    steps = steps.filter((s) => s.key !== drop);
  }
  return steps.sort((a, b) => a.date.localeCompare(b.date));
}

/** What a country could watch it on at home, for the table: the named service and its day, else the first digital day. */
export function atHome(results: Country[], row: CountryRow): { service: string | null; date: string } | null {
  const digital = (results.find((c) => c.iso_3166_1 === row.country)?.release_dates ?? [])
    .filter((e) => e.type === 4 && e.release_date)
    .map((e) => ({ service: e.note?.trim() || null, date: e.release_date!.slice(0, 10) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return digital.find((d) => d.service) ?? digital[0] ?? (row.home ? { service: null, date: row.home } : null);
}
