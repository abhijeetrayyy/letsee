"use client";

import { useContext } from "react";
import useSWR from "swr";
import { Check } from "lucide-react";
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
}: {
  personId: number;
  name: string;
  profilePath: string | null;
  department: string | null;
  /** "he", "she", "they" and "his", "her", "their": from TMDB's gender field (person/youAndThem `pronouns`). */
  he?: string;
  his?: string;
}) {
  const { user } = useAuth();
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const { data } = useSWR<PersonWorkResponse>(`/api/person-work?id=${personId}`, swrFetcher, { revalidateOnFocus: false });
  if (!data) return <div className="h-40 rounded-card bg-raised" aria-hidden />;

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
  const His = `${his[0].toUpperCase()}${his.slice(1)}`;
  const first = list[0]?.year;
  const last = list[list.length - 1]?.year;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-400">
        {role === "director" ? `Every feature ${he} directed` : role === "creator" ? `The series ${he} made` : `${His} ${list.length} best-known roles`}, oldest first. It fills in as you log.
      </p>
      {user && (
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-display text-4xl text-ink-0">
            {seen} of {list.length}
          </span>
          <span className="text-sm text-ink-400">seen so far{later ? `, with ${later} more on your Watch later` : ""}.</span>
        </p>
      )}
      <ol aria-label={`${His} ${list.length} ${what}, oldest first`} className="flex flex-wrap gap-1">
        {list.map((w) => {
          const on = user && seenIt(w);
          const saved = user && !on && getStatus(w.id, w.type) === "watchlist";
          const state = on ? "seen" : saved ? "on your Watch later" : "not seen yet";
          return (
            <li
              key={`${w.type}:${w.id}`}
              title={`${w.title}${w.year ? ` (${w.year})` : ""}, ${state}`}
              className={`grid size-6 place-items-center rounded-sm ${on ? "bg-action text-on-action" : saved ? "bg-raised ring-2 ring-inset ring-accent" : "bg-active"}`}
            >
              {on && <Check className="size-3" aria-hidden />}
              <span className="sr-only">
                {w.title}
                {w.year ? `, ${w.year}` : ""}: {state}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm bg-action" /> Seen
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm ring-2 ring-inset ring-accent" /> On your Watch later
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-sm bg-active" /> Not yet
        </span>
        {first && last && (
          <span className="font-mono uppercase tracking-wide">
            {first} → {last}
          </span>
        )}
      </p>
      <ul className="grid gap-1.5 text-sm text-ink-400">
        <li>Fills in by itself when you log one of {his} {what}. Nothing to tick off.</li>
        <li>No deadline. Leave it for a year and it waits where you left it.</li>
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <KeepSet setRef={ref} name={name} imageUrl={profilePath} label="Keep this set" />
      </div>
      <SetProgress setRef={ref} name={name} imageUrl={profilePath} items={items} />
    </div>
  );
}
