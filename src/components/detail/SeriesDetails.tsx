"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { ChevronDown } from "lucide-react";
import Availability from "@components/detail/Availability";
import TitleFacts, { compact, tvFacts, type Fact, type TvFactsSource } from "@components/detail/TitleFacts";
import { useCountry } from "@/app/contextAPI/countryContext";
import { useInView } from "@/hooks/useInView";
import { buildBrowseUrl } from "@/utils/browseUrl";
import { formatLongDate, parseTmdbDate } from "@/utils/person/dates";
import { swrFetcher } from "@/utils/swrFetcher";
import { LANGUAGE_NAMES, themes } from "@/utils/title/glance";

/**
 * Details on a series (Series board): one table — country, rated, watch it on —
 * with yours first, and beside it the facts as one open list. It replaced
 * three blocks that overlapped (at a glance, where to watch, rated) and a box
 * of facts under them; what those said that isn't here is higher on the page.
 *
 * The other regions, renting and buying are one press away underneath, where
 * the full Where to watch opens in place. Who streams it is asked for when the
 * section comes near, one edge-cached read a row.
 */
type Rating = { iso_3166_1?: string; rating?: string };
type EpisodeStub = { season_number?: number | null; episode_number?: number | null; air_date?: string | null };
type Show = TvFactsSource & {
  id: number;
  last_episode_to_air?: (EpisodeStub & { runtime?: number | null }) | null;
  next_episode_to_air?: EpisodeStub | null;
};

const MARKETS = ["US", "GB", "IN", "CA", "AU", "FR", "DE", "JP"];
const ROWS = 3;

const regions = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
function regionName(code: string): string {
  try {
    return regions?.of(code) ?? code;
  } catch {
    return code;
  }
}

const day = (iso: string | null | undefined) => {
  const p = parseTmdbDate(iso);
  return p ? formatLongDate(p) : null;
};
const code = (e: EpisodeStub | null | undefined) => (e?.season_number != null && e.episode_number != null ? `S${e.season_number} E${e.episode_number}` : null);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The list, in the board's order. Seasons and lengths are in the hero, and who made it has its own section. */
export function seriesFactList(show: Show, keywords: { id: number; name: string }[], countryNames: string[]): Fact[] {
  const from = new Map(tvFacts(show, { countryNames }).map((f) => [f.key, f]));
  const language = show.original_language ? (show.spoken_languages?.find((l) => l.iso_639_1 === show.original_language)?.english_name ?? LANGUAGE_NAMES[show.original_language]) : null;
  const place = from.get("country")?.text ?? null;
  const running = show.status === "Returning Series";
  const last = show.last_episode_to_air;
  const next = show.next_episode_to_air;
  return compact([
    from.get("original-title"),
    from.get("network"),
    { key: "status", label: "Status", text: running ? (show.in_production ? "Still running; more is being made" : "Still running") : (show.status ?? undefined) },
    { key: "first-air", label: "First aired", text: day(show.first_air_date) ?? undefined },
    last ? { key: "last-air", label: running ? "Latest" : "Last", text: [code(last), day(last.air_date)].filter(Boolean).join(", ") } : null,
    next ? { key: "next-episode", label: "Next", text: [code(next), day(next.air_date)].filter(Boolean).join(", ") } : null,
    { key: "from", label: "From", text: [place, language ? (place ? `in ${language}` : `In ${language}`) : null].filter(Boolean).join(", ") },
    from.get("type"),
    from.get("studio"),
    { key: "threads", label: "Threads", doors: themes(keywords, 8).map((k) => ({ label: cap(k.name), href: buildBrowseUrl({ type: "tv", keyword: String(k.id) }) })) },
    from.get("elsewhere"),
  ]);
}

export default function SeriesDetails({ show, contentRatings = [], keywords = [], countryNames = [] }: { show: Show; contentRatings?: Rating[]; keywords?: { id: number; name: string }[]; countryNames?: string[] }) {
  const { country } = useCountry();
  const { ref, inView } = useInView<HTMLElement>();
  const [everyWay, setEveryWay] = useState(false);
  const facts = useMemo(() => seriesFactList(show, keywords, countryNames), [show, keywords, countryNames]);
  const rated = useMemo(() => new Map(contentRatings.filter((r) => r.iso_3166_1 && r.rating?.trim()).map((r) => [r.iso_3166_1!, r.rating!.trim()])), [contentRatings]);
  const rows = [country, ...MARKETS.filter((c) => c !== country && rated.has(c))].slice(0, ROWS);

  return (
    <section ref={ref} id="details" aria-labelledby="details-h" className="mx-auto w-full max-w-app scroll-mt-24 px-gutter pb-16">
      <h2 id="details-h" className="mb-3.5 font-display text-2xl text-ink-0 sm:mb-5 sm:text-3xl">
        Details
      </h2>
      <div className="grid items-start gap-8 lg:grid-cols-4">
        <div className="min-w-0 lg:col-span-3">
          <div tabIndex={0} role="region" aria-label="Rating and where to watch, by country" className="overflow-x-auto rounded-card bg-raised ring-1 ring-inset ring-line">
            <table className="w-full text-left text-sm">
              <thead className="font-mono text-xs uppercase tracking-wider text-ink-500">
                <tr>
                  <th scope="col" className="w-1/3 px-4 py-3 font-medium">Country</th>
                  <th scope="col" className="w-1/5 px-4 py-3 font-medium">Rated</th>
                  <th scope="col" className="px-4 py-3 font-medium">Watch it on</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => (
                  <tr key={c} className="border-t border-line text-ink-0">
                    <th scope="row" className="px-4 py-3 font-semibold">{regionName(c)}</th>
                    <td className="px-4 py-3">{rated.get(c) ?? <span className="text-ink-500">Not listed</span>}</td>
                    <td className="px-4 py-3">
                      <WatchOn showId={show.id} country={c} ask={inView} yours={i === 0} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6">
            <span className="text-xs text-ink-500">Availability from JustWatch</span>
            <button
              type="button"
              onClick={() => setEveryWay((v) => !v)}
              aria-expanded={everyWay}
              aria-controls="every-way"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              Rent, buy and other regions
              <ChevronDown className={`size-4 transition-transform ${everyWay ? "rotate-180" : ""}`} aria-hidden />
            </button>
          </div>
          {everyWay && (
            <div id="every-way" className="mt-2">
              <Availability mediaId={show.id} mediaType="tv" />
            </div>
          )}
        </div>
        <TitleFacts facts={facts} />
      </div>
    </section>
  );
}

type Provider = { provider_id: number; provider_name: string; logo_path: string | null };
type Offers = { link: string | null; flatrate: Provider[]; free: Provider[]; ads: Provider[]; rent: Provider[]; buy: Provider[] };
const OFFERS = [
  ["flatrate", "with a subscription"],
  ["free", "free"],
  ["ads", "free, with ads"],
  ["rent", "to rent"],
  ["buy", "to buy"],
] as const;

/** The cheapest way to watch it in one country: the services, and for yours what it takes. The same read Where to watch makes. */
function WatchOn({ showId, country, ask, yours }: { showId: number; country: string; ask: boolean; yours: boolean }) {
  const { data, error } = useSWR<Offers>(ask ? `/api/watch-providers?mediaId=${encodeURIComponent(String(showId))}&mediaType=tv&country=${country}` : null, swrFetcher, { revalidateOnFocus: false });
  if (error) return <span className="text-ink-500">Didn&apos;t load</span>;
  if (!data) return <span role="status" aria-label="Loading" className="inline-block h-3 w-24 rounded-full bg-hover align-middle" />;
  const offer = OFFERS.map(([key, how]) => ({ how, services: data[key] ?? [] })).find((o) => o.services.length > 0);
  if (!offer) return <span className="text-ink-500">Not listed</span>;
  // "Apple TV Amazon Channel" beside "Apple TV" is the same service sold through a shop.
  const direct = offer.services.filter((p) => !/ channel$/i.test(p.provider_name.trim()));
  const services = direct.length > 0 ? direct : offer.services;
  const shown = services.slice(0, 2);
  const more = services.length - shown.length;
  const names = `${shown.map((p) => p.provider_name).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
  const said = (
    <>
      {yours && shown[0].logo_path && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={`https://image.tmdb.org/t/p/w92${shown[0].logo_path}`} alt="" loading="lazy" decoding="async" className="size-5.5 shrink-0 rounded-sm object-cover" />
      )}
      <span>
        {names}
        {(yours || offer.how.startsWith("to")) && `, ${offer.how}`}
      </span>
    </>
  );
  return data.link ? (
    <a href={data.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:underline hover:decoration-line-input hover:underline-offset-4">
      {said}
    </a>
  ) : (
    <span className="inline-flex items-center gap-2">{said}</span>
  );
}
