"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { ChevronRight, Search } from "lucide-react";
import Link from "@components/ui/AppLink";
import Mark from "@components/ds/Mark";
import PhoneBar from "@components/ds/PhoneBar";
import AsksForYou from "@components/rooms/AsksForYou";
import TodayCard from "@components/play/TodayCard";
import { openQuickSearch } from "@components/search/QuickSearch";
import { useInCinemas } from "@components/search/v2/browseData";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchRoomList, type Pass, type Request, type RoomPerson } from "@/lib/db/rooms";
import { fetchPeopleActivity } from "@/lib/db/peopleActivity";
import { fetchCurrentlyWatching } from "@/lib/db/home";
import { fetchSaves } from "@/lib/db/upNext";
import { dayPartOf } from "@/lib/people/home";
import { lastNightIntent } from "@/lib/people/lastNight";
import { todayIso } from "@/utils/viewings";
import WatchingQueue from "./WatchingQueue";
import PeopleThisWeek from "./PeopleThisWeek";
import SomethingNew from "./SomethingNew";
import TonightHero from "./TonightHero";
import MorningAfter, { readMorningAnswered } from "./MorningAfter";
import YearReady from "./YearReady";
import FirstWeek from "./FirstWeek";
import { PassCard, RequestCard } from "./WaitingCards";
import { fetchDecidedLastNight, fetchTitleFacts, fetchTonightOverlap } from "./reads";
import { heroFrom, lastNightWindow, pickAlone, pickMorning, tonightCandidates, tonightOffers, yesterdayOf } from "./picks";
import { useClock, useWide } from "./useClock";
import { card, darkPill, outlinePill } from "./parts";

/**
 * Home (BUILD_PLAN.md phase 4; the Home, HomePhone and HomeMorning boards).
 *
 * It opens on a film. Which one matches the hour, and says only what is
 * true: in the evening, a title you and someone close both saved; the morning
 * after, last night's plan if it hasn't been logged; otherwise one of your
 * own, lined up or part-way through or saved (./picks.ts). Then what you're
 * watching (where Up next went), who's waiting on you, your people this week
 * — a list that ends — and something new to watch. Today's game and the year
 * sit beside your people on a computer.
 *
 * Everything is read in the browser under the viewer's own RLS, and the
 * device's clock decides the first card, so the cached page around it is the
 * same for everyone and costs no server work. The two hour-bound checks are
 * one small read each, made only at their hour (./reads.ts).
 */
type Waiting = { kind: "request"; request: Request; at: string } | { kind: "pass"; pass: Pass & { person: RoomPerson }; at: string };

const WAITING = 4;

export default function HomeV2() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const region = (user?.watch_region || "US").toUpperCase();
  const { getStatus } = useContext(UserPrefrenceContext);

  const { data: list, mutate } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  // Whose week it is: the people you have something with, and everyone you follow — following someone is asking to see this.
  const circle = useMemo(() => {
    const all = [...(list?.people ?? []).map((p) => p.person), ...(list?.follows ?? [])];
    return [...new Map(all.map((p) => [p.id, p])).values()].slice(0, 40);
  }, [list]);
  const ids = useMemo(() => circle.map((p) => p.id), [circle]);
  const { data: activity } = useSWR(me && list ? ["people-activity", me, ids.join(",")] : null, () => fetchPeopleActivity(ids), { revalidateOnFocus: false });
  // A failed read is an empty shelf, not a page that never finishes loading.
  const { data: watchingRead, error: watchingError } = useSWR(me ? ["watching", me] : null, () => fetchCurrentlyWatching(me!), { revalidateOnFocus: false });
  const watching = useMemo(() => watchingRead ?? (watchingError ? [] : undefined), [watchingRead, watchingError]);
  // The Log it sheet's own cache entry: a title logged there leaves the shelf here.
  const { data: savesRead, error: savesError } = useSWR(me ? ["saves", me, region] : null, () => fetchSaves(me!, region), { revalidateOnFocus: false });
  const saves = useMemo(() => savesRead ?? (savesError ? [] : undefined), [savesRead, savesError]);

  // The device's clock, read once: the first card does not change under you.
  const [now] = useState(() => new Date());
  const part = dayPartOf(now.getHours());
  const yesterday = yesterdayOf(now);

  /* Evening: is it on someone close's Watch later too? One read, only in the evening. */
  const people = useMemo(() => (list?.people ?? []).map((p) => p.person), [list]);
  const candidates = useMemo(() => (saves ? tonightCandidates(people, saves) : []), [people, saves]);
  const items = useMemo(() => (saves ?? []).slice(0, 150).map((s) => s.itemId), [saves]);
  const overlapKey = me && part === "evening" && saves && list && candidates.length && items.length ? ["tonight-overlap", me, candidates.join(","), items.join(",")] : null;
  const { data: overlap, error: overlapError } = useSWR(overlapKey, () => fetchTonightOverlap(candidates, items), { revalidateOnFocus: false });

  /* Morning: was something decided last night? One read, only in the morning. */
  const { data: decided, error: decidedError } = useSWR(me && part === "morning" ? ["decided-last-night", me, yesterday] : null, () => fetchDecidedLastNight(me!, lastNightWindow(now)), {
    revalidateOnFocus: false,
  });
  const [answered] = useState(() => (typeof window === "undefined" ? new Set<string>() : readMorningAnswered()));
  const [opened] = useState(() => (part === "morning" && typeof window !== "undefined" ? lastNightIntent(now) : null));

  // Year and length for the saves and the passes on screen: one read (./reads.ts).
  const passes = useMemo(() => (list?.passesToMe ?? []).slice(0, 10), [list]);
  const factIds = useMemo(() => [...new Set([...items, ...passes.map((p) => p.itemId)])], [items, passes]);
  const { data: facts } = useSWR(saves && list && factIds.length ? ["title-facts", factIds.join(",")] : null, () => fetchTitleFacts(factIds), { revalidateOnFocus: false });

  // Arriving from Up next (`/app#watching`): the queue is drawn after the page, so scroll once it's there.
  const ready = !!list && !!saves && !!watching;
  useEffect(() => {
    if (ready && window.location.hash === "#watching") document.getElementById("watching")?.scrollIntoView();
  }, [ready]);

  // The first card is decided before the page is drawn, so it never arrives late and pushes everything down.
  const topSettled =
    !!saves && !!watching && (part === "evening" ? !overlapKey || overlap !== undefined || !!overlapError : part === "morning" ? decided !== undefined || !!decidedError : true);

  if (status === "anon") return <SignedOutDoor />;
  if (status !== "ok" || !list || !saves || !watching || !topSettled) return <HomeSkeleton film={status === "ok"} />;

  const username = user?.username ?? null;
  const firstWeek = circle.length < 3;
  const peopleById = new Map(circle.map((p) => [p.id, p]));
  const self = username ? { username, avatarUrl: user?.avatar_url ?? null } : null;
  const today = todayIso();

  const titles = new Map<string, { name: string; image: string | null }>();
  for (const w of watching) titles.set(`${w.item_type === "tv" ? "tv" : "movie"}:${w.item_id}`, { name: w.item_name, image: w.image_url });
  for (const s of saves) titles.set(`${s.itemType}:${s.itemId}`, { name: s.itemName, image: s.imageUrl });
  const morning =
    part === "morning" ? pickMorning({ session: decided ?? null, saves, opened, titles, yesterday, statusOf: (id, type) => getStatus(id, type), answered }) : null;

  const offers = part === "evening" ? tonightOffers({ me: me!, saves, overlap: overlap ?? [], people, today }) : [];
  const pick = offers[0] ? heroFrom(offers[0]) : pickAlone({ saves, watching, today, now });
  // Nothing at all yet: a welcome and where to start, instead of a film.
  const brandNew = !pick && !morning && list.diaryEmpty && circle.length === 0;
  const hero = { offers, saves, facts, me: self, people, evening: part === "evening", dayPart: part === "morning" ? "Good morning" : now.getHours() < 5 ? "Late tonight" : "Good afternoon" };

  const waiting: Waiting[] = [
    ...list.requests.map((r) => ({ kind: "request" as const, request: r, at: r.at })),
    ...passes.map((p) => ({ kind: "pass" as const, pass: p, at: p.at })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const shownWaiting = waiting.slice(0, WAITING);

  return (
    <div className="flex w-full flex-col pb-16">
      <h1 className="sr-only">Home</h1>
      <PhoneBar>
        <PhoneClock />
        <button type="button" onClick={openQuickSearch} aria-haspopup="dialog" aria-label="Search" className="bar-disc grid size-11 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover">
          <Search className="size-5.5" aria-hidden />
        </button>
      </PhoneBar>

      {/* Home opens on a film, unless there is nothing here at all. */}
      {morning ? <MorningAfter pick={morning} yesterday={yesterday} me={self} /> : pick ? <TonightHero pick={pick} {...hero} /> : brandNew ? null : <CinemaHero {...hero} />}

      <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-gutter pt-8 md:gap-18 md:pt-14">
        {me && !brandNew && (
          <WatchingQueue me={me} username={username} watching={watching} saves={saves} facts={facts} friendsWatching={activity?.watching ?? []} people={peopleById} />
        )}

        <div className="flex flex-wrap items-start gap-x-12 gap-y-10 md:gap-y-18">
          <div className="flex min-w-0 grow-999 basis-150 flex-col gap-10 max-md:basis-full md:gap-18">
            {/* Who's waiting? Sent to you by your people. */}
            {(shownWaiting.length > 0 || people.length > 0) && (
              <section id="waiting-list" aria-labelledby="waiting-h" className="scroll-mt-24">
                <h2 id="waiting-h" className="text-2xl text-ink-0 md:text-3xl">
                  Waiting on you
                </h2>
                <p className="mb-3 mt-1 text-sm text-ink-500 md:mb-5">Sent to you by your people. Nothing here expires; answer when you like.</p>
                {shownWaiting.length > 0 ? (
                  <ul className="grid gap-3 md:gap-4 lg:grid-cols-2">
                    {shownWaiting.map((w) =>
                      w.kind === "request" ? (
                        <RequestCard key={w.request.kind === "follow" ? `f${w.request.id}` : `w${w.request.viewingId}`} request={w.request} onDone={() => void mutate()} />
                      ) : (
                        <PassCard key={`p${w.pass.id}`} pass={w.pass} facts={facts?.get(`${w.pass.itemType}:${w.pass.itemId}`)} status={getStatus(w.pass.itemId, w.pass.itemType)} />
                      ),
                    )}
                  </ul>
                ) : (
                  <p className="rounded-card border border-dashed border-line-strong px-4 py-5 text-sm text-ink-400 md:px-6">Nothing waiting on you right now. When someone passes you a film, it&apos;s here with their name on it.</p>
                )}
                {waiting.length > shownWaiting.length && (
                  <Link href="/app/people/rooms" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
                    The rest are in your rooms
                    <ChevronRight className="size-3.5" aria-hidden />
                  </Link>
                )}
                {me && <AsksForYou me={me} />}
              </section>
            )}

            {/* What's new with your people? A list that ends. */}
            {firstWeek ? (
              <FirstWeek username={username} named={list.named} people={circle} welcome={brandNew} diaryEmpty={list.diaryEmpty} />
            ) : (
              <PeopleThisWeek viewings={activity?.viewings ?? []} earlier={activity?.earlier ?? []} loading={!activity} people={peopleById} />
            )}
          </div>

          <aside aria-label="Today's game and your year" className="flex min-w-0 grow basis-85 flex-col gap-4 max-md:basis-full">
            {/* It loads nothing until it is near the screen (BUILD_PLAN.md phase 6). */}
            <TodayCard />
            {/* Mid-December to mid-January only: the year's story is ready. */}
            {me && <YearReady me={me} username={username} />}
            <MoreInPlay />
            {/* A library with people but no diary: the two ways to fill it. */}
            {list.diaryEmpty && !firstWeek && <FillDiary />}
          </aside>
        </div>

        {me && <SomethingNew me={me} />}

        <p className="text-xs text-ink-500">Data and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Where to watch from JustWatch.</p>
      </div>
    </div>
  );
}

/** Nothing saved and nothing on the go, but not a new account: the busiest film in cinemas where you are. */
function CinemaHero(props: Omit<React.ComponentProps<typeof TonightHero>, "pick">) {
  const { films } = useInCinemas();
  const film = films?.find((f) => f.backdropPath);
  if (!film) return null;
  return (
    <TonightHero
      {...props}
      pick={{ title: { itemId: String(film.id), itemType: "movie", itemName: film.title, imageUrl: film.posterPath }, person: null, why: "cinema", reason: "Nothing on your Watch later yet. Save a film from its page and Home opens on it." }}
    />
  );
}

/** "WED · 8:40 PM" at the right of the phone's bar (HomePhone board). */
function PhoneClock() {
  const now = useClock();
  if (!now) return null;
  return (
    <time dateTime={now.toISOString()} className="font-mono text-xs uppercase tracking-wider text-ink-500">
      {now.toLocaleDateString("en-GB", { weekday: "short" })} · {now.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}
    </time>
  );
}

const GAMES = [
  { href: "/app/play/who", name: "Who said it?", what: "Guess which friend wrote the take" },
  { href: "/app/play/chain", name: "Cast chain", what: "Link two films through their actors" },
];

function MoreInPlay() {
  return (
    <div className={`px-4 py-1 ${card}`}>
      <p className="pb-1 pt-3 font-mono text-xs uppercase tracking-wider text-ink-500">More in Play</p>
      <ul className="divide-y divide-line">
        {GAMES.map((g) => (
          <li key={g.href}>
            <Link href={g.href} className="group flex min-h-12 items-center justify-between gap-3 py-2 text-sm text-ink-400">
              <span>
                <strong className="font-semibold text-ink-0 group-hover:underline group-hover:underline-offset-4">{g.name}</strong> {g.what}
              </span>
              <ChevronRight className="size-3.5 shrink-0 text-ink-500" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FillDiary() {
  return (
    <section aria-label="Your diary" className={`flex flex-col gap-1 p-4 ${card}`}>
      <p className="font-semibold text-ink-0">Add what you&apos;ve already seen</p>
      <p className="text-sm text-ink-400">Tap through popular films and mark them in a minute, or bring your history from Letterboxd, Trakt, TV Time, IMDb or Netflix.</p>
      <span className="mt-2.5 flex flex-wrap gap-2">
        <Link href="/app?log=many" className={darkPill}>
          Mark films fast
        </Link>
        <Link href="/app/import" className={outlinePill}>
          Import history
        </Link>
      </span>
    </section>
  );
}

/** Signed out on /app: the front door's one screen; `/` has the full door. */
function SignedOutDoor() {
  return (
    <div className="mx-auto grid w-full max-w-read gap-6 px-4 py-16 sm:py-24">
      <Mark withName={false} size="lg" />
      <h1 className="text-4xl leading-tight text-ink-0 sm:text-5xl">Keep the films you watch, and the people you watch them with.</h1>
      <ul className="grid gap-2 text-base text-ink-400">
        <li>Log what you watch in one tap, and who you watched it with.</li>
        <li>See what your friends love, and pass them a film.</li>
        <li>Decide tonight&apos;s film together.</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Link href="/signup" className="btn-primary min-h-11 px-5 text-sm">
          Create an account
        </Link>
        <Link href="/login?next=/app" className={outlinePill}>
          Sign in
        </Link>
      </div>
      <p className="text-sm text-ink-500">Bring your history from Letterboxd, Trakt, TV Time, IMDb or Netflix.</p>
    </div>
  );
}

/**
 * Home while it reads. Signed in on a computer it is the film's dark band
 * first, already up under the bar, so the film arriving moves nothing.
 */
function HomeSkeleton({ film }: { film: boolean }) {
  const wide = useWide();
  return (
    <div className="flex w-full flex-col pb-16" aria-hidden>
      {film && <div data-theme="dark" data-film-top={wide || undefined} className="mx-4 mt-1 h-108 rounded-card bg-page md:mx-0 md:mt-0 md:h-160 md:rounded-none" />}
      <div className="mx-auto grid w-full max-w-app gap-5 px-gutter pt-8 md:pt-14">
        <div className="h-8 w-56 rounded-full bg-hover" />
        <div className="h-56 rounded-card bg-hover md:h-120" />
      </div>
    </div>
  );
}
