"use client";

import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import type { TitleBrief } from "@/app/api/title-brief/route";
import { stillUrl } from "@components/search/v2/browseData";
import type { RoomPerson } from "@/lib/db/rooms";
import { inviteUrl } from "@/lib/people/invite";
import { names, whenWatched, type WeekGroup } from "@/lib/people/home";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { useWide } from "./useClock";

/**
 * The pieces of Home (docs/design/PAGES.md §1). Each renders only with
 * something real behind it; the page decides which appear and in what order.
 */

/** Dark on paper: the one button on a card (Home board). The green one belongs to the film at the top. */
export const darkPill = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-inverse px-4.5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2 disabled:opacity-60";
export const outlinePill = "btn-secondary min-h-11 px-4.5 text-sm disabled:opacity-60";
/** A white card on paper. */
export const card = "rounded-card border border-line bg-raised";

/* ── The film at the top ────────────────────────────────────────────────── */

/**
 * The top of Home (Home, HomePhone and HomeMorning boards): one film. On a
 * computer its still fills the right of the window and fades into the dark
 * behind the words, up under the bar; on a phone it is a rounded card with
 * the still across its top. Faces and a line in mono say who and when.
 *
 * The still comes from `/api/title-brief`. Until it arrives the band is
 * simply dark, so nothing moves; a title TMDB has no still for is lit by its
 * own poster, blurred (SYSTEM.md §1.5).
 */
export function Hero({
  labelledBy,
  still,
  poster,
  faces,
  eyebrow,
  phoneEyebrow,
  title,
  corner,
  children,
}: {
  labelledBy: string;
  still: TitleBrief | null | undefined;
  poster: string;
  faces: { username: string; avatarUrl: string | null }[];
  eyebrow: React.ReactNode;
  /** On a phone the bar already says the day and the time. */
  phoneEyebrow: string;
  title: React.ReactNode;
  /** Bottom right, on wide screens: your people and this film. */
  corner?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const wide = useWide();
  const backdrop = still?.backdrop ?? null;
  return (
    <section
      aria-labelledby={labelledBy}
      data-theme="dark"
      data-film-top={wide || undefined}
      className="relative isolate mx-4 mt-1 overflow-hidden rounded-card bg-page text-ink-200 md:mx-0 md:mt-0 md:rounded-none"
    >
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-43 overflow-hidden md:left-auto md:h-full md:w-7/10">
        {backdrop ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={stillUrl(backdrop, "w1280")}
            srcSet={`${stillUrl(backdrop, "w780")} 780w, ${stillUrl(backdrop, "w1280")} 1280w`}
            sizes="(min-width: 48rem) 70vw, 100vw"
            alt=""
            decoding="async"
            fetchPriority="high"
            className="img-fade h-full w-full object-cover object-[55%_35%]"
          />
        ) : still === undefined ? null : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt="" decoding="async" className="h-full w-full scale-125 object-cover opacity-70 blur-3xl" />
        )}
      </div>
      {/* Phone: dark from the still's foot. Wide: dark from the left, and along the foot. */}
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-43.5 bg-linear-to-t from-page from-2% via-page/20 via-55% to-page/35 md:hidden" />
      <div aria-hidden className="absolute inset-0 -z-10 hidden bg-linear-to-r from-page from-45% via-page/84 via-70% to-page/30 to-100% md:block lg:from-32% lg:via-46% lg:to-transparent lg:to-85%" />
      <div aria-hidden className="absolute inset-0 -z-10 hidden bg-linear-to-t from-page to-transparent to-28% md:block" />

      <div className="relative mx-auto max-w-app md:px-gutter">
        <div className="flex max-w-read flex-col gap-3 px-4 pb-4 pt-36 md:gap-5.5 md:px-0 md:pb-16 md:pt-14">
          <div className="absolute left-4 top-3.5 flex items-center gap-3 md:static md:gap-3.5">
            {faces.length > 0 && <Faces people={faces} size={wide ? 40 : 32} />}
            <p className="font-mono text-xs uppercase tracking-widest text-ink-0 max-md:rounded-full max-md:bg-page/75 max-md:px-2.5 max-md:py-1 md:text-ink-400">
              <span className="md:hidden">{phoneEyebrow}</span>
              <span className="max-md:hidden">{eyebrow}</span>
            </p>
          </div>
          <h2 id={labelledBy} className="text-2xl leading-[1.12] text-ink-0 sm:text-3xl md:text-4xl md:leading-[1.08] lg:text-5xl lg:leading-[1.06]">
            {title}
          </h2>
          {children}
        </div>
        {corner}
      </div>
    </section>
  );
}

/** The hero's buttons: one green, one outline, and a quiet third. Full width and stacked on a phone. */
export const heroPrimary = "btn-primary min-h-12.5 px-6 text-base max-md:w-full";
export const heroSecondary = "btn-secondary min-h-11 bg-raised/60 px-5.5 text-sm md:min-h-12.5 md:text-base";
export const heroQuiet =
  "inline-flex min-h-11 items-center justify-center rounded-full px-2 text-sm text-ink-400 underline-offset-4 transition-colors hover:text-ink-0 hover:underline max-md:underline md:min-h-12.5 md:text-base";

/* ── A stub on paper ────────────────────────────────────────────────────── */

/**
 * A ticket lying on the page (Home board, "Your people this week"): what
 * happened on the left, and past a dashed perforation notched at both ends,
 * the poster with the date and the place.
 */
export function PaperStub({ children, poster, lines }: { children: React.ReactNode; poster: string; lines: React.ReactNode }) {
  const notch = "absolute size-5 -translate-x-1/2 rounded-full border border-line bg-page";
  return (
    <span className={`relative flex h-full overflow-hidden ${card} md:min-h-42`}>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-3.5 md:gap-2 md:px-4.5 md:py-4">{children}</span>
      <span aria-hidden className="relative my-3.5 w-0 shrink-0 border-l-2 border-dashed border-line-strong">
        <span className={`${notch} -top-6`} />
        <span className={`${notch} -bottom-6`} />
      </span>
      <span className="flex w-25 shrink-0 flex-col justify-between gap-2.5 px-3 py-3.5 md:w-32.5 md:p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={poster} alt="" loading="lazy" className="aspect-2/3 w-12 rounded-media bg-hover object-cover md:w-14" />
        <span className="font-mono text-xs uppercase leading-normal tracking-wide text-ink-500">{lines}</span>
      </span>
    </span>
  );
}

/* ── A poster in a row ──────────────────────────────────────────────────── */

/**
 * A film to choose from (Home board, "Something new to watch"): why it's
 * here in green mono above, the poster, its name with the year, and a line.
 * Your mark sits on the poster, as on every card (ds/QuickMarks).
 */
export function PosterTile({
  title,
  reason,
  line,
  year,
}: {
  title: { itemId: string; itemType: "movie" | "tv"; itemName: string; posterPath: string | null };
  reason?: string;
  line?: string;
  year?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {reason && <span className="truncate font-mono text-xs uppercase tracking-wide text-accent">{reason}</span>}
      <span className="relative">
        <Link href={titlePath(title.itemType, title.itemId, title.itemName)} data-nav-title={title.itemName} className="group flex flex-col gap-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(title.posterPath, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover transition-opacity group-hover:opacity-90" />
          <strong className="line-clamp-2 text-sm font-semibold leading-snug text-ink-0">
            {title.itemName}
            {year && <span className="font-normal text-ink-500"> {year}</span>}
          </strong>
          {line && <span className="text-sm leading-tight text-ink-500">{line}</span>}
        </Link>
        <QuickMarkButton title={{ itemId: title.itemId, itemType: title.itemType, itemName: title.itemName, imageUrl: title.posterPath }} className="absolute right-1.5 top-1.5" />
      </span>
    </div>
  );
}

/* ── Inviting someone ───────────────────────────────────────────────────── */

/**
 * Invite by link: the system share sheet where there is one, the clipboard
 * otherwise. The link is your invited door (`/invite?from=you`), which opens
 * straight into your room once they join.
 */
export async function inviteSomeone(username: string | null | undefined) {
  const url = username ? inviteUrl(username) : `${window.location.origin}/signup`;
  const text = `I keep the films I watch on letsee${username ? ` (I'm ${username})` : ""}. Come and watch with me.`;
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "letsee", text, url });
      return;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast.success("Invite copied. Paste it to them anywhere.");
  } catch {
    toast.error(`Couldn't copy. The link is ${url}`);
  }
}
