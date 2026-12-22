"use client";

import { useContext } from "react";
import useSWR from "swr";
import { Check, Clock, Plus } from "lucide-react";
import KeepSet from "@components/sets/KeepSet";
import SetProgress from "@components/sets/SetProgress";
import { swrFetcher } from "@/utils/swrFetcher";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { personSetItems, roleFor } from "@/lib/people/sets";
import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";

/** Below this many TMDB votes a credit is a short or early student work, not one of their films. */
const MIN_VOTES = 10;

/**
 * Keep their films as a set (Person board): the work they're known for —
 * every film a director made, a creator's series, an actor's real roles —
 * oldest first, as a strip that fills in as you log; and the switch to keep
 * it. The same `/api/person-work` read (and cache entry) as a title page's
 * "Who made it". Shorts and early student work, which TMDB barely knows
 * (`votes`), stay out unless you've seen them.
 */
export default function PersonSet({
  personId,
  name,
  profilePath,
  department,
  he = "they",
  his = "their",
  upNext = null,
}: {
  personId: number;
  name: string;
  profilePath: string | null;
  department: string | null;
  /** "he", "she", "they" and "his", "her", "their": from TMDB's gender field (person/youAndThem `pronouns`). */
  he?: string;
  his?: string;
  /** The one of theirs to watch next, marked in black on the strip. */
  upNext?: { id: number; mediaType: "movie" | "tv"; title: string } | null;
}) {
  const { user } = useAuth();
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const { data, error, mutate } = useSWR<PersonWorkResponse>(`/api/person-work?id=${personId}`, swrFetcher, { revalidateOnFocus: false });
  const title = <Heading his={his} />;
  const His = `${his[0].toUpperCase()}${his.slice(1)}`;
  if (error && !data)
    return (
      <div className="flex flex-col gap-3.5">
        {title}
        <p className="text-sm text-ink-400">
          {His} films didn&apos;t load.{" "}
          <button type="button" onClick={() => void mutate()} className="min-h-11 font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      </div>
    );
  if (!data)
    return (
      <div className="flex flex-col gap-3.5 sm:gap-6">
        {title}
        <div className="h-60 rounded-card bg-raised" aria-hidden />
      </div>
    );

  const role = roleFor(department, { directed: data.directed.length, created: data.created.length });
  const seenIt = (w: WorkItem) => hasFavorite(w.id, w.type) || getStatus(w.id, w.type) === "watched" || (w.type === "tv" && getStatus(w.id, w.type) === "watching");
  const keep = (w: WorkItem) => (w.votes ?? MIN_VOTES) >= MIN_VOTES || seenIt(w);
  const work = { directed: data.directed.filter(keep), created: data.created.filter(keep), acted: data.acted.filter(keep) };
  const items = personSetItems(role, work);
  if (items.length < 2) return null;

  const list = (role === "director" ? work.directed : role === "creator" ? work.created : work.acted).filter((w) => !w.upcoming).sort((a, b) => (a.year ?? "9999").localeCompare(b.year ?? "9999"));
  const seen = list.filter(seenIt).length;
  const later = list.filter((w) => getStatus(w.id, w.type) === "watchlist").length;
  const what = role === "director" ? "films" : role === "creator" ? "series" : "roles";
  const ref = { kind: "person" as const, refId: String(personId), role };
  const first = list[0]?.year;
  const last = list[list.length - 1]?.year;

  const isNext = (w: WorkItem) => !!upNext && w.type === upNext.mediaType && w.id === upNext.id;
  const nextHere = list.some(isNext);

  return (
    <div className="flex flex-col gap-3.5 sm:gap-6">
      <div className="flex flex-col gap-1.5">
        {title}
        <p className="text-sm text-ink-400 sm:text-base">
          {role === "director" ? `Every feature ${he} directed` : role === "creator" ? `The series ${he} made` : `${His} ${list.length} best-known roles`}, oldest first. It fills in as you log.
        </p>
      </div>
      <div className="flex flex-wrap gap-x-10 gap-y-6 rounded-card border border-line bg-raised p-4 sm:p-7">
        <div className="flex min-w-0 grow-999 basis-140 flex-col gap-4">
          <p className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <span className="font-display text-5xl font-medium leading-none text-ink-0">
              {user ? seen : list.length}
              <span className="text-2xl text-ink-500">{user ? ` of ${list.length}` : ` ${what}`}</span>
            </span>
            {user && <span className="text-sm text-ink-300 sm:text-base">seen so far{later ? `, with ${later} more on your Watch later` : ""}.</span>}
          </p>
          <ol aria-label={`${His} ${list.length} ${what}, oldest first`} className="flex flex-wrap gap-1 sm:gap-1.25">
            {list.map((w) => {
              const on = !!user && seenIt(w);
              const next = !on && isNext(w);
              const saved = !!user && !on && getStatus(w.id, w.type) === "watchlist";
              const state = on ? "seen" : next ? "up next" : saved ? "on your Watch later" : "not seen yet";
              return (
                <li
                  key={`${w.type}:${w.id}`}
                  title={`${w.title}${w.year ? ` (${w.year})` : ""}, ${state}`}
                  className={`h-6 w-4 rounded-sm sm:h-7.5 sm:w-5 ${on ? "bg-action" : next ? "bg-inverse" : saved ? "ring-2 ring-inset ring-accent" : "bg-active"}`}
                >
                  <span className="sr-only">
                    {w.title}
                    {w.year ? `, ${w.year}` : ""}: {state}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="flex flex-wrap items-center gap-x-4.5 gap-y-1.5 text-sm text-ink-400">
            <Key look="bg-action">Seen</Key>
            <Key look="ring-2 ring-inset ring-accent">On your Watch later</Key>
            {nextHere && <Key look="bg-inverse">Up next: {upNext!.title}</Key>}
            <Key look="bg-active">Not yet</Key>
            {first && last && (
              <span className="font-mono text-xs text-ink-500">
                {first} → {last}
              </span>
            )}
          </p>
        </div>
        <div className="flex min-w-0 grow basis-80 flex-col gap-3.5">
          <ul className="flex flex-col gap-3 text-sm leading-snug text-ink-300">
            <Point icon={<Check className="size-4" aria-hidden />}>
              Fills in by itself when you log one of {his} {what}. Nothing to tick off.
            </Point>
            <Point icon={<Plus className="size-4" aria-hidden />}>New ones join when they come out.</Point>
            <Point icon={<Clock className="size-4" aria-hidden />}>No deadline. Leave it for a year and it waits where you left it.</Point>
          </ul>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <KeepSet setRef={ref} name={name} imageUrl={profilePath} label="Keep this set" lead />
          </div>
        </div>
        <div className="basis-full empty:hidden">
          <SetProgress setRef={ref} name={name} imageUrl={profilePath} items={items} />
        </div>
      </div>
    </div>
  );
}

function Heading({ his }: { his: string }) {
  return (
    <h2 id="set-h" className="text-2xl leading-tight text-ink-0 sm:text-4xl">
      Keep {his} films as a set
    </h2>
  );
}

function Key({ look, children }: { look: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className={`h-4.5 w-3 rounded-xs ${look}`} />
      <span>{children}</span>
    </span>
  );
}

function Point({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 shrink-0 text-accent">{icon}</span>
      <span>{children}</span>
    </li>
  );
}
