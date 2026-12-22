"use client";

import { useMemo } from "react";
import { useCountry } from "@/app/contextAPI/countryContext";
import { useMounted } from "@/hooks/useMounted";
import { countryTable } from "@/utils/title/releaseStory";
import { atHome, releaseSteps, type ReleaseStep } from "@components/detail/releaseSteps";

type RawCountry = { iso_3166_1?: string; release_dates?: { certification?: string; note?: string; release_date?: string; type?: number }[] };

let names: Intl.DisplayNames | null = null;
function countryName(code: string): string {
  try {
    names ??= new Intl.DisplayNames(undefined, { type: "region" });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const fmt = (iso: string, parts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => {
  const d = parse(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, parts);
};
/** "12 – 15 Feb 2024", in the reader's own order; one day when that's all it was. */
function span(step: ReleaseStep): string {
  if (!step.until) return fmt(step.date);
  try {
    return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).formatRange(parse(step.date), parse(step.until));
  } catch {
    return fmt(step.date);
  }
}
/** What sits under a step: the places or the service TMDB names, else up to three countries and how many more. */
function under(step: ReleaseStep): string {
  if (step.key === "streaming" || step.key === "disc") {
    const [first, ...more] = step.where;
    return [step.notes[0], more.length > 0 ? `${countryName(first)} and ${more.length} more` : countryName(first)].filter(Boolean).join(" · ");
  }
  if (step.notes.length > 0) return step.notes.join(" · ");
  const shown = step.where.slice(0, 3).map(countryName);
  const more = step.where.length - shown.length;
  return more > 0 ? `${shown.join(", ")} and ${more} more` : shown.join(", ");
}

/** As many columns as there are steps, so the line is always filled. */
const COLUMNS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" };

/**
 * How it came out (Main board): one ruled line with up to six dated steps
 * hanging from it — premiere, cinemas, home, the service, a return — then a
 * country table led by yours, and beside it the facts as an open list
 * (`children`). All from the `release_dates` already on the page.
 */
export default function HowItCameOut({ releaseDates, children }: { releaseDates: RawCountry[]; children?: React.ReactNode }) {
  const { country } = useCountry();
  const steps = useMemo(() => releaseSteps(releaseDates, country), [releaseDates, country]);
  const table = useMemo(() => countryTable(releaseDates, country), [releaseDates, country]);
  // Dates and country names are written in the reader's locale, which the
  // server doesn't know: the steps and the table render after mount.
  const mounted = useMounted();
  if (steps.length === 0 && !children) return null;
  const showTable = mounted && steps.length > 0 && table.length > 0;

  return (
    <section id="release" aria-labelledby="release-h" className="scroll-mt-24">
      <h2 id="release-h" className="mb-3.5 font-display text-2xl text-ink-0 sm:mb-5 sm:text-3xl">
        How it came out
      </h2>
      {mounted && steps.length > 0 && (
        <ol className={`mb-8 grid grid-cols-2 gap-x-4 gap-y-5 border-t-2 border-ink-0 pt-3.5 sm:grid-cols-3 ${COLUMNS[steps.length] ?? ""}`}>
          {steps.map((s) => (
            <li key={s.key} className="min-w-0">
              <time dateTime={s.date} className={`block font-mono text-xs uppercase ${s.key === "again" ? "text-accent" : "text-ink-500"}`}>
                {span(s)}
              </time>
              <strong className="mt-1 block text-base font-semibold leading-snug text-ink-0">{s.label}</strong>
              <span className="mt-0.5 block text-sm leading-snug text-ink-400">{under(s)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className={`grid items-start gap-8 ${showTable ? "lg:grid-cols-4" : ""}`}>
        {showTable && (
          <div tabIndex={0} role="region" aria-label="Release dates by country" className="overflow-x-auto rounded-card bg-raised ring-1 ring-inset ring-line lg:col-span-3">
            <table className="w-full min-w-120 text-left text-sm">
              <thead className="font-mono text-xs uppercase tracking-wider text-ink-500">
                <tr>
                  <th scope="col" className="w-1/4 px-4 py-3 font-medium">Country</th>
                  <th scope="col" className="w-1/4 px-4 py-3 font-medium">In cinemas</th>
                  <th scope="col" className="px-4 py-3 font-medium">Rated</th>
                  <th scope="col" className="w-1/3 px-4 py-3 font-medium">At home</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => {
                  const home = atHome(releaseDates, r);
                  return (
                    <tr key={r.country} className="border-t border-line text-ink-0">
                      <th scope="row" className="px-4 py-3 font-semibold">{countryName(r.country)}</th>
                      <td className="px-4 py-3 tabular-nums">{r.cinemas ? fmt(r.cinemas) : NONE}</td>
                      <td className="px-4 py-3">{r.rated ?? NONE}</td>
                      <td className="px-4 py-3 tabular-nums">{home ? [home.service, fmt(home.date)].filter(Boolean).join(", ") : NONE}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {children && <div className="min-w-0">{children}</div>}
      </div>
    </section>
  );
}

const NONE = <span className="text-ink-500">Not listed</span>;
