"use client";

import { Armchair, Check, Clock, ListOrdered, ShieldCheck } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useCountry } from "@/app/contextAPI/countryContext";
import { useMounted } from "@/hooks/useMounted";
import { useStartBy } from "@components/detail/AtAGlance";
import { buildBrowseUrl } from "@/utils/browseUrl";
import { creditsGlance, themes } from "@/utils/title/glance";
import { formatRuntime } from "@/utils/title/logo";
import type { CollectionPart } from "@/app/api/collection/route";
import { backInCinemas, ratedLine, sequelLine, type RawCountry } from "./titleWords";

type Line = { key: string; icon: typeof Check; done?: boolean; lead: string; rest: string | null };

/**
 * Before you press play (Main and FilmPhone boards): three or four plain lines
 * — what comes before it, how long, how it's rated, whether to stay for the
 * credits — and its themes as doors to more. Built only from facts the page
 * already has; a line with nothing true to say isn't there.
 */
export default function BeforeYouPlay({
  movie,
  keywords,
  releaseDates,
  parts,
  seen,
  className = "",
}: {
  movie: { id: number; runtime?: number | null; status?: string | null };
  keywords: { id: number; name: string }[];
  releaseDates: RawCountry[];
  parts: CollectionPart[] | null;
  /** Null when nobody's signed in. */
  seen: ((id: number) => boolean) | null;
  className?: string;
}) {
  const { country } = useCountry();
  const mounted = useMounted();
  const released = !movie.status || movie.status === "Released";
  const startBy = useStartBy(released ? movie.runtime : null);
  const runtime = formatRuntime(movie.runtime);

  const sequel = sequelLine(parts, Number(movie.id), seen);
  const rated = ratedLine(releaseDates, country);
  const run = mounted ? backInCinemas(releaseDates, country, new Date()) : null;
  const back = run ? `Back in cinemas ${run.ahead ? "from" : "since"} ${new Date(`${run.date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}.` : null;
  const credits = creditsGlance(keywords);

  const lines: Line[] = [];
  if (sequel) lines.push({ key: "sequel", icon: sequel.done ? Check : ListOrdered, done: sequel.done, lead: sequel.lead, rest: sequel.rest });
  if (runtime) {
    lines.push({
      key: "length",
      icon: Clock,
      lead: (movie.runtime ?? 0) >= 150 ? `Long, at ${runtime}.` : `${runtime}.`,
      rest: [startBy ? `Start by ${startBy} to finish before midnight.` : null, back].filter(Boolean).join(" ") || null,
    });
  }
  if (rated) lines.push({ key: "rated", icon: ShieldCheck, ...rated });
  if (credits) lines.push({ key: "credits", icon: Armchair, lead: "Stay for the credits.", rest: credits.note ? `${credits.note}.` : null });
  if (lines.length === 0 && themes(keywords, 8).length === 0) return null;

  return (
    <section aria-labelledby="before-h" className={className}>
      <h2 id="before-h" className="font-display text-2xl text-ink-0">
        Before you press play
      </h2>
      <p className="mt-2 hidden text-sm text-ink-500 md:block">No spoilers. Only what helps you decide and settle in.</p>
      {lines.length > 0 && (
        <ul className="mt-4 border-t border-line">
          {lines.map(({ key, icon: Icon, done, lead, rest }) => (
            <li key={key} className="flex items-start gap-3.5 border-b border-line py-3.5 text-sm md:text-base">
              <Icon className={`mt-0.5 hidden size-5 shrink-0 md:block ${done ? "text-accent" : "text-ink-500"}`} aria-hidden />
              <span className="text-ink-400">
                <strong className="font-semibold text-ink-0">{lead}</strong> {rest}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Threads keywords={keywords} mediaType="movie" className="mt-6" />
    </section>
  );
}

/** Follow a thread: what it's about, each a door to more of the same. A series has them under Details. */
export function Threads({ keywords, mediaType, className = "" }: { keywords: { id: number; name: string }[]; mediaType: "movie" | "tv"; className?: string }) {
  const threads = themes(keywords, 8);
  if (threads.length === 0) return null;
  return (
    <div className={className}>
      <h3 className="hidden font-mono text-xs font-normal uppercase tracking-wider text-ink-500 md:block">Follow a thread</h3>
      <ul aria-label="Follow a thread" className="flex flex-wrap gap-2 md:mt-2.5">
        {threads.map((k) => (
          <li key={k.id}>
            <Link
              href={buildBrowseUrl({ type: mediaType, keyword: String(k.id) })}
              className="inline-flex h-11 items-center rounded-full bg-raised px-3.5 text-sm text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover md:h-9"
            >
              {k.name.charAt(0).toUpperCase() + k.name.slice(1)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
