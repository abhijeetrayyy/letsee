"use client";

import { useMemo } from "react";
import useSWR from "swr";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useCountry } from "@/app/contextAPI/countryContext";
import { swrFetcher } from "@/utils/swrFetcher";

type Provider = {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
};

type AvailableCountry = { code: string; name: string };

type AvailabilityData = {
  country: string;
  link: string | null;
  flatrate: Provider[];
  free: Provider[];
  ads: Provider[];
  rent: Provider[];
  buy: Provider[];
  availableCountries: AvailableCountry[];
};

/** Shown at 28 px: w92 covers a 2x screen. Never `original` in a list (SYSTEM.md §7). */
const LOGO_BASE = "https://image.tmdb.org/t/p/w92";

/** The panel every state of this block sits in, so loading, failing and answering are one shape. */
const PANEL = "rounded-card bg-raised p-5 ring-1 ring-inset ring-line";

/** A pill: a provider, or a region to switch to. */
const PILL =
  "inline-flex min-h-9 items-center rounded-full text-sm text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover";

/**
 * Ordered by what it costs the reader, cheapest first, because that is the
 * order the question gets asked in: is it in something I already pay for, is it
 * free, or do I have to buy it tonight.
 *
 * Rent and buy stay on separate lines even though the same stores usually
 * appear in both — measured over eight titles in two regions, every buy
 * provider was also a rent provider everywhere both existed. Merging them was
 * tempting for exactly that reason, and Breaking Bad is why it would be wrong:
 * in the US it can be bought and cannot be rented, so a merged row would offer
 * a rental that does not exist.
 */
const OFFER_ROWS = [
  { key: "flatrate", label: "Streaming" },
  { key: "free", label: "Free" },
  { key: "ads", label: "Free with ads" },
  { key: "rent", label: "Rent" },
  { key: "buy", label: "Buy" },
] as const;

/**
 * Region names without shipping a 250-entry country table into the bundle, and
 * from ONE source: the API also names the regions it returns, but from a table
 * that calls the US "United States of America", so mixing the two would have
 * the heading and the menu naming the same place differently. The API name is
 * kept as the fallback for codes Intl cannot resolve.
 */
const regionDisplay =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

function regionName(code: string, fallback?: string): string {
  try {
    return regionDisplay?.of(code) ?? fallback ?? code;
  } catch {
    return fallback ?? code;
  }
}

/**
 * "In United States" is what the raw region name gives you, and it reads like a
 * database field. The handful of names English wants an article in front of are
 * exactly the ones this product sees most, so the heading earns the word.
 */
const TAKES_ARTICLE = /\b(United|Netherlands|Philippines|Bahamas|Maldives|Gambia|Islands|Republic|Emirates)\b/;

function inRegion(name: string): string {
  return TAKES_ARTICLE.test(name) ? `the ${name}` : name;
}

/**
 * Which regions to put one tap away when the reader's own has nothing. Large
 * catalogues first, then everything else by name — an alphabetical list would
 * lead with Andorra and Albania, which is a list nobody scans.
 */
const QUICK_REGIONS = ["US", "IN", "GB", "CA", "AU", "AE", "SG", "DE", "FR", "JP", "BR", "ZA"];

function ProviderChip({
  provider,
  href,
  regionPhrase,
}: {
  provider: Provider;
  href: string;
  regionPhrase: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={`${provider.provider_name} — open in ${regionPhrase}`}
      className={`${PILL} gap-2 py-1 pl-1 pr-3.5`}
    >
      {provider.logo_path ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${LOGO_BASE}${provider.logo_path}`}
          alt=""
          loading="lazy"
          decoding="async"
          width={28}
          height={28}
          className="size-7 shrink-0 rounded-full bg-hover object-cover"
        />
      ) : (
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-hover text-xs font-medium text-ink-400">
          {provider.provider_name.slice(0, 2).toUpperCase()}
        </span>
      )}
      {provider.provider_name}
    </a>
  );
}

export default function Availability({
  mediaId,
  mediaType,
  compact = false,
}: {
  mediaId: number | string;
  mediaType: "movie" | "tv";
  /**
   * Phase 5, behind ui=v2: show what you can stream, and fold the rent and
   * buy shops into one "more ways" line, so where-to-watch is a fact rather
   * than a list (docs/design/PAGES.md §5).
   */
  compact?: boolean;
}) {
  const { country, setCountry } = useCountry();

  const { data, error, isLoading, mutate } = useSWR<AvailabilityData>(
    `/api/watch-providers?mediaId=${encodeURIComponent(String(mediaId))}&mediaType=${mediaType}&country=${country}`,
    swrFetcher,
    // Switching region should swap one panel for another, not blank the block
    // out and rebuild it — the old contents stay, dimmed, until the new region
    // answers.
    { keepPreviousData: true, revalidateOnFocus: false },
  );

  /**
   * Everything the panel says describes the region the payload is FOR, not the
   * region just picked from the menu. While a switch is in flight those two
   * differ for a beat, and naming the new one over the old one's providers is
   * the exact failure this block was rebuilt to end.
   */
  const shownCountry = data?.country ?? country;
  const regionLabel = regionName(shownCountry);
  const regionPhrase = inRegion(regionLabel);
  const available = useMemo(() => data?.availableCountries ?? [], [data]);

  /**
   * The switcher lists only regions that actually carry the title, plus the
   * reader's own so the control never lies about where it is pointed. Choosing
   * one here writes through to the site-wide region, the same as the header
   * selector — an explicit choice is an explicit choice wherever it is made.
   */
  const regionOptions = useMemo(() => {
    const named = available.map((c) => ({ code: c.code, name: regionName(c.code, c.name) }));
    return named.some((c) => c.code === country)
      ? named
      : [{ code: country, name: regionName(country) }, ...named];
  }, [available, country]);

  const elsewhere = useMemo(() => {
    const others = available.filter((c) => c.code !== shownCountry);
    const quick = QUICK_REGIONS.map((code) => others.find((c) => c.code === code)).filter(
      (c): c is AvailableCountry => Boolean(c),
    );
    const rest = others.filter((c) => !QUICK_REGIONS.includes(c.code));
    return { all: others, quick: [...quick, ...rest].slice(0, 6) };
  }, [available, shownCountry]);

  const regionSwitcher = (
    <label className="inline-flex items-center gap-2 text-xs text-ink-500">
      Region
      <span className="relative inline-flex items-center">
        <select
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className="min-h-9 appearance-none rounded-control border border-line-input bg-page pl-3 pr-8 text-sm text-ink-0 focus-visible:ring-2 focus-visible:ring-focus"
        >
          {regionOptions.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 size-4 text-ink-500" />
      </span>
    </label>
  );

  // The answer's own shape, still: a heading, a row of provider pills, the
  // footer line. Nothing moves when it arrives.
  if (isLoading && !data) {
    return (
      <div aria-busy="true" aria-label="Loading where to watch" className={PANEL}>
        <div className="h-4 w-32 rounded-full bg-hover" />
        <div className="mt-4 flex flex-wrap gap-2">
          {["w-28", "w-32", "w-24"].map((w) => (
            <div key={w} className={`h-9 rounded-full bg-hover ${w}`} />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
          <div className="h-3 w-36 rounded-full bg-hover" />
          <div className="h-9 w-32 rounded-control bg-hover" />
        </div>
      </div>
    );
  }

  // Named after the region that was ASKED for, not the one on screen: when a
  // switch is what failed, the reader is owed the region they picked.
  if (error || !data) {
    return (
      <div className={`${PANEL} flex flex-wrap items-center justify-between gap-3`}>
        <p className="text-sm text-ink-400">
          Where to watch in {inRegion(regionName(country))} didn&apos;t load.
        </p>
        <button type="button" onClick={() => void mutate()} className="btn-secondary min-h-9">
          Try again
        </button>
      </div>
    );
  }

  const rows = OFFER_ROWS.map((row) => ({ ...row, providers: data[row.key] ?? [] })).filter(
    (row) => row.providers.length > 0,
  );

  const settling = data.country !== country;

  const watchLink =
    data.link ??
    `https://www.themoviedb.org/${mediaType}/${mediaId}/watch?locale=${shownCountry}`;

  return (
    <div className={PANEL}>
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-ink-0">
        In {regionPhrase}
        {settling && (
          <span className="text-xs font-normal text-ink-500" aria-live="polite">
            Checking {inRegion(regionName(country))}…
          </span>
        )}
      </p>

      {rows.length > 0 ? (
        <div
          className={`mt-3 divide-y divide-line transition-opacity ${
            settling ? "opacity-50" : ""
          }`}
        >
          {(() => {
            const streaming = rows.filter((r) => r.key !== "rent" && r.key !== "buy");
            const shops = rows.filter((r) => r.key === "rent" || r.key === "buy");
            const folded = compact && streaming.length > 0 && shops.length > 0;
            const renderRow = (row: (typeof rows)[number]) => (
              <div
                key={row.key}
                className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-start sm:gap-4"
              >
                <span className="w-24 shrink-0 text-xs text-ink-500 sm:pt-2.5">{row.label}</span>
                <div className="flex flex-wrap gap-2">
                  {row.providers.map((provider) => (
                    <ProviderChip
                      key={`${row.key}-${provider.provider_id}`}
                      provider={provider}
                      href={watchLink}
                      regionPhrase={regionPhrase}
                    />
                  ))}
                </div>
              </div>
            );
            if (!folded) return rows.map(renderRow);
            const shopCount = new Set(shops.flatMap((r) => r.providers.map((p) => p.provider_id))).size;
            return (
              <>
                {streaming.map(renderRow)}
                <details className="group pt-2">
                  <summary className="-ml-3 inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-300 transition-colors hover:bg-hover hover:text-ink-0 [&::-webkit-details-marker]:hidden">
                    {shopCount === 1 ? "1 more way to rent or buy" : `${shopCount} more ways to rent or buy`}
                    <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-2 divide-y divide-line">{shops.map(renderRow)}</div>
                </details>
              </>
            );
          })()}
        </div>
      ) : (
        <div className={`mt-3 transition-opacity ${settling ? "opacity-50" : ""}`}>
          <p className="text-sm text-ink-300">
            No service in {regionPhrase} streams, rents or sells this.
          </p>

          {elsewhere.all.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs text-ink-500">
                {elsewhere.all.length === 1
                  ? "One region carries it:"
                  : `${elsewhere.all.length} other regions carry it:`}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {elsewhere.quick.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setCountry(c.code)}
                    className={`${PILL} px-3.5`}
                  >
                    {regionName(c.code, c.name)}
                  </button>
                ))}
              </div>
              {elsewhere.all.length > elsewhere.quick.length && (
                <p className="mt-2 text-xs text-ink-600">
                  The rest are in the region menu below.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs text-ink-500">
              TMDB has no provider listed for it in any region yet.
            </p>
          )}
        </div>
      )}

      {/* The control sits under the answer rather than beside the heading: next
          to "In India" a menu reading "India" is the same word twice, and the
          region is a setting, not the headline. */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
        {rows.length > 0 && (
          <a
            href={watchLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-ink-400 transition-colors hover:text-ink-0"
          >
            Every option in {regionPhrase}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        )}
        <span className="ml-auto">{regionSwitcher}</span>
      </div>

      <p className="mt-3 text-xs text-ink-600">Availability from JustWatch via TMDB</p>
    </div>
  );
}
