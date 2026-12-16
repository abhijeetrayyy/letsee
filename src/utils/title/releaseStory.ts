/**
 * How it came out (Main board): the release story across the world, and a
 * table of what happened where, from TMDB's `release_dates` (already on the
 * film's single append_to_response call). Pure, so the page and the tests
 * agree; dates stay as YYYY-MM-DD strings until they're shown.
 */
type Entry = { certification?: string; note?: string; release_date?: string; type?: number };
type Country = { iso_3166_1?: string; release_dates?: Entry[] };

export type StoryEvent = { key: string; date: string; label: string; where: string[]; note: string | null };
export type CountryRow = { country: string; cinemas: string | null; rated: string | null; home: string | null };

const day = (e: Entry) => (e.release_date ?? "").slice(0, 10);

/**
 * The moments in order: the first premiere, the first cinemas, the first
 * release to watch at home, and a re-release when a country lists a second
 * theatrical date more than a year after its first. Each names up to three
 * countries that shared the day.
 */
export function releaseStory(results: Country[]): StoryEvent[] {
  const all = results.flatMap((c) => (c.release_dates ?? []).filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(day(e))).map((e) => ({ ...e, country: c.iso_3166_1 ?? "" })));
  if (all.length === 0) return [];
  const first = (types: number[]) => {
    const hits = all.filter((e) => types.includes(e.type ?? 0)).sort((a, b) => day(a).localeCompare(day(b)));
    if (!hits.length) return null;
    const date = day(hits[0]);
    const same = hits.filter((h) => day(h) === date);
    return { date, where: [...new Set(same.map((h) => h.country))].slice(0, 3), note: hits[0].note?.trim() || null };
  };
  const out: StoryEvent[] = [];
  const premiere = first([1]);
  const cinemas = first([2, 3]);
  const home = first([4]);
  if (premiere && (!cinemas || premiere.date < cinemas.date)) out.push({ key: "premiere", label: "World premiere", ...premiere });
  if (cinemas) out.push({ key: "cinemas", label: "In cinemas", ...cinemas });
  if (home) out.push({ key: "home", label: "To watch at home", ...home });

  // A re-release: a theatrical date over a year after that country's first.
  const byCountry = new Map<string, string[]>();
  for (const e of all.filter((x) => x.type === 3)) byCountry.set(e.country, [...(byCountry.get(e.country) ?? []), day(e)].sort());
  let again: StoryEvent | null = null;
  for (const [c, dates] of byCountry) {
    const later = dates.find((d) => d > dates[0] && Number(d.slice(0, 4)) - Number(dates[0].slice(0, 4)) >= 1 && d.slice(5) >= dates[0].slice(5));
    if (later && (!again || later < again.date)) {
      const note = all.find((x) => x.country === c && day(x) === later)?.note?.trim() || null;
      again = { key: "again", date: later, label: "Back in cinemas", where: [c], note };
    }
  }
  if (again) out.push(again);
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Big markets after the reader's own country, in this order. */
const MARKETS = ["US", "GB", "IN", "FR", "DE", "JP", "KR", "MX", "BR", "CA", "AU"];

/**
 * One row per country: first cinema date, the certificate it carried, first
 * date at home. The reader's country first (marked "Not listed" when TMDB has
 * nothing for it), then the big markets that have any data, five rows in all.
 */
export function countryTable(results: Country[], region: string, max = 5): CountryRow[] {
  const by = new Map(results.filter((c) => c.iso_3166_1).map((c) => [c.iso_3166_1!, c.release_dates ?? []]));
  const row = (code: string): CountryRow => {
    const entries = by.get(code) ?? [];
    const dated = entries.filter((e) => day(e)).sort((a, b) => day(a).localeCompare(day(b)));
    const cinema = dated.find((e) => e.type === 3) ?? dated.find((e) => e.type === 2) ?? null;
    const home = dated.find((e) => e.type === 4) ?? null;
    const rated = (cinema?.certification || entries.find((e) => e.certification?.trim())?.certification || "").trim() || null;
    return { country: code, cinemas: cinema ? day(cinema) : null, rated, home: home ? day(home) : null };
  };
  const codes = [region, ...MARKETS.filter((m) => m !== region && by.has(m))];
  return codes.slice(0, max).map(row).filter((r, i) => i === 0 || r.cinemas || r.rated || r.home);
}
