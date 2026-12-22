"use client";

import { useContext, useMemo, useState } from "react";
import toast from "react-hot-toast";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { markToast } from "@components/ds/markToast";
import useSWRInfinite from "swr/infinite";
import { MoreHorizontal } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import PeopleNav from "@components/rooms/PeopleNav";
import PeoplePanel from "@components/rooms/PeoplePanel";
import FollowButton from "@components/profile/FollowButton";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchActivity, intoRuns, type ActivityEvent, type ActivityKind, type ActivityRun, type ActivityScope } from "@/lib/db/activity";
import { rowTime } from "@components/rooms/time";
import { formatStars } from "@/utils/ratingScale";
import { listPath, profilePath, titlePath } from "@/utils/urls";

/**
 * Activity (boards People, PeoplePhone, the switch's other side): what
 * everyone on letsee is watching, loving, rating, writing and making — or
 * just the people you follow — newest first. A row each: who, what, when,
 * and the poster. On a computer it's the People panel, with what to show
 * down its left where your rooms are.
 *
 * Every poster in it can be marked where it is (ds/QuickMarks): seeing what
 * someone watched is the moment you remember you've seen it too, or want to.
 * A burst (fifty films marked in a sitting) is one line with its posters, not
 * fifty. Read in the browser under RLS (lib/db/activity); "Load more" goes
 * further back in time, so nothing repeats.
 */
type Filter = "all" | "watched" | "loved" | "words" | "lists" | "people";

const FILTERS: { key: Filter; label: string; kinds: ActivityKind[] }[] = [
  { key: "all", label: "Everything", kinds: ["watched", "watching", "rated", "reviewed", "loved", "list", "joined"] },
  { key: "watched", label: "Watched", kinds: ["watched", "watching"] },
  { key: "loved", label: "Loved", kinds: ["loved"] },
  { key: "words", label: "Ratings & reviews", kinds: ["rated", "reviewed"] },
  { key: "lists", label: "Lists", kinds: ["list"] },
  { key: "people", label: "New people", kinds: ["joined"] },
];

export default function ActivityClient() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  // `?scope=people` (Home's "the rest of the week") opens on the people you follow.
  const [scope, setScope] = useState<ActivityScope>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("scope") === "people" ? "people" : "everyone",
  );
  const [filter, setFilter] = useState<Filter>("all");

  const { data, size, setSize, isLoading, isValidating } = useSWRInfinite(
    (index, previous: { next: string | null } | null) => {
      if (status === "loading") return null;
      if (index > 0 && !previous?.next) return null;
      return ["activity", scope, me, index === 0 ? null : previous!.next];
    },
    ([, s, who, before]) => fetchActivity({ me: who as string | null, scope: s as ActivityScope, before: before as string | null }),
    { revalidateOnFocus: false, revalidateFirstPage: false },
  );

  const kinds = FILTERS.find((f) => f.key === filter)!.kinds;
  const events = useMemo(() => (data ?? []).flatMap((p) => p.events).filter((e) => kinds.includes(e.kind)), [data, kinds]);
  const runs = useMemo(() => intoRuns(events), [events]);
  const more = !!data?.at(-1)?.next;
  const loadingMore = isValidating && size > (data?.length ?? 0);

  const lead = "What people on letsee logged, loved and wrote, newest first.";
  const who = me && (
    <div className="grid grid-cols-2 rounded-full bg-active p-0.75" role="group" aria-label="Whose activity">
      {(["everyone", "people"] as const).map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={scope === s}
          onClick={() => setScope(s)}
          className={`h-10 rounded-full px-3 text-sm transition-colors lg:h-9 ${scope === s ? "bg-raised font-semibold text-ink-0 shadow-sm" : "font-medium text-ink-400 hover:text-ink-0"}`}
        >
          {s === "everyone" ? "Everyone" : "People you follow"}
        </button>
      ))}
    </div>
  );

  return (
    <PeoplePanel
      label="Activity"
      asideLabel="What to show"
      aside={
        <div className="p-6">
          <PeopleNav current="activity" />
          <p className="mt-6 text-sm text-ink-400 text-pretty">{lead}</p>
          <div className="mt-5">{who}</div>
          <div role="group" aria-label="Show" className="-mx-2.5 mt-4 flex flex-col gap-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`flex h-11 items-center rounded-control px-3 text-left text-sm transition-colors ${filter === f.key ? "bg-hover font-semibold text-ink-0" : "text-ink-300 hover:bg-hover hover:text-ink-0"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <div className="px-4 pb-16 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-20 lg:py-6">
        <div className="lg:hidden">
          <PeopleNav current="activity" />
          <p className="mb-3 mt-5 text-sm text-ink-400 text-pretty">{lead}</p>
          {who}
          <div className="no-scrollbar -mx-4 mb-1 mt-3 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`inline-flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors ${filter === f.key ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {(status === "loading" || isLoading) && !data ? (
          <FeedSkeleton />
        ) : runs.length === 0 ? (
          <div className="py-10 lg:m-auto lg:text-center">
            <h2 className="text-2xl text-ink-0">{scope === "people" ? "Nothing yet from the people you follow" : "Nothing here yet"}</h2>
            <p className="mt-1 text-sm text-ink-400">
              {scope === "people" ? (
                <>
                  Follow a few more people from{" "}
                  <Link href="/app/people/find" className="font-medium text-accent underline underline-offset-4">
                    Find people
                  </Link>
                  , or switch to Everyone.
                </>
              ) : (
                "As people mark and log what they watch, it shows up here."
              )}
            </p>
          </div>
        ) : (
          <>
            <h2 className="sr-only">Newest first</h2>
            <ul className="divide-y divide-line">
              {runs.map((run) => (
                <RunRow key={run.key} run={run} me={me} />
              ))}
            </ul>
            {more && (
              <button type="button" onClick={() => void setSize(size + 1)} disabled={loadingMore} className="btn-secondary mx-auto mt-6 flex h-12 text-base disabled:opacity-60">
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            )}
          </>
        )}
      </div>
    </PeoplePanel>
  );
}

const VERB: Record<ActivityKind, (n: number) => string> = {
  watched: (n) => (n > 1 ? `watched ${n} titles` : "watched"),
  watching: (n) => (n > 1 ? `started watching ${n} titles` : "started watching"),
  rated: () => "rated",
  reviewed: () => "wrote about",
  loved: (n) => (n > 1 ? `loved ${n} titles` : "loved"),
  list: () => "made a list",
  joined: () => "joined letsee",
};

function RunRow({ run, me }: { run: ActivityRun; me: string | null }) {
  const first = run.events[0];
  const many = run.events.length > 1;
  const [acting, setActing] = useState(false);
  const canAct = !many && !!first.title && !!me && run.person.id !== me;
  const meta = [!many && first.score != null ? `${formatStars(first.score)} ${first.score <= 2 ? "star" : "stars"}` : null, rowTime(run.at)].filter(Boolean).join(" · ");
  const named = "font-semibold text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4";
  return (
    <li className="flex items-center gap-3 py-3">
      <Link href={profilePath(run.person.username)} tabIndex={-1} aria-hidden className="shrink-0 self-start">
        <Avatar src={run.person.avatarUrl} name={run.person.username} size={40} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-ink-300 text-pretty">
          <Link href={profilePath(run.person.username)} className={named}>
            {run.person.username}
          </Link>{" "}
          {VERB[run.kind](run.events.length)}
          {!many && first.title && (
            <>
              {" "}
              <Link href={titlePath(first.title.itemType, first.title.itemId, first.title.name)} className={named}>
                {first.title.name}
              </Link>
            </>
          )}
          {run.kind === "list" && first.list && (
            <>
              {" "}
              <Link href={listPath(first.list.id, first.list.name)} className={named}>
                {first.list.name}
              </Link>
            </>
          )}
        </p>
        {!many && first.words && <p className="mt-0.5 line-clamp-3 font-display text-lg leading-snug text-ink-300">&ldquo;{first.words}&rdquo;</p>}
        <p className="flex items-center text-sm text-ink-500">
          {meta}
          {canAct && (
            <button
              type="button"
              onClick={() => setActing((v) => !v)}
              aria-expanded={acting}
              aria-label={`Want ${first.title!.name}, or say something to ${run.person.username}`}
              className="-my-3 grid size-11 place-items-center rounded-full text-ink-500 transition-colors hover:text-ink-0"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
          )}
        </p>
        {run.kind === "joined" && me && run.person.id !== me && (
          <div className="mt-2">
            <FollowButton targetUserId={run.person.id} currentUserId={me} initialStatus="follow" size="sm" emphasis="quiet" />
          </div>
        )}
        {many && <PosterStrip events={run.events} />}
        {canAct && acting && <Kudos event={first} person={run.person} />}
      </div>
      {!many && first.title && <Poster event={first} />}
    </li>
  );
}

/**
 * Kudos that do something (docs/IDEAS_2026-10.md §2.3) — no count, no ranking,
 * nothing tallied on anyone's profile. *Want this* saves it to your Watch
 * later "on the word of" them (the plan the status route already keeps), so
 * Up next says who it came from; *Say something* opens your room with what
 * they said, or the title, quoted. Want this goes once you've marked it.
 */
function Kudos({ event, person }: { event: ActivityEvent; person: ActivityRun["person"] }) {
  const { getStatus, setStatus, refreshPreferences } = useContext(UserPrefrenceContext);
  const [busy, setBusy] = useState(false);
  const t = event.title!;
  const marked = !!getStatus(t.itemId, t.itemType);
  const want = async () => {
    if (busy) return;
    setBusy(true);
    const r = await fetch("/api/user-media-status", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: t.itemId, itemType: t.itemType, status: "watchlist", name: t.name, imgUrl: t.imageUrl ?? "", saveWithUserId: person.id }),
    }).catch(() => null);
    await refreshPreferences();
    setBusy(false);
    if (!r?.ok) {
      toast.error("That didn't save. Check your connection and try again.");
      return;
    }
    markToast({
      text: `Saved ${t.name} — on ${person.username}'s word`,
      hint: "It's in Up next, with their name on it.",
      undo: async () => {
        await setStatus({ itemId: t.itemId, mediaType: t.itemType, name: t.name, status: null, keepData: true });
        await refreshPreferences();
      },
    });
  };
  const quote = event.words?.trim() || t.name;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      {!marked && (
        <button type="button" onClick={() => void want()} disabled={busy} className="btn-secondary h-11 px-4 text-sm disabled:opacity-60 lg:h-9">
          Want this
        </button>
      )}
      <Link href={`/app/people/${encodeURIComponent(person.username)}?quote=${encodeURIComponent(quote.slice(0, 280))}`} className="btn-secondary h-11 px-4 text-sm lg:h-9">
        Say something
      </Link>
    </div>
  );
}

function Poster({ event }: { event: ActivityEvent }) {
  const t = event.title!;
  return (
    <div className="relative w-10 shrink-0">
      <Link href={titlePath(t.itemType, t.itemId, t.name)} aria-label={t.name}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.imageUrl ?? "/no-photo.svg"} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
      </Link>
      <QuickMarkButton title={{ itemId: t.itemId, itemType: t.itemType, itemName: t.name, imageUrl: t.imageUrl }} className="absolute -right-2 -top-2 size-6" />
    </div>
  );
}

function PosterStrip({ events }: { events: ActivityEvent[] }) {
  const shown = events.filter((e) => e.title).slice(0, 12);
  return (
    <ul className="no-scrollbar -mr-4 mt-3 flex gap-2 overflow-x-auto pb-1 pr-4">
      {shown.map((e) => (
        <li key={e.id} className="relative w-16 shrink-0 pt-2">
          <Link href={titlePath(e.title!.itemType, e.title!.itemId, e.title!.name)} aria-label={e.title!.name}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={e.title!.imageUrl ?? "/no-photo.svg"} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
          </Link>
          <QuickMarkButton title={{ itemId: e.title!.itemId, itemType: e.title!.itemType, itemName: e.title!.name, imageUrl: e.title!.imageUrl }} className="absolute -right-1.5 top-0 size-7" />
        </li>
      ))}
      {events.length > shown.length && (
        <li className="flex w-16 shrink-0 items-center justify-center text-sm text-ink-500">+{events.length - shown.length}</li>
      )}
    </ul>
  );
}

function FeedSkeleton() {
  return (
    <ul className="divide-y divide-line" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i} className="flex items-center gap-3 py-3">
          <span className="size-10 shrink-0 rounded-full bg-hover" />
          <span className="flex-1 space-y-2 pt-1">
            <span className="block h-4 w-3/4 rounded-full bg-hover" />
            <span className="block h-3 w-1/3 rounded-full bg-hover" />
          </span>
          <span className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover" />
        </li>
      ))}
    </ul>
  );
}
