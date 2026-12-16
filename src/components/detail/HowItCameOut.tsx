"use client";

import { useMemo } from "react";
import { useCountry } from "@/app/contextAPI/countryContext";
import { useMounted } from "@/hooks/useMounted";
import { countryTable, releaseStory } from "@/utils/title/releaseStory";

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
const fmt = (iso: string, withYear = true) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, withYear ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
};

/**
 * How it came out (Main board): the release story — premiere, cinemas, home,
 * a return to cinemas — and a country table led by yours, from the
 * `release_dates` already on the page. The facts that used to sit in Details
 * (studio, language, links) follow as `children`.
 */
export default function HowItCameOut({ releaseDates, children }: { releaseDates: RawCountry[]; children?: React.ReactNode }) {
  const { country } = useCountry();
  const story = useMemo(() => releaseStory(releaseDates), [releaseDates]);
  const table = useMemo(() => countryTable(releaseDates, country), [releaseDates, country]);
  // Dates and country names are written in the reader's locale, which the
  // server doesn't know: the story and table render after mount.
  const mounted = useMounted();
  if (story.length === 0 && !children) return null;

  return (
    <section id="release" aria-labelledby="release-h" className="scroll-mt-24">
      <h2 id="release-h" className="mb-4 font-display text-2xl text-ink-0 sm:text-3xl">
        How it came out
      </h2>
      {mounted && story.length > 0 && (
        <ol tabIndex={0} aria-label="How it came out, step by step" className="no-scrollbar -mx-4 mb-6 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4">
          {story.map((e) => (
            <li key={e.key} className="w-56 shrink-0 rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:w-auto">
              <time dateTime={e.date} className="font-mono text-xs uppercase tracking-wide text-ink-500">
                {fmt(e.date)}
              </time>
              <strong className="mt-1 block text-base font-medium text-ink-0">{e.label}</strong>
              <span className="mt-0.5 block text-sm text-ink-400">{e.note ?? e.where.map(countryName).join(", ")}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="grid gap-6 lg:grid-cols-5">
        {mounted && table.length > 0 && story.length > 0 && (
          <div tabIndex={0} role="region" aria-label="Release dates by country" className="overflow-x-auto rounded-card ring-1 ring-inset ring-line lg:col-span-3">
            <table className="w-full min-w-96 text-left text-sm">
              <thead className="bg-raised font-mono text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Country</th>
                  <th scope="col" className="px-4 py-3 font-medium">In cinemas</th>
                  <th scope="col" className="px-4 py-3 font-medium">Rated</th>
                  <th scope="col" className="px-4 py-3 font-medium">At home</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.country} className="border-t border-line">
                    <th scope="row" className="px-4 py-3 font-medium text-ink-0">{countryName(r.country)}</th>
                    <td className="px-4 py-3 tabular-nums text-ink-300">{r.cinemas ? fmt(r.cinemas) : "Not listed"}</td>
                    <td className="px-4 py-3 text-ink-300">{r.rated ?? "Not listed"}</td>
                    <td className="px-4 py-3 tabular-nums text-ink-300">{r.home ? fmt(r.home) : "Not listed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {children && <div className={table.length > 0 && story.length > 0 ? "lg:col-span-2" : "lg:col-span-5"}>{children}</div>}
      </div>
    </section>
  );
}
