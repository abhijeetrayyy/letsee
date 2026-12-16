"use client";

import { TrendingUp } from "lucide-react";
import type { Reason } from "@/utils/title/forYou";

/**
 * "Why this one, for you" (Main, FilmPhone, Series boards): up to four
 * reasons, each from your own diary and marks, each pointing at the section
 * it's about. Computed by the page from data it already has; absent when
 * there's no real reason, never padded with a generic one.
 */
export default function WhyForYou({ reasons, heading }: { reasons: Reason[]; heading: string }) {
  if (reasons.length === 0) return null;
  return (
    <section id="for-you" aria-labelledby="for-you-h" className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="for-you-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
          {heading}
        </h2>
        <span className="font-mono text-xs uppercase tracking-wide text-ink-500">From your diary and marks</span>
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
        {reasons.slice(0, 4).map((r) => (
          <li key={r.key} className="w-72 shrink-0 snap-start sm:w-auto">
            <a
              href={`#${r.anchor}`}
              className="flex h-full min-h-11 items-start gap-3 rounded-card bg-raised p-3 ring-1 ring-inset ring-line transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {r.image.path ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={`https://image.tmdb.org/t/p/w185${r.image.path}`}
                  alt=""
                  loading="lazy"
                  className={`shrink-0 bg-raised-2 object-cover ${r.image.kind === "profile" ? "size-14 rounded-full" : "h-18 w-12 rounded-media"}`}
                />
              ) : (
                <span aria-hidden className="flex h-18 w-12 shrink-0 items-center justify-center rounded-media bg-action/15 text-ink-0">
                  <TrendingUp className="size-5" />
                </span>
              )}
              <span className="min-w-0">
                <strong className="block text-base font-medium leading-snug text-ink-0">{r.title}</strong>
                <span className="mt-1 block text-sm leading-snug text-ink-400">{r.body}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
