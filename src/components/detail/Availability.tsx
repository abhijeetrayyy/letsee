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

/** Shown at 44 and 32 px: w92 covers a 2x screen. Never `original` in a list (SYSTEM.md §7). */
const LOGO_BASE = "https://image.tmdb.org/t/p/w92";

/** The panel every state of this block sits in, so loading, failing and answering are one shape. */
const PANEL = "rounded-card bg-raised p-4 ring-1 ring-inset ring-line md:p-5";

/** A pill: a region to switch to. */
const PILL =
  "inline-flex min-h-11 items-center rounded-full px-3.5 text-sm text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover md:min-h-9";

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

/**
 * TMDB lists "HBO Max Amazon Channel" and a handful of cable channels ahead of
 * HBO Max itself. The service people know by name leads; an add-on channel
 * inside another shop goes last; the rest keep TMDB's order.
 */
const KNOWN = /^(netflix|amazon prime video|prime video|disney ?(plus|\+)|(hbo )?max|apple tv|hulu|peacock|paramount|jiohotstar|hotstar|zee5|sony ?liv|mubi|bbc iplayer|now tv|crunchyroll)\b/i;
const rank = (p: Provider) => (/\bchannel\b/i.test(p.provider_name) ? 2 : KNOWN.test(p.provider_name) ? 0 : 1);

/** What watching it there costs you, in the words under a service's name. */
type Offer = Provider & { how: string };

/** A service's mark, a link to where it plays. Its name is the link's name, and shows on hover. */
function Logo({ offer, href, size }: { offer: Offer; href?: string; size: "lg" | "sm" }) {
  const box = `block shrink-0 overflow-hidden bg-hover object-cover ${size === "lg" ? "size-11 rounded-control" : "size-9 rounded-control md:size-8"}`;
  const mark = offer.logo_path ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={`${LOGO_BASE}${offer.logo_path}`} alt="" loading="lazy" decoding="async" width={44} height={44} className={box} />
  ) : (
    <span aria-hidden className={`${box} grid place-items-center text-xs font-medium text-ink-400`}>
      {offer.provider_name.slice(0, 2).toUpperCase()}
    </span>
  );
  if (!href) return mark;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={`${offer.provider_name}, ${offer.how}`} className="grid size-11 place-items-center rounded-control transition-opacity hover:opacity-80 md:size-8">
      {mark}
      <span className="sr-only">{`${offer.provider_name}, ${offer.how}`}</span>
    </a>
  );
}

/**
 * Where to watch (Main board, the first card of the rail): the service you'd
 * most likely open, by name, then the rest as marks, then the shops.
 *
 * Ordered by what it costs, cheapest first, because that's the order the
 * question gets asked in: is it in something I already pay for, is it free, or
 * do I have to buy it tonight. Rent and buy share a row, but each shop says
 * which it is: in the US Breaking Bad can be bought and not rented, and a
 * merged label would offer a rental that doesn't exist.
 *
 * The region is the reader's (the header's own setting), changed right here
 * because the answer depends on it.
 */
export default function Availability({
  mediaId,
  mediaType,
  className = PANEL,
}: {
  mediaId: number | string;
  mediaType: "movie" | "tv";
  /** The film page joins this card to the next one on a phone, so it can bring its own frame. */
  className?: string;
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
  const regionPhrase = inRegion(regionName(shownCountry));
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

  // On a series it sits under Details, which has the h2.
  const Heading = mediaType === "movie" ? "h2" : "h3";
  const heading = (
    <div className="flex items-center justify-between gap-3">
      <Heading className="font-sans text-base font-semibold text-ink-0">
        {mediaType === "movie" ? (
          <>
            <span className="lg:hidden">Watch it tonight</span>
            <span className="hidden lg:inline">Where to watch</span>
          </>
        ) : (
          "Where to watch"
        )}
      </Heading>
      <label className="relative -my-2 inline-flex min-h-11 min-w-0 items-center gap-1 rounded-control text-sm text-ink-500 transition-colors hover:text-ink-0 has-focus-visible:outline-2 has-focus-visible:outline-focus">
        <span aria-hidden className="truncate">
          in {inRegion(regionName(country))}
        </span>
        <ChevronDown aria-hidden className="size-3.5 shrink-0" />
        <span className="sr-only">Region</span>
        {/* The words above are the look; the real menu lies over them. */}
        <select value={country} onChange={(event) => setCountry(event.target.value)} className="absolute inset-0 w-full cursor-pointer opacity-0">
          {regionOptions.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  // The answer's own shape, still: a service and its name, a row of marks.
  if (isLoading && !data) {
    return (
      <section aria-busy="true" aria-label="Loading where to watch" className={className}>
        {heading}
        <div className="mt-3.5 flex items-center gap-3">
          <span className="size-11 rounded-control bg-hover" />
          <span className="h-3 w-32 rounded-full bg-hover" />
        </div>
        <div className="mt-4 flex gap-2 border-t border-line pt-4">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-8 rounded-control bg-hover" />
          ))}
        </div>
      </section>
    );
  }

  // Named after the region that was ASKED for, not the one on screen: when a
  // switch is what failed, the reader is owed the region they picked.
  if (error || !data) {
    return (
      <section aria-label="Where to watch" className={className}>
        {heading}
        <p className="mt-2 text-sm text-ink-400">Where to watch in {inRegion(regionName(country))} didn&apos;t load.</p>
        <button type="button" onClick={() => void mutate()} className="btn-secondary mt-3 min-h-11">
          Try again
        </button>
      </section>
    );
  }

  const settling = data.country !== country;
  const watchLink = data.link ?? `https://www.themoviedb.org/${mediaType}/${mediaId}/watch?locale=${shownCountry}`;

  // One entry a service: the cheapest way it offers.
  const taken = new Set<number>();
  const stream: Offer[] = (
    [
      ["flatrate", "with a subscription"],
      ["free", "free"],
      ["ads", "free with ads"],
    ] as const
  )
    .flatMap(([key, how]) => (data[key] ?? []).filter((p) => !taken.has(p.provider_id) && taken.add(p.provider_id)).map((p) => ({ ...p, how })))
    .sort((a, b) => rank(a) - rank(b));
  const rents = new Set((data.rent ?? []).map((p) => p.provider_id));
  const buys = new Set((data.buy ?? []).map((p) => p.provider_id));
  const listed = new Set<number>();
  const shops: Offer[] = [...(data.rent ?? []), ...(data.buy ?? [])]
    .filter((p) => !listed.has(p.provider_id) && listed.add(p.provider_id))
    .map((p) => ({ ...p, how: rents.has(p.provider_id) && buys.has(p.provider_id) ? "to rent or buy" : rents.has(p.provider_id) ? "to rent" : "to buy" }));
  const [first, ...others] = stream.length > 0 ? stream : shops;
  const shopLabel = rents.size > 0 && buys.size > 0 ? "Rent or buy" : rents.size > 0 ? "Rent" : "Buy";

  return (
    <section aria-label="Where to watch" className={className}>
      {heading}
      {settling && (
        <p className="mt-1 text-xs text-ink-500" aria-live="polite">
          Checking {inRegion(regionName(country))}…
        </p>
      )}

      {first ? (
        <div className={`transition-opacity ${settling ? "opacity-50" : ""}`}>
          <a href={watchLink} target="_blank" rel="noopener noreferrer" className="group mt-3 flex items-center gap-3">
            <Logo offer={first} size="lg" />
            <span className="min-w-0">
              <strong className="block truncate text-base font-semibold text-ink-0 underline-offset-4 group-hover:underline">{first.provider_name}</strong>
              <span className="block text-sm text-ink-400">{first.how.charAt(0).toUpperCase() + first.how.slice(1)}</span>
            </span>
          </a>
          {others.length > 0 && <Row label={stream.length > 0 ? "Also on" : "Also to rent or buy"} offers={others} href={watchLink} />}
          {stream.length > 0 && shops.length > 0 && <Row label={shopLabel} offers={shops} href={watchLink} />}
        </div>
      ) : (
        <div className={`mt-2 transition-opacity ${settling ? "opacity-50" : ""}`}>
          <p className="text-sm text-ink-400">No service in {regionPhrase} streams, rents or sells this.</p>
          {elsewhere.all.length > 0 ? (
            <div className="mt-3">
              <p className="text-sm text-ink-500">{elsewhere.all.length === 1 ? "One region carries it:" : `${elsewhere.all.length} other regions carry it:`}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {elsewhere.quick.map((c) => (
                  <button key={c.code} type="button" onClick={() => setCountry(c.code)} className={PILL}>
                    {regionName(c.code, c.name)}
                  </button>
                ))}
              </div>
              {elsewhere.all.length > elsewhere.quick.length && <p className="mt-2 text-xs text-ink-500">The rest are in the region menu above.</p>}
            </div>
          ) : (
            <p className="mt-2 text-xs text-ink-500">TMDB has no service listed for it in any region yet.</p>
          )}
        </div>
      )}

      <p className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 text-xs text-ink-500">
        Availability from JustWatch
        {first && (
          <a href={watchLink} target="_blank" rel="noopener noreferrer" className="-my-2 inline-flex min-h-11 items-center gap-1 transition-colors hover:text-ink-0 md:min-h-8">
            Every option
            <ExternalLink aria-hidden className="size-3" />
          </a>
        )}
      </p>
    </section>
  );
}

/** Marks in a row under a hairline, at most seven: the rest are behind "Every option". */
function Row({ label, offers, href }: { label: string; offers: Offer[]; href: string }) {
  return (
    <div className="mt-3.5 border-t border-line pt-3">
      <p className="text-sm text-ink-500">{label}</p>
      <ul className="-ml-1 mt-1 flex flex-wrap gap-x-0 gap-y-1 md:ml-0 md:mt-2 md:gap-2">
        {offers.slice(0, 7).map((o) => (
          <li key={o.provider_id}>
            <Logo offer={o} href={href} size="sm" />
          </li>
        ))}
      </ul>
    </div>
  );
}
