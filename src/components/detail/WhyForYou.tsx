"use client";

import { Check } from "lucide-react";
import type { Reason } from "@/utils/title/forYou";

/** A reason as the page shows it: a tick when it's something you've seen, a number where there's no picture. */
export type ShownReason = Reason & { seen?: boolean; badge?: string };

/** One card takes half the row rather than all of it; two to four share it. */
const COLUMNS = ["", "md:grid-cols-2", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-2 lg:grid-cols-4"];

/**
 * "Why this one, for you" (Main, FilmPhone, Series boards): up to four
 * reasons, each pointing at the section it's about, in one row — a swipeable
 * one on a phone. Computed by the page from data it already has; absent when
 * there's no real reason, never padded with a generic one.
 *
 * `personal` is whether any of it is about you: the small line saying so is
 * only there when it's true.
 */
export default function WhyForYou({ reasons, heading, personal, className = "" }: { reasons: ShownReason[]; heading: string; personal: boolean; className?: string }) {
  if (reasons.length === 0) return null;
  const shown = reasons.slice(0, 4);
  return (
    <section id="for-you" aria-labelledby="for-you-h" className={`scroll-mt-24 ${className}`}>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 md:mb-5">
        <h2 id="for-you-h" className="font-display text-2xl text-ink-0 md:text-3xl">
          {heading}
        </h2>
        {personal && <span className="hidden font-mono text-xs uppercase tracking-wide text-ink-500 md:inline">From your diary and marks</span>}
      </div>
      <ul className={`no-scrollbar -mx-gutter flex snap-x scroll-px-4 gap-3 overflow-x-auto px-gutter pb-1 md:mx-0 md:grid md:gap-4 md:overflow-visible md:px-0 ${COLUMNS[shown.length]}`}>
        {shown.map((r) => (
          <li key={r.key} className={`shrink-0 snap-start md:w-auto ${shown.length === 1 ? "w-full" : "w-68"}`}>
            <a
              href={`#${r.anchor}`}
              className="flex h-full min-h-11 items-start gap-3.5 rounded-card bg-raised p-3 ring-1 ring-inset ring-line transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:p-3.5"
            >
              {r.image.path ? (
                <span className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://image.tmdb.org/t/p/${r.image.kind === "profile" ? "w185" : "w154"}${r.image.path}`}
                    alt=""
                    loading="lazy"
                    className={`bg-raised-2 object-cover ${r.image.kind === "profile" ? "size-12 rounded-full md:size-14.5" : "h-18 w-12 rounded-media md:h-21.75 md:w-14.5"}`}
                  />
                  {r.seen && (
                    <span aria-hidden className="absolute -bottom-1.5 -right-1.5 grid size-5.5 place-items-center rounded-full bg-action text-on-action ring-2 ring-raised">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </span>
              ) : (
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-control bg-shade-5 font-display text-3xl text-white md:size-14.5">
                  {r.badge}
                </span>
              )}
              <span className="min-w-0">
                <strong className="block text-pretty text-base font-semibold leading-snug text-ink-0">{r.title}</strong>
                <span className="mt-1 block text-pretty text-sm leading-normal text-ink-400">{r.body}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
