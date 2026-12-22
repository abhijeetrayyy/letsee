"use client";

import Link from "@components/ui/AppLink";
import { personPath } from "@/utils/urls";
// Shared with the at-a-glance tiles, so a figure reads the same in both places.
import { formatMoney, LANGUAGE_NAMES } from "@/utils/title/glance";
import EntityLinks from "@components/detail/EntityLinks";
import { buildBrowseUrl, type BrowseType } from "@/utils/browseUrl";
import { formatLongDate, parseTmdbDate, toIso } from "@/utils/person/dates";

/**
 * The reference block: everything TMDB knows, arranged so it can be skimmed and
 * left.
 *
 * Two problems this replaces. The first is drift — the facts grid was written
 * out by hand in `MovieDetailClient` and again in `TvDetailClient`, and the two
 * had already diverged in ways nobody chose: film showed Country, TV didn't;
 * TV showed Type, film had no equivalent; film's Studio linked out, TV's
 * Network linked out but its Studio was added later and separately. Every one
 * of those is a decision made twice.
 *
 * The second is shape. A `grid-cols-4` of tiny label/value pairs looks tidy
 * with four short values and falls apart with real ones: "Warner Bros.
 * Pictures, Legendary Pictures, Syncopy" in a quarter-column wraps to four
 * lines and shoves the row below it out of alignment. A definition list has one
 * value column, so a long value is simply a long line.
 *
 * The builders below are the whole point of the file. A component that takes
 * `Fact[]` can't drift; two call sites assembling their own arrays can, and
 * did.
 */

export type FactLink = { id: number; name: string; href: string };

export type Fact = {
  /** React key, and the handle an integrator can filter a row out by. */
  key: string;
  label: string;
  /** The value as text. A row needs this or `links`, otherwise it is dropped. */
  text?: string;
  /** Set alongside `text` for dates, so the value renders inside a `<time>`. */
  iso?: string;
  /** Entities that go somewhere. Rendered through `EntityLinks`. */
  links?: FactLink[];
  /** A dimmed trailing clause: "worldwide", "5.4× budget", "62 episodes". */
  hint?: string;
  /**
   * A short figure that should survive a skim — the box-office ratio, which as
   * a dimmed hint was the most interesting number on the page rendered as the
   * least visible one.
   */
  badge?: string;
  /** Links that leave the site. Rendered as anchors, not internal routes. */
  external?: { label: string; href: string }[];
  /** Makes the hint itself a door — the decade beside a release date. */
  hintHref?: string;
  /** Doors into more of the same, in green: a series' threads. */
  doors?: { label: string; href: string }[];
};

export function formatRuntime(minutes?: number | null): string | null {
  if (typeof minutes !== "number" || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** TMDB spells these out in full, and the full spelling is nobody's answer to
 *  "where is this from". */
const COUNTRY_SHORT: Record<string, string> = {
  "United States of America": "United States",
  "United Kingdom of Great Britain and Northern Ireland": "United Kingdom",
  "Korea, Republic of": "South Korea",
};

type SpokenLanguage = { iso_639_1?: string; english_name?: string; name?: string };
type NamedEntity = { id: number; name: string };

export function compact(rows: (Fact | null | false | undefined)[]): Fact[] {
  const out: Fact[] = [];
  for (const row of rows) {
    if (!row) continue;
    const hasText = typeof row.text === "string" && row.text.trim() !== "";
    const hasLinks = (row.links?.length ?? 0) > 0;
    // `external` counts too. The Elsewhere row carries only anchors — no text,
    // no internal links — and this guard silently swallowed it whole until the
    // rendered HTML was checked for an imdb.com href and did not have one.
    const hasExternal = (row.external?.length ?? 0) > 0;
    const hasDoors = (row.doors?.length ?? 0) > 0;
    if (hasText || hasLinks || hasExternal || hasDoors) out.push(row);
  }
  return out;
}

function peopleFact(key: string, label: string, people?: NamedEntity[]): Fact | null {
  if (!people?.length) return null;
  return {
    key,
    label,
    links: people
      .filter((p) => p?.id && p.name)
      .map((p) => ({ id: p.id, name: p.name, href: personPath(p.id!, p.name!) })),
  };
}

function companyFact(key: string, label: string, type: BrowseType, companies?: NamedEntity[]): Fact | null {
  if (!companies?.length) return null;
  return {
    key,
    label,
    links: companies
      .filter((c) => c?.id && c.name)
      .map((c) => ({ id: c.id, name: c.name, href: buildBrowseUrl({ type, company: String(c.id) }) })),
  };
}

function dateFact(key: string, label: string, value: string | null | undefined, type: BrowseType): Fact | null {
  const parsed = parseTmdbDate(value);
  if (!parsed) return null;

  const decade = Math.floor(parsed.y / 10) * 10;
  const href = buildBrowseUrl({ type, decade: String(decade) });
  // `buildBrowseUrl` validates a decade against its own bounds and silently
  // drops one it won't accept — a future decade, or anything before 1870. What
  // is left is unfiltered browse, so the check is for a link that would go
  // somewhere other than where its label claims.
  const decadeLinked = href.includes("decade=");

  return {
    key,
    label,
    text: formatLongDate(parsed),
    iso: toIso(parsed),
    hint: decadeLinked ? `${decade}s` : undefined,
    hintHref: decadeLinked ? href : undefined,
  };
}

function languageFact(
  type: BrowseType,
  originalLanguage?: string,
  spoken?: SpokenLanguage[],
): Fact | null {
  const list = (spoken ?? []).filter((l) => l?.iso_639_1);
  // Original language first. TMDB's array order is alphabetical by code, which
  // puts English at the top of a Malayalam film that happens to have one
  // English scene.
  const ordered = [
    ...list.filter((l) => l.iso_639_1 === originalLanguage),
    ...list.filter((l) => l.iso_639_1 !== originalLanguage),
  ];
  const codes = ordered.map((l) => l.iso_639_1 as string);
  if (codes.length === 0 && originalLanguage) codes.push(originalLanguage);
  if (codes.length === 0) return null;

  const nameFor = (code: string) =>
    ordered.find((l) => l.iso_639_1 === code)?.english_name ??
    LANGUAGE_NAMES[code] ??
    code.toUpperCase();

  const shown = codes.slice(0, 3);
  const label = codes.length > 1 ? "Languages" : codes[0] === originalLanguage ? "Original language" : "Language";
  // The browse filter accepts a bare two-letter code and silently drops
  // anything else, which would leave a link pointing at unfiltered browse under
  // a label promising Malayalam. TMDB does emit the odd empty or malformed
  // code, so when any of them can't be trusted the whole row becomes text.
  if (!shown.every((code) => /^[a-z]{2}$/.test(code))) {
    return { key: "language", label, text: shown.map(nameFor).join(", ") };
  }

  return {
    key: "language",
    label,
    // Positional ids: a language has no numeric key of its own and
    // `EntityLinks` needs one. They are unique within this row, which is the
    // only place they are ever compared.
    links: shown.map((code, index) => ({
      id: index,
      name: nameFor(code),
      href: buildBrowseUrl({ type, lang: code }),
    })),
  };
}

function countryFact(names?: string[], countries?: { name?: string }[]): Fact | null {
  const resolved =
    names?.length ? names : (countries ?? []).map((c) => c?.name).filter((n): n is string => Boolean(n));
  if (resolved.length === 0) return null;
  const shown = resolved.map((n) => COUNTRY_SHORT[n] ?? n).slice(0, 3);
  return {
    key: "country",
    label: shown.length > 1 ? "Countries" : "Country",
    text: shown.join(", "),
    // No `country` facet exists in browse, so this one stays text. A link
    // is only worth writing when it lands somewhere.
    hint: resolved.length > shown.length ? `+${resolved.length - shown.length} more` : undefined,
  };
}

function originalTitleFact(displayed?: string, original?: string): Fact | null {
  if (!original || !displayed || original.trim() === displayed.trim()) return null;
  // Worth a row on 26 of 95 films sampled, and far more of the ones this
  // catalogue is actually about — a Malayalam film's own title is the one its
  // audience uses.
  return { key: "original-title", label: "Original title", text: original };
}

/**
 * IMDb and the official site, both of which TMDB has been sending all along and
 * the page has been throwing away — `imdb_id` sits on every film payload, and
 * `homepage` on most. They are the two links a reader is most likely to want
 * that this app cannot itself provide, so keeping them off the page was not
 * restraint, it was waste.
 *
 * `homepage` is only worth a row when it is a real absolute URL. TMDB stores
 * the field as free text and a handful of titles carry "" or a bare domain.
 */
function elsewhereFact(imdbId?: string | null, homepage?: string | null, kind: "title" | "name" = "title"): Fact | null {
  const external: { label: string; href: string }[] = [];
  if (imdbId) external.push({ label: "IMDb", href: `https://www.imdb.com/${kind}/${imdbId}/` });
  if (homepage && /^https?:\/\//i.test(homepage.trim())) {
    external.push({ label: "Official site", href: homepage.trim() });
  }
  return external.length > 0 ? { key: "elsewhere", label: "Elsewhere", external } : null;
}

export type MovieFactsSource = {
  title?: string;
  original_title?: string;
  original_language?: string;
  release_date?: string | null;
  runtime?: number | null;
  budget?: number | null;
  revenue?: number | null;
  status?: string | null;
  spoken_languages?: SpokenLanguage[];
  production_countries?: { name?: string }[];
  production_companies?: NamedEntity[];
  imdb_id?: string | null;
  homepage?: string | null;
};

/**
 * A film's facts.
 *
 * Money is the delicate part. Measured over 95 films: budget populated on 80%,
 * revenue on 79% — but that average hides who is missing. Split by original
 * language, English sits at 92/92% and Tamil at 40/45%, Malayalam at 55/50%.
 * So the fields are absent precisely where this app's catalogue is densest, and
 * a layout that assumes them leaves a hole rather than a row.
 *
 * There is no profit row and there will not be one. Two films in every language
 * group sampled carry a revenue with no budget at all, where a subtraction
 * would invent the entire result; and even with both numbers present, TMDB's
 * `revenue` is worldwide box-office gross, which a studio does not keep. The
 * ratio is the strongest honest claim available: it says what these two numbers
 * are to each other and nothing more.
 */
export function movieFacts(
  movie: MovieFactsSource,
  opts: { directors?: NamedEntity[]; countryNames?: string[] } = {},
): Fact[] {
  const budget = formatMoney(movie.budget);
  const revenue = formatMoney(movie.revenue);
  const hasBoth = (movie.budget ?? 0) > 0 && (movie.revenue ?? 0) > 0;
  const ratio = hasBoth ? (movie.revenue as number) / (movie.budget as number) : null;

  return compact([
    peopleFact("director", "Director", opts.directors),
    originalTitleFact(movie.title, movie.original_title),
    dateFact("released", "Released", movie.release_date, "movie"),
    // "Status: Released" is true of 94 films in 95 and tells nobody anything.
    // The one that isn't — Post Production, In Production, Rumored — is the
    // whole reason the field exists.
    movie.status && movie.status !== "Released"
      ? { key: "status", label: "Status", text: movie.status }
      : null,
    { key: "runtime", label: "Runtime", text: formatRuntime(movie.runtime) ?? undefined },
    languageFact("movie", movie.original_language, movie.spoken_languages),
    countryFact(opts.countryNames, movie.production_countries),
    companyFact("studio", "Studio", "movie", movie.production_companies),
    { key: "budget", label: "Budget", text: budget ?? undefined },
    {
      key: "revenue",
      label: "Box office",
      text: revenue ?? undefined,
      hint: "worldwide",
      // Promoted out of the hint. "7.4× budget" is the line most people come to
      // a box-office row to read, and it was set in the same dim grey as the
      // word "worldwide". It stays a ratio and not a profit — see above.
      badge:
        ratio != null
          ? `${(Math.round(ratio * 10) / 10).toLocaleString("en-US")}× budget`
          : undefined,
    },
    elsewhereFact(movie.imdb_id, movie.homepage, "title"),
  ]);
}

export type TvFactsSource = {
  name?: string;
  original_name?: string;
  original_language?: string;
  first_air_date?: string | null;
  last_air_date?: string | null;
  in_production?: boolean;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  episode_run_time?: number[];
  last_episode_to_air?: { runtime?: number | null } | null;
  next_episode_to_air?: { air_date?: string | null } | null;
  type?: string | null;
  status?: string | null;
  networks?: NamedEntity[];
  created_by?: NamedEntity[];
  spoken_languages?: SpokenLanguage[];
  production_countries?: { name?: string }[];
  production_companies?: NamedEntity[];
  homepage?: string | null;
  /** From `append_to_response=external_ids`; a series payload has no `imdb_id` of its own. */
  external_ids?: { imdb_id?: string | null } | null;
};

/** TMDB's own word for a show that hasn't ended, which reads like a category
 *  rather than a state. The rest of its vocabulary — Ended, Canceled — is
 *  already plain English and is left alone. */
const TV_STATUS: Record<string, string> = { "Returning Series": "Returning" };

export function tvFacts(
  show: TvFactsSource,
  opts: { createdBy?: NamedEntity[]; countryNames?: string[] } = {},
): Fact[] {
  const seasons = show.number_of_seasons ?? 0;
  const episodes = show.number_of_episodes ?? 0;

  // `episode_run_time` was populated on 26 of 60 shows sampled;
  // `last_episode_to_air.runtime` on 49, and one or the other on 55. TMDB is
  // quietly retiring the first field, so the fallback is not a nicety — it is
  // the difference between 43% of shows carrying a runtime and 92%.
  const typical = (show.episode_run_time ?? []).find((n) => n > 0) ?? null;
  const lastEpisode = show.last_episode_to_air?.runtime;
  const fallback = typeof lastEpisode === "number" && lastEpisode > 0 ? lastEpisode : null;
  const runtime = formatRuntime(typical ?? fallback);

  return compact([
    peopleFact("created-by", "Created by", opts.createdBy ?? show.created_by),
    originalTitleFact(show.name, show.original_name),
    show.networks?.length
      ? {
          key: "network",
          label: show.networks.length > 1 ? "Networks" : "Network",
          links: show.networks
            .filter((n) => n?.id && n.name)
            .map((n) => ({ id: n.id, name: n.name, href: buildBrowseUrl({ type: "tv", network: String(n.id) }) })),
        }
      : null,
    companyFact("studio", "Studio", "tv", show.production_companies),
    dateFact("first-air", "First aired", show.first_air_date, "tv"),
    // Only when it says something the first date didn't. A show that ran one
    // day would otherwise print the same date twice under two labels.
    show.last_air_date && show.last_air_date !== show.first_air_date
      ? dateFact("last-air", show.in_production ? "Latest episode" : "Last aired", show.last_air_date, "tv")
      : null,
    // The one fact on this list a journal reader is actually waiting for.
    dateFact("next-episode", "Next episode", show.next_episode_to_air?.air_date, "tv"),
    seasons > 0
      ? {
          key: "seasons",
          label: seasons > 1 ? "Seasons" : "Season",
          text: String(seasons),
          hint: episodes > 0 ? `${episodes} episode${episodes === 1 ? "" : "s"}` : undefined,
        }
      : null,
    {
      key: "episode-length",
      label: "Episode length",
      text: runtime ?? undefined,
      // A finale routinely runs long — measured, six of 26 shows disagreed with
      // their own typical runtime by more than ten minutes. Where the number
      // came from is part of what it means.
      hint: runtime && typical == null ? "last episode" : undefined,
    },
    // Every scripted drama on TMDB is "Scripted", so the row is dead weight on
    // the shows that dominate the catalogue. Miniseries, Documentary, Reality
    // and Talk Show all change what you are looking at.
    show.type && show.type !== "Scripted" ? { key: "type", label: "Type", text: show.type } : null,
    show.status
      ? { key: "status", label: "Status", text: TV_STATUS[show.status] ?? show.status }
      : null,
    languageFact("tv", show.original_language, show.spoken_languages),
    countryFact(opts.countryNames, show.production_countries),
    elsewhereFact(show.external_ids?.imdb_id, show.homepage, "title"),
  ]);
}

/**
 * The facts as an open list (Main, Series boards): a quiet label, the value
 * beside it, no box and no rules. It sits beside a table on a wide screen, in
 * a column about a quarter of the page, so the labels take only the width of
 * the longest one and the values have the rest.
 */
export default function TitleFacts({ facts, className = "" }: { facts: Fact[]; className?: string }) {
  if (facts.length === 0) return null;
  return (
    <dl className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5 text-sm ${className}`}>
      {facts.map((fact) => {
        const links = fact.links ?? [];
        // Built from the same array being rendered, so the lookup is total; the
        // fallback exists because `EntityLinks` promises its callback only an id
        // and a name, not the href that came in with them.
        const hrefs = new Map(links.map((l) => [l.id, l.href]));
        return (
          <div key={fact.key} className="contents">
            <dt className="text-ink-500">{fact.label}</dt>
            <dd className="min-w-0 text-ink-0">
              {links.length > 0 ? (
                // Three, not four. Anime series routinely list every regional
                // broadcaster that carried them — *Frieren* returns 29 networks,
                // and seven production companies is ordinary rather than
                // exceptional. The row is a summary with a door in it, not the list.
                <EntityLinks items={links} href={(item) => hrefs.get(item.id) || buildBrowseUrl({})} max={3} />
              ) : fact.iso ? (
                <time dateTime={fact.iso}>{fact.text}</time>
              ) : (
                fact.text
              )}
              {(fact.doors || fact.external) && (
                <span className="flex flex-wrap gap-x-3.5 gap-y-1.5">
                  {fact.doors?.map((l) => (
                    <Link key={l.href} href={l.href} className={DOOR}>
                      {l.label}
                    </Link>
                  ))}
                  {fact.external?.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer noopener" className={DOOR}>
                      {l.label}
                    </a>
                  ))}
                </span>
              )}
              {fact.hint && (
                <span className="text-ink-500">
                  {" · "}
                  {fact.hintHref ? (
                    <Link href={fact.hintHref} className="transition-colors hover:text-accent">
                      {fact.hint}
                    </Link>
                  ) : (
                    fact.hint
                  )}
                </span>
              )}
              {fact.badge && <span className="text-ink-500"> · {fact.badge}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const DOOR = "font-medium text-accent underline-offset-4 hover:underline";
