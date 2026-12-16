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
};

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
export default function RouteSkeleton({ variant = "grid", label = "Loading page", hint }: RouteSkeletonProps) {
  const pathname = usePathname();
  // Where it's going: drawn by the shell, the tap in flight from this page
  // says; drawn by a route's loading.tsx, this is the page.
  const going = usePendingNavigation(pathname)?.path ?? pathname ?? "";
  const known = hint ?? (pathname ? hintForPath(pathname) : undefined) ?? {};
  const name = known.title ? `Opening ${known.title}` : label;

  return (
    <div role="status" aria-busy="true" aria-label={name} className="min-h-[70vh] bg-page">
      {variant === "title" || variant === "detail" ? (
        <TitleShape hint={known} />
      ) : variant === "person" ? (
        <PersonShape hint={known} />
      ) : variant === "profile" ? (
        <ProfileShape hint={known} />
      ) : (
        <PageFor path={going} />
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
function PageFor({ path }: { path: string }) {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/app") return <HomeShape />;
  if (p === "/app/search" || p.startsWith("/app/search/")) return <FindShape />;
  if (p === "/app/people") return <PeopleShape rooms />;
  if (p === "/app/people/activity" || p === "/app/people/find") return <PeopleShape rooms={false} />;
  return <PageShape />;
}

/** detail/PageNav: the row of in-page links under a hero. */
function PageNavShape({ links = 5 }: { links?: number }) {
  return (
    <div className="border-b border-line">
      <div className="mx-auto flex h-11 max-w-app items-center gap-6 overflow-hidden px-4 sm:px-6 lg:px-8">
        {Array.from({ length: links }, (_, i) => (
          <Line key={i} className="h-3.5 w-16 shrink-0" />
        ))}
      </div>
    </div>
  );
}

/** TitleHero (detail/TitleChrome), compact on a phone as the film and series pages use it, then the page under it. */
function TitleShape({ hint }: { hint: NavHint }) {
  return (
    <>
      <div data-theme="dark" className="relative isolate bg-page text-ink-200">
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
        <div className="relative mx-auto max-w-app px-4 pb-12 pt-20 sm:px-6 sm:pb-16 sm:pt-52 lg:px-8">
          {/* Back, and the trailer opposite it. */}
          <div className="mb-8 flex items-center justify-between gap-3">
            <Line className="h-4 w-14" />
            <Bone className="h-10 w-28 rounded-full" />
          </div>
          <div className="flex flex-col gap-8 md:flex-row md:gap-12">
            <div className="hidden w-60 shrink-0 md:block lg:w-64">
              {hint.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={hint.image} alt="" className="aspect-2/3 w-full rounded-media object-cover" />
              ) : (
                <Bone className="aspect-2/3 w-full rounded-media" />
              )}
            </div>
            {/* detail/TitleIdentity, then ds/TitleActions. */}
            <div className="min-w-0 flex-1">
              <Name text={hint.title} className="font-display text-3xl font-medium tracking-tight text-ink-0 sm:text-4xl" bone="h-9 w-3/4 sm:h-10" />
              <Line className="mt-3.5 h-4 w-56 max-w-full" />
              <Line className="mt-3 h-4 w-44" />
              <div className="mt-4 max-w-read space-y-2.5">
                <Line className="h-3.5 w-full" />
                <Line className="h-3.5 w-full" />
                <Line className="h-3.5 w-2/3" />
              </div>
              <div className="mt-5 grid grid-cols-4 gap-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Bone key={i} className="h-16 rounded-card" />
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Bone className="h-11 w-28 rounded-full" />
                <Bone className="size-11 rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <PageNavShape />
      <div className="mx-auto max-w-app space-y-12 px-4 pb-12 pt-8 sm:px-6 sm:pt-10 lg:px-8">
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
function PersonShape({ hint }: { hint: NavHint }) {
  return (
    <>
      <div data-theme="dark" className="relative isolate overflow-hidden bg-page">
        <div className="mx-auto flex max-w-app flex-col gap-6 px-4 pb-10 pt-10 sm:flex-row sm:items-end sm:gap-8 sm:px-6 sm:pb-14 sm:pt-16 lg:px-8">
          <div className="w-32 shrink-0 sm:w-48">
            {hint.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hint.image} alt="" className="aspect-2/3 w-full rounded-card object-cover ring-1 ring-inset ring-line-strong" />
            ) : (
              <Bone className="aspect-2/3 w-full rounded-card" />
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
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 py-12 sm:px-6 lg:px-8">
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
function ProfileShape({ hint }: { hint: NavHint }) {
  const name = hint.title?.trim();
  return (
    <div className="flex w-full flex-col pb-16">
      <div data-theme="dark" className="relative isolate bg-page text-ink-0">
        <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14 lg:flex-row lg:items-start lg:gap-14 lg:px-8">
          <div className="flex min-w-0 flex-col gap-5 lg:w-2/5 lg:pt-2">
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
          <div className="min-w-0 lg:flex-1">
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
        <div className="mx-auto flex h-12 w-full max-w-app items-center gap-6 overflow-hidden px-4 sm:px-6 lg:px-8">
          {Array.from({ length: 5 }, (_, i) => (
            <Line key={i} className="h-3.5 w-16 shrink-0" />
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 pt-10 sm:px-6 sm:pt-12 lg:px-8">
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
function HomeShape() {
  return (
    <div className="mx-auto grid w-full max-w-app gap-8 px-4 pb-16 pt-10 sm:px-6 lg:px-8">
      <Line className="h-8 w-40" />
      <Bone className="h-72 rounded-card" />
      <div className="grid gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Bone key={i} className="h-16 rounded-card" />
        ))}
      </div>
    </div>
  );
}

/** Find (search/v2/SearchV2): the heading, the field and its one chip, then the first shelf of threads. */
function FindShape() {
  return (
    <div className="flex w-full flex-col gap-10 pb-16 pt-6 sm:pt-10">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 sm:px-6 lg:px-8">
        <div>
          <Line className="h-10 w-28 sm:h-12" />
          <Line className="mt-2 h-4 w-96 max-w-full" />
        </div>
        <div className="flex w-full max-w-read flex-col gap-3">
          <Bone className="h-12 w-full rounded-card" />
          <div className="flex">
            <Bone className="ml-auto h-9 w-40 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 sm:px-6 lg:px-8">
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

/** People (app/people): the heading and its switch, then your rooms with the rail's width kept beside them. */
function PeopleShape({ rooms }: { rooms: boolean }) {
  const rows = (
    <ul className="grid gap-1">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="flex items-center gap-3.5 py-3">
          <Bone className="size-11 shrink-0 rounded-full" />
          <span className="grid flex-1 gap-2">
            <Line className="h-3.5 w-32" />
            <Line className="h-3 w-52 max-w-full" />
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="mx-auto w-full max-w-app px-4 pb-16 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      <Line className="mb-5 h-10 w-40 sm:h-12" />
      {/* rooms/PeopleNav: Rooms · Activity, and Find people beside it. */}
      <div className="mb-8 flex items-center gap-3">
        <Bone className="h-13 flex-1 rounded-full sm:w-56 sm:flex-none" />
        <Bone className="size-11 shrink-0 rounded-full sm:w-36" />
      </div>
      {rooms ? (
        <div className="flex flex-col gap-10 lg:flex-row lg:gap-16">
          <div className="min-w-0 flex-1">
            <Bone className="h-11 w-full rounded-control" />
            <div className="mt-8">
              <Line className="mb-2 h-8 w-28" />
              {rows}
            </div>
          </div>
          {/* The rail (groups, lately) draws nothing until it has something; its width is kept. */}
          <div aria-hidden className="hidden lg:block lg:w-88 lg:shrink-0" />
        </div>
      ) : (
        <div className="max-w-read">
          <Bone className="h-11 w-full rounded-control" />
          <div className="mt-6">{rows}</div>
        </div>
      )}
    </div>
  );
}

/** Any other page: a heading, a line, then a grid. */
function PageShape() {
  return (
    <div className="mx-auto max-w-app px-4 pb-16 pt-6 sm:px-6 sm:pt-10 lg:px-8">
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
