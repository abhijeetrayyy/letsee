"use client";

import { useMemo, useState } from "react";
import { ExternalLink, EyeOff } from "lucide-react";
import { formatLongDate, parseTmdbDate, toIso, type ParsedDate } from "@/utils/person/dates";

/**
 * What TMDB's own readers wrote, riding the append this page already makes.
 *
 * Worth being straight about the coverage, because it decides how this is
 * built. Measured over 95 films and 78 series:
 *
 *   film   74% carry at least one review, 62% carry three or more
 *   series 40% carry one, 21% carry three
 *
 * and the average hides who is missing. By original language the film figure is
 * 89% English, 81% Korean, 55% Tamil, 50% Hindi, 35% Malayalam; among titles
 * under 500 votes it collapses to 21% for film and 12% for TV. So this is a
 * section that is often simply absent, and the component is built around that
 * rather than apologising for it — no heading, no empty state, no placeholder.
 * It renders or it doesn't exist.
 *
 * Three deliberate restraints:
 *
 *   1. **A plain ruled list** (Main board): the score in mono, a line of what
 *      they said, who and when. The people here get white cards and the serif
 *      beside it (takes/TakesSection), and this must not read as their equal. A
 *      stranger on another site is reference material; the people here are the
 *      point.
 *   2. **No avatars**, though 53% of reviews carry one. A row of faces beside
 *      TMDB usernames would sit inches from Friends Who Watched and read as if
 *      these were members.
 *   3. **Nothing is linkified.** 11% of review bodies contain a URL and 14 in
 *      319 are "read my full review at …". Turning a stranger's text into
 *      outbound links from a young community's pages is a spam channel, so URLs
 *      stay as the inert text they are.
 */

export type TmdbReview = {
  id?: string;
  author?: string;
  author_details?: {
    name?: string | null;
    username?: string | null;
    rating?: number | null;
    avatar_path?: string | null;
  } | null;
  content?: string | null;
  created_at?: string | null;
  url?: string | null;
};

type PreparedReview = {
  id: string;
  author: string;
  /** TMDB's 1–10 scale, in half steps. Present on 89% of reviews sampled. */
  rating: number | null;
  date: string | null;
  dateIso: string | null;
  body: string;
  excerpt: string;
  needsExpanding: boolean;
  spoiler: boolean;
  url: string | null;
};

/** Median review runs 843 characters and the 90th percentile 3,126, so a row
 *  shows about a sentence and opens to the rest. */
const EXCERPT_CHARS = 160;
/** A sentence shorter than this ("Wow.") says too little to stop at. */
const SENTENCE_MIN = 40;

/** Reviews of one and twelve characters exist. The tenth percentile is 205, so
 *  this discards junk without reaching anything anyone wrote on purpose. */
const MIN_CHARS = 40;

/**
 * TMDB stores review bodies as loose markdown with the occasional raw tag —
 * measured across 637 bodies: 84 use `**`, 31 use `_italics_`, 17 contain HTML.
 * Rendered as text those markers show up as literal asterisks; rendered as HTML
 * they are a stranger's markup inside our page. So it is neither: the markers
 * come off and what is left is text.
 */
function plainText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    // A markdown link keeps its words and loses its destination — see the note
    // above about not creating outbound links.
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)([\s\S]+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_](\S[^*_\n]*?)[*_](?=$|[\s.,;:!?)])/gm, "$1$2")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function excerptOf(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= EXCERPT_CHARS) return flat;
  const slice = flat.slice(0, EXCERPT_CHARS);
  // Whole sentences when they fit: a finished thought reads better than a cut one.
  const stops = [...slice.matchAll(/[.!?…]["'”’)]?(?=\s)/g)].map((m) => m.index + m[0].length).filter((at) => at >= SENTENCE_MIN);
  if (stops.length > 0) return slice.slice(0, stops[stops.length - 1]);
  const lastSpace = slice.lastIndexOf(" ");
  // Cut at a word, unless the last word is so long that doing so would throw
  // away most of the excerpt.
  const cut = lastSpace > EXCERPT_CHARS * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s.,;:!?—-]+$/, "")}…`;
}

/**
 * 6% of reviews announce spoilers, usually in capitals in the first line. The
 * two errors here are not equal: a false positive costs a click, a false
 * negative costs somebody the ending of a film they were about to watch. So
 * this leans towards hiding, and only steps back for the phrasings that mean
 * the opposite.
 */
function mentionsSpoilers(text: string): boolean {
  if (!/spoiler/i.test(text)) return false;
  return !/\b(no|non|without|zero|free of)[\s-]?spoilers?\b|spoiler[\s-]?free/i.test(text);
}

/** "Feb 2024": the month is as close as anyone needs. */
const monthYear = (p: ParsedDate) => `${formatLongDate(p).split(" ")[1].slice(0, 3)} ${p.y}`;

function formatRating(rating: number): string {
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1);
}

/**
 * Some TMDB accounts are named after the address that opened them — the newest
 * review of *Demon Slayer: Infinity Castle* is signed with a full gmail
 * address. TMDB publishes it; that is not a reason for this page to republish
 * it to a different audience and hand it to every scraper that reads us. The
 * part before the @ is what they meant as a name anyway.
 */
function displayName(author: string): string {
  const local = author.match(/^([^@\s]+)@[^@\s]+\.[a-z]{2,}$/i);
  return local ? local[1] : author;
}

export function prepareReviews(reviews: TmdbReview[], max: number): PreparedReview[] {
  const prepared: PreparedReview[] = [];

  reviews.forEach((review, index) => {
    const body = plainText(typeof review.content === "string" ? review.content : "");
    if (body.length < MIN_CHARS) return;

    const author =
      review.author_details?.name?.trim() ||
      review.author_details?.username?.trim() ||
      review.author?.trim() ||
      "";
    if (!author) return;

    const rawRating = review.author_details?.rating;
    const parsedDate = parseTmdbDate(review.created_at);
    const excerpt = excerptOf(body);

    prepared.push({
      id: review.id || `${author}-${index}`,
      author: displayName(author),
      rating: typeof rawRating === "number" && rawRating > 0 ? rawRating : null,
      date: parsedDate ? monthYear(parsedDate) : null,
      dateIso: parsedDate ? toIso(parsedDate) : null,
      body,
      excerpt,
      // The margin stops a toggle appearing to reveal one more word.
      needsExpanding: body.length > excerpt.length + 20,
      spoiler: mentionsSpoilers(body),
      // Pinned to the one host it is allowed to be. This is the only outbound
      // link the section renders, it is labelled "on TMDB", and a field on a
      // payload is not a good enough reason to let it point anywhere else.
      url:
        typeof review.url === "string" && review.url.startsWith("https://www.themoviedb.org/")
          ? review.url
          : null,
    });
  });

  // Newest first, explicitly. TMDB's own order is by insertion and puts a 2017
  // review of a 2008 film at the top, which reads as the page being stale.
  prepared.sort((a, b) => (b.dateIso ?? "").localeCompare(a.dateIso ?? ""));
  return prepared.slice(0, max);
}

/** Eight and up reads green, as a score worth noticing; the rest stay quiet. */
const HIGH = 8;

function ReviewRow({ review }: { review: PreparedReview }) {
  const [open, setOpen] = useState(false);
  const concealed = review.spoiler && !open;
  const canToggle = review.spoiler || review.needsExpanding;

  return (
    <li className="flex gap-4 border-b border-line py-4">
      <span className={`w-11 shrink-0 font-mono text-lg leading-snug tabular-nums ${review.rating != null && review.rating >= HIGH ? "text-accent" : "text-ink-400"}`}>
        {review.rating != null && (
          <>
            {formatRating(review.rating)}
            {/* TMDB's own 1–10 scale: a stranger's score on another site is not our stars. */}
            <span className="sr-only"> out of 10</span>
          </>
        )}
      </span>
      <article className="min-w-0 flex-1">
        {concealed ? (
          <p className="flex items-center gap-1.5 text-base text-ink-500">
            <EyeOff className="size-4 shrink-0" aria-hidden />
            Mentions spoilers
          </p>
        ) : (
          <p className={`text-base leading-snug text-ink-0 ${open ? "whitespace-pre-line leading-relaxed" : ""}`}>{open ? review.body : `“${review.excerpt}”`}</p>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-500">
          <span>{review.author}</span>
          {review.date && review.dateIso && (
            <>
              <span aria-hidden>·</span>
              <time dateTime={review.dateIso}>{review.date}</time>
            </>
          )}
          {canToggle && (
            <>
              <span aria-hidden>·</span>
              <button
                type="button"
                onClick={() => setOpen((wasOpen) => !wasOpen)}
                aria-expanded={open}
                aria-label={`${open ? "Show less" : review.spoiler ? "Show anyway" : "Read it all"}: ${review.author}`}
                className="-my-3 py-3 font-medium text-ink-300 underline decoration-line-input underline-offset-4 transition-colors hover:text-ink-0"
              >
                {open ? "Show less" : review.spoiler ? "Show anyway" : "Read it all"}
              </button>
            </>
          )}
          {/* Attribution, and only once the whole thing is on screen: these are
              somebody's words reproduced in full, and the line back to where
              they wrote them belongs with them. */}
          {open && review.url && (
            <a href={review.url} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-1 transition-colors hover:text-ink-0">
              on TMDB
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </p>
      </article>
    </li>
  );
}

export default function TmdbReviews({
  reviews = [],
  initialCount = 3,
  max = 12,
  className = "",
}: {
  reviews?: TmdbReview[];
  /** Three rows is a section; eight is a page about somebody else's opinions. */
  initialCount?: number;
  /** A hard ceiling on what a single title can add to the DOM. The busiest
   *  title measured carried 16 reviews and the average with any at all was 8. */
  max?: number;
  className?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  // Stripping markdown from sixteen bodies is not expensive, but it is pure and
  // it would otherwise run again every time somebody opened a card.
  const prepared = useMemo(() => prepareReviews(reviews, max), [reviews, max]);
  if (prepared.length === 0) return null;

  const visible = showAll ? prepared : prepared.slice(0, initialCount);
  const remaining = prepared.length - visible.length;

  return (
    <div className={className}>
      <ul className="border-t border-line">
        {visible.map((review) => (
          <ReviewRow key={review.id} review={review} />
        ))}
      </ul>

      {remaining > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline"
        >
          Show {remaining} more
        </button>
      )}
    </div>
  );
}
