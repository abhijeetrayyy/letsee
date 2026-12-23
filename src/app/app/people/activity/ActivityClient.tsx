"use client";

import { Suspense, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";
import { Heart, List, MessageCircle, Plus } from "lucide-react";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { markToast } from "@components/ds/markToast";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import PeopleNav from "@components/rooms/PeopleNav";
import PeoplePanel from "@components/rooms/PeoplePanel";
import FollowButton from "@components/profile/FollowButton";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import { dayLabel } from "@components/rooms/time";
import { fetchActivity, type ActivityKind, type ActivityScope } from "@/lib/db/activity";
import { fetchRoomList } from "@/lib/db/rooms";
import { byDay, intoStories, storyLine, type Story, type StoryTitle } from "@/lib/people/stories";
import { formatStars, scoreToStars } from "@/utils/ratingScale";
import { listPath, profilePath, titlePath } from "@/utils/urls";

/**
 * Activity (People, the switch's third side): what other people here have been
 * watching, loving, writing and making, or just the people you follow.
 *
 * One entry is one person's day (lib/people/stories): a single film is shown
 * large with their stars and their words, several are a row of posters you can
 * read. Every poster can be marked where it is — seeing what someone watched
 * is the moment you remember you've seen it too, or want to — and anyone you
 * don't follow yet can be followed right there, because this is also where you
 * meet people. Yours aren't in it; they're in your diary.
 *
 * Read in the browser under RLS (lib/db/activity). "Load more" goes further
 * back in time, so nothing repeats.
 */
type Filter = "all" | "watched" | "loved" | "words" | "lists" | "people";

const FILTERS: { key: Filter; label: string; kinds: ActivityKind[]; none: string }[] = [
  { key: "all", label: "Everything", kinds: ["watched", "watching", "rated", "reviewed", "loved", "list", "joined"], none: "Nothing here yet." },
  { key: "watched", label: "Watched", kinds: ["watched", "watching"], none: "Nobody's marked a film or a series yet." },
  { key: "loved", label: "Loved", kinds: ["loved"], none: "No favourites yet." },
  { key: "words", label: "Ratings and reviews", kinds: ["rated", "reviewed"], none: "Nobody's rated or written about anything yet." },
  { key: "lists", label: "Lists", kinds: ["list"], none: "No public lists yet." },
  { key: "people", label: "New people", kinds: ["joined"], none: "Nobody new yet." },
];

export default function ActivityClient() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const [scope, setScope] = useState<ActivityScope>("everyone");
  const [filter, setFilter] = useState<Filter>("all");
  const { kinds, none } = FILTERS.find((f) => f.key === filter)!;

  const { data, size, setSize, error, isLoading, isValidating, mutate } = useSWRInfinite(
    (index, previous: { next: string | null } | null) => {
      if (status === "loading") return null;
      if (index > 0 && !previous?.next) return null;
      return ["activity", scope, filter, me, index === 0 ? null : previous!.next];
    },
    ([, s, , who, before]) => fetchActivity({ me: who as string | null, scope: s as ActivityScope, before: before as string | null, kinds }),
    { revalidateOnFocus: false, revalidateFirstPage: false },
  );
  // Who you follow, so nobody you already follow is offered to you again.
  const { data: rooms } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const [followedAtOpen, setFollowedAtOpen] = useState<Set<string> | null>(null);
  if (rooms && !followedAtOpen) setFollowedAtOpen(new Set(rooms.following));

  const days = useMemo(() => byDay(intoStories((data ?? []).flatMap((p) => p.events))), [data]);
  const more = !!data?.at(-1)?.next;
  const loadingMore = isValidating && size > (data?.length ?? 0);

  // A stretch of time where everything was by someone you can't see: keep looking, a few pages at most.
  const emptySoFar = !!data && !days.length && more;
  useEffect(() => {
    if (emptySoFar && !isValidating && size < 5) void setSize(size + 1);
  }, [emptySoFar, isValidating, size, setSize]);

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
          {s === "everyone" ? "All of letsee" : "You follow"}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <Suspense>
        <FromAddress onArrive={setScope} />
      </Suspense>
      <PeoplePanel
        label="Activity"
        asideLabel="What to show"
        aside={
          <div className="p-6">
            <PeopleNav current="activity" />
            <div className="mt-6">{who}</div>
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
        <div className="px-4 pb-28 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-25 lg:py-8">
          <div className="lg:hidden">
            <PeopleNav current="activity" />
            <div className="mt-4">{who}</div>
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Show">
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

          <div className="mt-6 lg:mt-0">
            {error && !data ? (
              <div className="flex flex-col items-start gap-3 py-6">
                <p className="text-base text-ink-400">Activity didn&apos;t load. Check your connection.</p>
                <button type="button" onClick={() => void mutate()} className="btn-secondary h-11 text-sm">
                  Try again
                </button>
              </div>
            ) : !data || isLoading || status === "loading" || (emptySoFar && size < 5) ? (
              <FeedSkeleton />
            ) : days.length === 0 ? (
              <Quiet scope={scope} line={none} onEveryone={() => setScope("everyone")} />
            ) : (
              <div className="flex flex-col gap-9">
                {days.map((d) => (
                  <section key={d.day} aria-labelledby={`day-${d.day}`}>
                    <h2 id={`day-${d.day}`} className="mb-3 flex items-center gap-4 font-mono text-xs font-medium uppercase tracking-wider text-ink-500">
                      {dayLabel(d.stories[0].at)}
                      <span aria-hidden className="h-px flex-1 bg-line" />
                    </h2>
                    <ul className="flex flex-col gap-3 lg:gap-4">
                      {d.stories.map((s) => (
                        <StoryCard key={s.key} story={s} me={me} offerFollow={!!me && !!followedAtOpen && !followedAtOpen.has(s.person.id)} />
                      ))}
                    </ul>
                  </section>
                ))}
                {more ? (
                  <button type="button" onClick={() => void setSize(size + 1)} disabled={loadingMore} className="btn-secondary mx-auto flex h-12 text-base disabled:opacity-60">
                    {loadingMore ? "Loading…" : "Earlier"}
                  </button>
                ) : (
                  <p className="pb-2 text-center text-sm text-ink-500">
                    That&apos;s all of it.{" "}
                    <Link href="/app/people" className="font-medium text-accent hover:underline hover:underline-offset-4">
                      Meet more people
                    </Link>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </PeoplePanel>
    </>
  );
}

/** `?scope=people` (Home's "All activity") opens on the people you follow. On its own so the page stays a static shell. */
function FromAddress({ onArrive }: { onArrive: (scope: ActivityScope) => void }) {
  const people = useSearchParams().get("scope") === "people";
  useEffect(() => {
    if (people) onArrive("people");
  }, [people, onArrive]);
  return null;
}

function Quiet({ scope, line, onEveryone }: { scope: ActivityScope; line: string; onEveryone: () => void }) {
  return (
    <div className="flex flex-col items-start gap-1 rounded-card border border-dashed border-line-strong p-5">
      <h2 className="text-xl text-ink-0">{scope === "people" ? "Nothing yet from the people you follow." : line}</h2>
      <p className="max-w-read text-sm text-ink-400 text-pretty">
        {scope === "people" ? "When one of them marks, loves or writes about something, it's here." : "As people mark what they watch, it turns up here."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/app/people" className="inline-flex h-11 items-center rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
          Meet people
        </Link>
        {scope === "people" && (
          <button type="button" onClick={onEveryone} className="btn-secondary h-11 text-sm">
            See all of letsee
          </button>
        )}
      </div>
    </div>
  );
}

/* ── One person's day ──────────────────────────────────────────────────── */

const named = "font-semibold text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4";

function StoryCard({ story, me, offerFollow }: { story: Story; me: string | null; offerFollow: boolean }) {
  const { person, titles, lists } = story;
  const one = titles.length === 1 ? titles[0] : null;
  const who = (
    <div className="flex w-full items-center gap-3">
      <Link href={profilePath(person.username)} tabIndex={-1} aria-hidden className="shrink-0">
        <Avatar src={person.avatarUrl} name={person.username} size={40} />
      </Link>
      <p className="min-w-0 flex-1 text-base leading-snug text-ink-300 text-pretty">
        <Link href={profilePath(person.username)} className={named}>
          {person.username}
        </Link>{" "}
        {storyLine(story)}
      </p>
      {offerFollow && <FollowButton targetUserId={person.id} currentUserId={me} targetVisibility={person.visibility} initialStatus="follow" emphasis="quiet" className="h-10 shrink-0 px-4 text-sm" />}
    </div>
  );
  const made = lists.length > 0 && (
    <ul className="flex w-full flex-col gap-2">
      {lists.map((l) => (
        <li key={l.id}>
          <Link href={listPath(l.id, l.name)} className="flex min-h-12 items-center gap-3 rounded-control border border-line bg-raised px-3.5 text-base font-medium text-ink-0 transition-colors hover:bg-hover">
            <List className="size-4.5 shrink-0 text-ink-500" aria-hidden />
            <span className="truncate">{l.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  if (one) return <OneFilm title={one} person={person} me={me} who={who} made={made} />;
  return (
    <li className="flex min-w-0 flex-col gap-4 rounded-card border border-line bg-raised p-4 lg:bg-page lg:p-5">
      {who}
      {titles.length > 0 && <PosterRow titles={titles} />}
      {made}
      {me && (
        <div className="-my-1.5 flex">
          <SayLink person={person.username} title={titles[0] ?? null} flush>
            {story.joined && !titles.length ? "Say hello" : "Say something"}
          </SayLink>
        </div>
      )}
    </li>
  );
}

/**
 * A day with one film in it, as a room shows one (board People, "logged a
 * film"): its picture down the left, in its own light, then the sentence, the
 * name it runs into, their stars and their words.
 */
function OneFilm({ title: t, person, me, who, made }: { title: StoryTitle; person: Story["person"]; me: string | null; who: React.ReactNode; made: React.ReactNode }) {
  return (
    <li className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)] overflow-hidden rounded-card border border-line bg-raised sm:grid-cols-[12rem_minmax(0,1fr)] lg:bg-page">
      <div data-theme="dark" className="relative isolate grid place-items-center overflow-hidden bg-page px-3 py-5 sm:px-6">
        {t.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.imageUrl} alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 -z-10 size-full scale-150 object-cover opacity-60 blur-2xl" />
        )}
        <Poster title={t} className="w-full self-center shadow-lg" />
      </div>
      <div className="flex min-w-0 flex-col items-start gap-2 p-4 sm:p-5">
        {who}
        <h3 className="mt-1 font-display text-2xl font-medium leading-tight text-ink-0 text-pretty sm:text-3xl">
          <Link href={titlePath(t.itemType, t.itemId, t.name)} className="hover:underline hover:decoration-line-input hover:underline-offset-4">
            {t.name}
          </Link>
        </h3>
        {t.score != null && <Stars score={t.score} />}
        {t.words && <p className="line-clamp-4 font-display text-lg leading-snug text-ink-300">&ldquo;{t.words}&rdquo;</p>}
        {made}
        {me && (
          <div className="mt-auto flex flex-wrap items-center gap-x-1 gap-y-1 pt-2">
            <WantThis title={t} person={person} />
            <SayLink person={person.username} title={t} flush={false}>
              Say something
            </SayLink>
          </div>
        )}
      </div>
    </li>
  );
}

/** Several: posters you can read, each with what they thought of it. */
function PosterRow({ titles }: { titles: StoryTitle[] }) {
  const shown = titles.slice(0, 12);
  return (
    // relative: the words only a screen reader hears are placed against the row, not the page, or they widen the phone.
    <ul className="no-scrollbar relative -mx-4 -mb-1 -mt-2 flex gap-3 overflow-x-auto px-4 pb-1 pt-2 lg:-mx-5 lg:gap-4 lg:px-5">
      {shown.map((t) => (
        <li key={`${t.itemType}:${t.itemId}`} className="flex w-24 shrink-0 flex-col gap-1.5 lg:w-30">
          <Poster title={t} className="w-full" />
          <span className="line-clamp-2 text-sm font-medium leading-snug text-ink-0">{t.name}</span>
          {t.score != null ? <Stars score={t.score} /> : t.loved ? <Loved /> : t.watching && !t.watched ? <span className="text-sm text-ink-500">Watching</span> : null}
        </li>
      ))}
      {titles.length > shown.length && (
        <li className="flex w-24 shrink-0 flex-col lg:w-30">
          <span className="grid aspect-2/3 w-full place-items-center rounded-media bg-hover text-sm text-ink-400">and more</span>
        </li>
      )}
    </ul>
  );
}

function Poster({ title: t, className }: { title: StoryTitle; className: string }) {
  return (
    <span className={`relative block shrink-0 self-start ${className}`}>
      <Link href={titlePath(t.itemType, t.itemId, t.name)} aria-label={t.name}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.imageUrl ?? "/no-photo.svg"} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
      </Link>
      <QuickMarkButton title={{ itemId: t.itemId, itemType: t.itemType, itemName: t.name, imageUrl: t.imageUrl }} className="absolute -right-2 -top-2" />
    </span>
  );
}

function Loved() {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-accent">
      <Heart className="size-3.5 fill-current" aria-hidden />
      Loved
    </span>
  );
}

function Stars({ score }: { score: number }) {
  const stars = scoreToStars(score);
  return (
    <span className="text-sm text-accent">
      <span aria-hidden>
        {"★".repeat(Math.floor(stars))}
        {stars % 1 ? "½" : ""}
      </span>
      <span className="sr-only">{formatStars(score)} stars</span>
    </span>
  );
}

/** Opens your room with them: their own words quoted, or the film's name in the message, ready to finish. */
function SayLink({ person, title, flush, children }: { person: string; title: StoryTitle | null; /** Lines up with the edge of the words above it. */ flush: boolean; children: React.ReactNode }) {
  const about = !title
    ? ""
    : title.words
      ? `?quote=${encodeURIComponent(title.words.slice(0, 280))}&title=${encodeURIComponent(title.name)}`
      : `?say=${encodeURIComponent(title.name)}`;
  return (
    <Link
      href={`/app/people/${encodeURIComponent(person)}${about}`}
      aria-label={`${children} to ${person}`}
      className={`inline-flex h-11 items-center gap-2 rounded-full px-2 text-sm font-medium text-ink-0 transition-colors hover:text-accent ${flush ? "-ml-2" : "first:-ml-2"}`}
    >
      <MessageCircle className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

/**
 * Kudos that do something (docs/IDEAS_2026-10.md §2.3) — no count, no ranking,
 * nothing tallied on anyone's profile: it saves the film to your Watch later
 * "on the word of" them, so Later says who it came from. Gone once you've
 * marked it.
 */
function WantThis({ title: t, person }: { title: StoryTitle; person: Story["person"] }) {
  const { getStatus, setStatus, refreshPreferences } = useContext(UserPrefrenceContext);
  const [busy, setBusy] = useState(false);
  if (getStatus(t.itemId, t.itemType)) return null;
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
      hint: "It's in Watch later, with their name on it.",
      undo: async () => {
        await setStatus({ itemId: t.itemId, mediaType: t.itemType, name: t.name, status: null, keepData: true });
        await refreshPreferences();
      },
    });
  };
  return (
    <button type="button" onClick={() => void want()} disabled={busy} className="btn-secondary mr-1 h-10 bg-raised px-4 text-sm disabled:opacity-60">
      <Plus className="size-4" aria-hidden />
      Watch later
    </button>
  );
}

function FeedSkeleton() {
  return (
    <ul className="flex flex-col gap-4" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="rounded-card border border-line bg-raised p-5 lg:bg-page">
          <span className="flex items-center gap-3">
            <span className="size-11 shrink-0 rounded-full bg-hover" />
            <span className="h-4 w-56 max-w-full rounded-full bg-hover" />
          </span>
          <span className="mt-4 flex gap-4">
            <span className="aspect-2/3 w-24 shrink-0 rounded-media bg-hover lg:w-30" />
            <span className="mt-1 h-7 w-44 rounded-full bg-hover" />
          </span>
        </li>
      ))}
    </ul>
  );
}
