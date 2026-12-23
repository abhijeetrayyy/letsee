"use client";

import { usePathname } from "next/navigation";
import { hintForPath, usePendingNavigation, type NavHint } from "@/lib/nav/pendingNavigation";
import Avatar from "@components/ui/Avatar";
import SkeletonCard from "./SkeletonCard";

type Variant = "grid" | "title" | "detail" | "person" | "profile";

type RouteSkeletonProps = {
  /** `detail` is the old name for `title`. */
  variant?: Variant;
  label?: string;
  /** What the tap already showed. Left out, it's read from the tap that led here (a route's loading.tsx). */
  hint?: NavHint;
  /** Drawn over the page you're leaving (ui/PendingNavigation), not as the page. */
  overlay?: boolean;
};

/**
 * A band of film at the top: the bars lie on it (globals.css). As the page
 * itself it is the page's band; over another page it only speaks for the bars,
 * so the page underneath isn't moved.
 */
type Film = { "data-film-top": string } | { "data-film-nav": string };

/**
 * The shape of the page that's on its way, drawn the moment it's asked for.
 *
 * Each shape follows its page's real layout — a title's dark band and the
 * poster column beside it, a person's portrait, a profile's face beside their
 * four, Home, Find and People as their own pages draw them — at the same
 * widths and with the same radii, so the page arriving fills in where the eye
 * already is instead of replacing one picture with another. When the tap
 * showed a poster, face or name (lib/nav/pendingNavigation), they're here
 * already: the film you tapped is on screen from the first frame, and only
 * what wasn't on the card waits. Nothing pulses (SYSTEM.md §5).
 *
 * Used by the shell while a link's page loads (ui/PendingNavigation) and by the
 * routes' own loading.tsx, so one hands over to the other without a jump.
 */
export default function RouteSkeleton({ variant = "grid", label = "Loading page", hint, overlay = false }: RouteSkeletonProps) {
  const film: Film = overlay ? { "data-film-nav": "" } : { "data-film-top": "" };
  const pathname = usePathname();
  // Where it's going: drawn by the shell, the tap in flight from this page
  // says; drawn by a route's loading.tsx, this is the page.
  const going = usePendingNavigation(pathname)?.path ?? pathname ?? "";
  const known = hint ?? (pathname ? hintForPath(pathname) : undefined) ?? {};
  const name = known.title ? `Opening ${known.title}` : label;

  return (
    <div role="status" aria-busy="true" aria-label={name} className="min-h-[70vh] bg-page">
      {variant === "title" || variant === "detail" ? (
        <TitleShape hint={known} film={film} />
      ) : variant === "person" ? (
        <PersonShape hint={known} film={film} />
      ) : variant === "profile" ? (
        <ProfileShape hint={known} film={film} />
      ) : (
        <PageFor path={going} film={film} />
      )}
    </div>
  );
}

/** A block on its way. Every caller gives it its real radius. */
function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`bg-hover ${className}`} />;
}

/** A line of text on its way. */
function Line({ className = "" }: { className?: string }) {
  return <Bone className={`rounded-sm ${className}`} />;
}

/** The name from the card, set the way the page will set it; a bar when the card had none. */
function Name({ text, className, bone }: { text?: string; className: string; bone: string }) {
  return text ? <p aria-hidden className={`break-words ${className}`}>{text}</p> : <Line className={bone} />;
}

/** The pages that have no shape of their own, by where they are. */
function PageFor({ path, film }: { path: string; film: Film }) {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/app") return <HomeShape film={film} />;
  if (p === "/app/search" || p.startsWith("/app/search/")) return <FindShape />;
  if (p === "/app/play") return <PlayShape film={film} />;
  if (p === "/app/people/rooms") return <PeopleShape rooms />;
  if (p === "/app/people" || p === "/app/people/activity") return <PeopleShape rooms={false} />;
  return <PageShape />;
}

/** detail/PageNav: the row of in-page links under a hero. */
function PageNavShape({ links = 5 }: { links?: number }) {
  return (
    <div className="border-b border-line">
      <div className="mx-auto flex h-11 max-w-app items-center gap-6 overflow-hidden px-gutter">
        {Array.from({ length: links }, (_, i) => (
          <Line key={i} className="h-3.5 w-16 shrink-0" />
        ))}
      </div>
    </div>
  );
}

/** TitleHero (detail/TitleChrome), compact on a phone as the film and series pages use it, then the page under it. */
function TitleShape({ hint, film }: { hint: NavHint; film: Film }) {
  return (
    <>
      <div data-theme="dark" {...film} className="relative isolate bg-page text-ink-200">
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
          {hint.image && (
            // The poster from the card, blurred into the band the way a title
            // with no backdrop is lit. Already decoded: no request. Brighter
            // than the page's own fallback and with no extra shade on a phone:
            // there's no text to keep legible yet, and the film's colour is
            // most of what says which film is coming.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hint.image} alt="" className="h-full w-full scale-125 object-cover opacity-80" style={{ filter: "blur(48px) saturate(1.5)" }} />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-page via-page/60 to-transparent" />
          <div className="absolute inset-0 hidden bg-linear-to-r from-page via-page/60 to-transparent sm:block" />
        </div>
        <div className="relative mx-auto max-w-app px-gutter pb-8 pt-52 md:pb-16 md:pt-16">
          {/* detail/TitleIdentity, then ds/TitleActions: words over the film's dark side, one row to press. */}
          <div className="flex min-w-0 max-w-read flex-col items-start gap-4">
            <Line className="hidden h-3 w-48 md:block" />
            <Name text={hint.title} className="font-display text-4xl font-medium leading-tight tracking-tight text-ink-0 md:text-6xl" bone="h-10 w-3/4 md:h-16" />
            <Line className="h-4 w-72 max-w-full" />
            <div className="w-full max-w-prose space-y-2.5">
              <Line className="h-3.5 w-full" />
              <Line className="h-3.5 w-full" />
              <Line className="h-3.5 w-2/3" />
            </div>
            <div className="flex w-full flex-wrap gap-2.5">
              <Bone className="h-12 w-full rounded-full md:w-44" />
              <Bone className="h-11 min-w-24 flex-1 rounded-full md:h-12 md:flex-none" />
              <Bone className="h-11 min-w-24 flex-1 rounded-full md:h-12 md:flex-none" />
              <Bone className="h-11 min-w-24 flex-1 rounded-full md:h-12 md:flex-none" />
            </div>
          </div>
        </div>
      </div>
      <PageNavShape />
      <div className="mx-auto max-w-app space-y-12 px-gutter pb-12 pt-8 sm:pt-10">
        {/* At a glance beside where to watch and your people on it. */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-8">
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <Line className="h-8 w-40" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <Bone key={i} className="h-24 rounded-card" />
              ))}
            </div>
          </div>
          <div className="min-w-0 space-y-4">
            <Line className="h-6 w-36" />
            <Bone className="h-24 rounded-card" />
          </div>
        </div>
        {/* The faces you know: detail/FacesYouKnow's cards. */}
        <div>
          <Line className="mb-4 h-8 w-48" />
          <div className="-mx-4 flex gap-3 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="w-40 shrink-0 overflow-hidden rounded-card ring-1 ring-inset ring-line sm:w-auto">
                <Bone className="aspect-4/5 w-full" />
                <div className="space-y-2 p-3">
                  <Line className="h-3.5 w-3/4" />
                  <Line className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** The person page's band: portrait, what they're known for, the name, two actions; then their work. */
function PersonShape({ hint, film }: { hint: NavHint; film: Film }) {
  return (
    <>
      <div data-theme="dark" {...film} className="relative isolate overflow-hidden bg-page">
        <div className="mx-auto flex max-w-app flex-col gap-6 px-gutter pb-10 pt-10 sm:flex-row sm:items-end sm:gap-9 sm:pb-18 sm:pt-10">
          <div className="w-24 shrink-0 sm:w-52">
            {hint.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hint.image} alt="" className="aspect-4/5 w-full rounded-card object-cover ring-1 ring-inset ring-line-strong" />
            ) : (
              <Bone className="aspect-4/5 w-full rounded-card" />
            )}
          </div>
          <div className="w-full min-w-0 max-w-read">
            <Line className="h-3 w-32" />
            <Name text={hint.title} className="mt-2 font-display text-4xl leading-tight text-ink-0 sm:text-6xl" bone="mt-2 h-10 w-2/3 sm:h-14" />
            <div className="mt-4 space-y-2.5">
              <Line className="h-4 w-full" />
              <Line className="h-4 w-1/2" />
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Bone className="h-11 w-52 rounded-full" />
              <Bone className="h-11 w-32 rounded-full" />
            </div>
          </div>
        </div>
      </div>
      <PageNavShape links={6} />
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-gutter py-12">
        <div>
          <Line className="mb-5 h-9 w-48" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** profile/v2/ProfileV2's band: the face and name beside their four; then the page under it. */
function ProfileShape({ hint, film }: { hint: NavHint; film: Film }) {
  const name = hint.title?.trim();
  return (
    <div className="flex w-full flex-col pb-16">
      <div data-theme="dark" {...film} className="relative isolate bg-page text-ink-0">
        <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-gutter pb-12 pt-10 sm:pb-16 lg:flex-row lg:items-start lg:gap-14">
          <div className="flex min-w-0 grow basis-100 flex-col gap-5 sm:pt-2">
            <div className="flex items-center gap-4">
              {name ? (
                // The same face the page draws: their photo from the card, or their initials.
                <span aria-hidden className="shrink-0 rounded-full ring-1 ring-line-input">
                  <Avatar src={hint.image} name={name} size={84} />
                </span>
              ) : (
                <Bone className="size-21 shrink-0 rounded-full" />
              )}
              <div className="min-w-0 flex-1">
                <Name text={name} className="font-display text-5xl leading-none text-ink-0 sm:text-6xl" bone="h-12 w-48" />
                {name ? (
                  <p aria-hidden className="mt-2 font-mono text-xs uppercase tracking-wider text-ink-500">
                    @{name}
                  </p>
                ) : (
                  <Line className="mt-2 h-3 w-24" />
                )}
              </div>
            </div>
            <Line className="h-6 w-4/5 max-w-read" />
            <div className="flex flex-wrap gap-2.5">
              <Bone className="h-11 w-32 rounded-full" />
              <Bone className="h-11 w-40 rounded-full" />
            </div>
          </div>
          {/* Their four (profile/v2/ProfileFavourites). */}
          <div className="min-w-0 grow-999 basis-140">
            <Line className="h-3 w-24" />
            <div className="mt-4 grid grid-cols-4 gap-3 sm:gap-5">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="min-w-0">
                  <Bone className="aspect-2/3 w-full rounded-media" />
                  <Line className="mt-2.5 h-4 w-3/4" />
                  <Line className="mt-1.5 h-3 w-1/3" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="border-b border-line">
        <div className="mx-auto flex h-12 w-full max-w-app items-center gap-6 overflow-hidden px-gutter">
          {Array.from({ length: 5 }, (_, i) => (
            <Line key={i} className="h-3.5 w-16 shrink-0" />
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-gutter pt-10 sm:pt-12">
        <div>
          <Line className="h-9 w-48" />
          <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {Array.from({ length: 8 }, (_, i) => (
              <Bone key={i} className="aspect-2/3 rounded-media max-sm:[&:nth-child(n+7)]:hidden" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Home (home/v2/HomeV2) draws its own skeleton until its reads land; this is the same one. */
function HomeShape({ film }: { film: Film }) {
  return (
    <div className="flex w-full flex-col gap-12 pb-16">
      {/* The evening's film: the whole width on a computer, a card on a phone (home/v2/parts). */}
      <div data-theme="dark" {...film} className="hidden bg-page md:block">
        <div className="mx-auto h-140 w-full max-w-app px-gutter pt-12">
          <Line className="h-3 w-56" />
          <Line className="mt-6 h-12 w-120" />
          <Line className="mt-3 h-12 w-96" />
          <Line className="mt-8 h-4 w-72" />
          <div className="mt-10 flex gap-3">
            <Bone className="h-12 w-44 rounded-full" />
            <Bone className="h-12 w-36 rounded-full" />
          </div>
        </div>
      </div>
      <div data-theme="dark" className="mx-4 h-108 rounded-card bg-page md:hidden" />
      <div className="mx-auto w-full max-w-app px-gutter">
        <Line className="h-8 w-56" />
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Bone className="aspect-video rounded-card lg:col-span-2" />
          <div className="hidden gap-3.5 lg:grid">
            {Array.from({ length: 3 }, (_, i) => (
              <Bone key={i} className="rounded-card" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Find (search/v2/SearchV2): the heading, the field and its one chip, then the first shelf of threads. */
function FindShape() {
  return (
    <div className="flex w-full flex-col gap-10 pb-16 pt-6 sm:pt-10">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-gutter">
        <div>
          <Line className="h-10 w-28 sm:h-12" />
          <Line className="mt-2 h-4 w-96 max-w-full" />
        </div>
        <Bone className="h-12 w-full rounded-full md:h-19 md:rounded-sheet" />
      </div>
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-gutter">
        <div>
          <Line className="h-9 w-56" />
          <Line className="mb-5 mt-2 h-3.5 w-96 max-w-full" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Bone key={i} className="h-56 rounded-card" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Play (play/PlayHub): dark all the way down, the name, then today's frame. */
function PlayShape({ film }: { film: Film }) {
  return (
    <div data-theme="dark" {...film} className="min-h-dvh bg-page">
      <div className="mx-auto w-full max-w-app px-gutter pb-16 pt-6 sm:pt-12">
        <Line className="h-3 w-40" />
        <Line className="mt-3 h-12 w-32 sm:h-16" />
        <Line className="mt-5 h-4 w-96 max-w-full" />
        <Bone className="mt-10 aspect-video w-full rounded-card lg:aspect-2/1" />
      </div>
    </div>
  );
}

/** People (app/people): one white panel on a computer, your rooms at the left of it; on a phone, just the list. */
function PeopleShape({ rooms }: { rooms: boolean }) {
  return (
    <div className="mx-auto w-full max-w-app px-gutter pb-16 pt-4 lg:pt-8">
      <div className="lg:flex lg:min-h-160 lg:overflow-hidden lg:rounded-sheet lg:border lg:border-line lg:bg-raised">
        <div className={rooms ? "lg:w-85 lg:shrink-0 lg:border-r lg:border-line lg:p-6" : "hidden lg:block lg:w-85 lg:shrink-0 lg:border-r lg:border-line lg:p-6"}>
          <div className="flex items-center justify-between">
            <Line className="h-9 w-32" />
            <Bone className="size-11 rounded-full" />
          </div>
          <Bone className="mt-4 h-12 w-full rounded-full" />
          <ul className="mt-8 grid gap-1">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex items-center gap-3 py-3">
                <Bone className="size-12 shrink-0 rounded-full" />
                <span className="grid flex-1 gap-2">
                  <Line className="h-3.5 w-28" />
                  <Line className="h-3 w-44 max-w-full" />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className={rooms ? "hidden lg:block lg:flex-1 lg:p-8" : "lg:flex-1 lg:p-8"}>
          <div className="flex items-center gap-4">
            <Bone className="size-14 rounded-full" />
            <Line className="h-8 w-40" />
          </div>
          <Bone className="mt-10 h-56 w-full rounded-card" />
        </div>
      </div>
    </div>
  );
}

/** Any other page: a heading, a line, then a grid. */
function PageShape() {
  return (
    <div className="mx-auto max-w-app px-gutter pb-16 pt-6 sm:pt-10">
      <Line className="h-10 w-52 sm:h-12" />
      <Line className="mt-3 h-4 w-80 max-w-full" />
      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}
