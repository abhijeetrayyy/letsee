import { cache } from "react";
import { notFound } from "next/navigation";
import Link from "@components/ui/AppLink";
import { createClient } from "@/utils/supabase/server";
import { getAuthUserId } from "@/utils/apiAuth";
import { getPosterUrl } from "@/utils/imageUrl";
import Avatar from "@components/ui/Avatar";
import Comments from "@components/social/Comments";
import ReplyInRoom from "@components/rooms/ReplyInRoom";
import LikeButton from "@components/reactions/LikeButton";
import { slugify } from "@/utils/urls";
import JsonLd from "@components/seo/JsonLd";
import { reviewLd, breadcrumbLd } from "@/utils/structuredData";
import { AlsoOn, TakeFilm, TakeStanding, TakeTitle, WhatYouThought } from "./TakeParts";
import { parseRouteId, reviewPath, titlePath, profilePath } from "@/utils/urls";
import { publishedReviewText } from "@/utils/publishedReviews";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * ── This page stays rendered per request, and that is the correct call ─────
 *
 * It is in the sitemap, so it is crawled, and a cached render would be much
 * cheaper. It is deliberately not cached anyway, because what this page shows
 * genuinely depends on who is asking: the author sees their own review before
 * the visibility gate below runs, and a follower sees a followers-only review
 * that a stranger must not. ISR caches per URL, not per viewer — so the first
 * render to land in the cache would be served to everyone who asked next. The
 * author opening their own followers-only review would publish it.
 *
 * There is a version of this page that is cacheable: render the public case
 * statically and move the owner/follower case to a client fetch. That is a
 * real change to how the page is built and it is not worth making blind. So
 * the cost work here is the cost work that does not touch the gate — halving
 * the number of round trips each render pays for, below.
 *
 * ── What the halving is ───────────────────────────────────────────────────
 * `generateMetadata` and the component are separate invocations, and the note
 * above `generateMetadata` says "the request is deduped anyway". That is true
 * of `fetch`. supabase-js is not `fetch`, and nothing was deduping it: the
 * review row and the author row were each read twice per render, for four
 * round trips where two would do. React's `cache()` is what actually makes
 * that comment true.
 *
 * The columns are the union of what both callers wanted — the component's set
 * is a superset of the metadata's in both cases, so nothing extra is read.
 */
const getReviewAndAuthor = cache(async (reviewId: number) => {
  const supabase = await createClient();

  const { data: row } = await supabase
    .from("watched_items")
    .select("id, user_id, item_id, item_type, item_name, image_url, public_review_text, watched_at")
    .eq("id", reviewId)
    .maybeSingle();

  if (!row) return { review: null, author: null };

  // The words come from the published take, never the copy on this row
  // (utils/publishedReviews.ts): no take on the shelf, no review.
  const [{ data: author }, published] = await Promise.all([
    supabase.from("users").select("id, username, avatar_url, visibility, profile_show_public_reviews, profile_show_diary").eq("id", row.user_id).maybeSingle(),
    publishedReviewText(supabase, row.user_id, [row]),
  ]);
  const review = {
    ...row,
    public_review_text: published.get(`${row.item_type}:${row.item_id}`) ?? null,
    // The words are posted; the day is the diary's.
    watched_at: author?.profile_show_diary === false ? null : row.watched_at,
  };

  return { review, author };
});


function formatDate(iso: string | null): string {
  if (!iso) return "";
  try {
    // "Sun 1 Nov 2026"
    return new Date(iso)
      .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
      .replace(/,/g, "");
  } catch {
    return "";
  }
}

/** A line is set big; an essay is set to be read. */
function quoteSize(text: string): string {
  if (text.length <= 160) return "text-4xl leading-tight md:text-5xl md:leading-tight";
  if (text.length <= 420) return "text-3xl leading-tight";
  return "text-xl leading-relaxed";
}

/**
 * Open Graph metadata, so a shared review renders as the review.
 *
 * Without this a pasted link previews as the generic site card, which makes
 * sharing someone's writing look like sharing a homepage — the single cheapest
 * thing standing between a good review and an audience.
 *
 * Deliberately re-queries rather than sharing state with the page: Next runs
 * generateMetadata and the component as separate invocations, and the request
 * is deduped anyway.
 *
 * Only ever built from a review that is already public. A followers-only or
 * hidden review 404s in the component, and its metadata falls back to a title
 * that reveals nothing.
 */
export async function generateMetadata({ params }: RouteParams) {
  /**
   * `index: false` on the fallback, matching the profile and list pages.
   * Everything that lands here — a review that does not exist, one whose author
   * is private, one with the public text removed — is a page with nothing on it
   * that a stranger may read. Without this it was indexable under the generic
   * title "Review", which is a thin page inviting a crawler in.
   */
  const fallback = { title: "Review", robots: { index: false, follow: false } };
  const reviewId = Number(parseRouteId((await params).id));
  if (!Number.isInteger(reviewId)) return fallback;

  try {
    const { review, author } = await getReviewAndAuthor(reviewId);

    if (!review?.public_review_text) return fallback;

    // Metadata is rendered before the component's own gate runs and is served
    // to crawlers with no session, so it must only ever describe a review a
    // stranger is allowed to read.
    const isPublic =
      String(author?.visibility ?? "public").toLowerCase().trim() === "public" &&
      author?.profile_show_public_reviews !== false;
    if (!author?.username || !isPublic) return fallback;

    const title = `@${author.username} on ${review.item_name || "a film"}`;
    const description = review.public_review_text.slice(0, 200);
    const image = review.image_url ? getPosterUrl(review.image_url, "w500") : undefined;

    return {
      title,
      description,
      // No canonical here meant this page had none at all. It is also why the
      // /app title and description live on the page rather than the layout —
      // `alternates` is inherited, so a layout-level canonical would have
      // pointed this review at the app home.
      alternates: { canonical: reviewPath(reviewId, review.item_name) },
      openGraph: {
        url: reviewPath(reviewId, review.item_name),
        title,
        description,
        type: "article",
        ...(image ? { images: [{ url: image }] } : {}),
      },
      twitter: {
        card: image ? "summary_large_image" : "summary",
        title,
        description,
        ...(image ? { images: [image] } : {}),
      },
    };
  } catch {
    return fallback;
  }
}

/**
 * Permalink for a single public review — the thing you can actually reply to.
 *
 * Required, not cosmetic: comments already support item_type='review' in the
 * API and the notify_comment_reply trigger already resolves the review owner,
 * but without this page the resulting notification linked to a 404.
 */
export default async function ReviewPage({ params }: RouteParams) {
  const reviewId = Number(parseRouteId((await params).id));
  if (!Number.isInteger(reviewId)) notFound();

  const supabase = await createClient();

  // The viewer lookup and the review itself have nothing to say to each other
  // until both have arrived, so they are asked for at the same time rather
  // than one after the other. `getReviewAndAuthor` is the same call
  // `generateMetadata` already made this request, so it costs nothing here.
  const [viewerId, { review, author }] = await Promise.all([
    // From the token, not a round trip to the auth server.
    getAuthUserId(),
    getReviewAndAuthor(reviewId),
  ]);

  if (!review?.public_review_text) notFound();
  if (!author?.username) notFound();

  // Respect the author's visibility and their "show public reviews" toggle.
  const isOwner = viewerId === review.user_id;
  if (!isOwner) {
    if (author.profile_show_public_reviews === false) notFound();

    const visibility = String(author.visibility ?? "public").toLowerCase();
    if (visibility === "private") notFound();
    if (visibility === "followers") {
      if (!viewerId) notFound();
      const { data: follow } = await supabase
        .from("user_connections")
        .select("id")
        .eq("follower_id", viewerId)
        .eq("followed_id", review.user_id)
        .maybeSingle();
      if (!follow) notFound();
    }
  }

  const detailHref = titlePath(review.item_type, review.item_id, review.item_name);
  const title = {
    itemId: String(review.item_id),
    itemType: review.item_type === "tv" ? ("tv" as const) : ("movie" as const),
    itemName: (review.item_name as string | null) ?? "a title",
    imageUrl: (review.image_url as string | null) ?? null,
  };
  const writer = { id: author.id as string, username: author.username as string, avatarUrl: (author.avatar_url as string | null) ?? null };

  return (
    <>
      {/*
        A review is the one page here that can earn a rich result of its own —
        the author, the rating and the film it is about are all facts the page
        already shows. It only reaches this point when the review is public and
        the author's visibility allows it, so the graph never asserts anything a
        visitor cannot already read.
      */}
      <JsonLd
        data={[
          reviewLd({
            body: review.public_review_text as string,
            authorName: author.username as string,
            authorUrl: profilePath(author.username as string),
            datePublished: review.watched_at as string | null,
            itemName: (review.item_name as string) ?? "",
            itemType: review.item_type === "tv" ? "tv" : "movie",
            itemId: review.item_id as string,
            itemImage: review.image_url as string | null,
            url: reviewPath(review.id, review.item_name),
          }),
          breadcrumbLd([
            { name: (review.item_name as string) ?? "Title", path: detailHref },
            { name: `Review by ${author.username}`, path: reviewPath(review.id, review.item_name) },
          ]),
        ]}
      />
      <article className="w-full pb-28 md:pb-16">
        {/* The film, and whose words these are. */}
        <header data-theme="dark" data-film-top className="relative isolate overflow-hidden bg-page">
          <TakeFilm title={title} />
          <div className="relative mx-auto flex h-58 w-full max-w-app items-end px-4 pb-5 md:h-88 md:px-gutter md:pb-10">
            <div className="flex min-w-0 items-center gap-3.5 md:gap-5">
              <Link href={profilePath(writer.username)} tabIndex={-1} aria-hidden className="shrink-0 rounded-full ring-3 ring-page">
                <Avatar src={writer.avatarUrl} name={writer.username} size={56} />
              </Link>
              <div className="min-w-0">
                <h1 className="truncate font-sans text-2xl font-semibold leading-tight tracking-normal text-ink-0 md:text-3xl">
                  <Link href={profilePath(writer.username)} className="hover:underline hover:decoration-line-input hover:underline-offset-4">
                    {writer.username}
                  </Link>
                  <span className="sr-only"> on {title.itemName}</span>
                </h1>
                <TakeStanding title={title} author={writer} />
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto grid w-full max-w-app gap-x-16 gap-y-7 px-4 pt-7 md:gap-y-9 md:px-gutter md:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:grid-rows-[auto_1fr]">
          <div className="flex min-w-0 max-w-read flex-col gap-7">
            <figure className="flex flex-col gap-3.5">
              <span aria-hidden className="h-8.5 font-display text-7xl leading-none text-accent">
                &ldquo;
              </span>
              <blockquote className={`whitespace-pre-wrap font-display tracking-tight text-ink-0 text-pretty ${quoteSize(review.public_review_text)}`}>{review.public_review_text}</blockquote>
              <figcaption className="flex items-center justify-between gap-3 font-mono text-xs uppercase tracking-wider text-ink-500">
                <span>{formatDate(review.watched_at)}</span>
                <LikeButton targetType="review" targetId={review.id} />
              </figcaption>
            </figure>
            <ReplyInRoom authorId={writer.id} author={writer.username} quote={review.public_review_text} title={review.item_name} take={review.id} />
          </div>
          {/* Under the words on a phone, beside them on a computer. */}
          <div className="flex min-w-0 max-w-read flex-col gap-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <TakeTitle title={title} />
            <WhatYouThought title={title} author={writer} />
          </div>
          <div className="flex min-w-0 max-w-read flex-col gap-7 md:gap-9">
            <AlsoOn title={title} author={writer} />
            {/* Replies everyone can read; an answer to one person goes in your room with them. */}
            <section className="border-t border-line pt-7">
              <Comments itemId={String(review.id)} itemType="review" />
            </section>
          </div>
        </div>
      </article>
    </>
  );
}
