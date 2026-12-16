"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Mark from "@components/ds/Mark";
import RequestRow from "@components/rooms/RequestRow";
import AsksForYou from "@components/rooms/AsksForYou";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchRoomList, type Pass, type Request, type RoomPerson } from "@/lib/db/rooms";
import { fetchPeopleActivity } from "@/lib/db/peopleActivity";
import { fetchCurrentlyWatching } from "@/lib/db/home";
import { fetchSaves } from "@/lib/db/upNext";
import { dayPartOf } from "@/lib/people/home";
import { lastNightIntent } from "@/lib/people/lastNight";
import { todayIso } from "@/utils/viewings";
import NewOnYourServices from "@components/home/NewOnYourServices";
import WatchingQueue from "./WatchingQueue";
import PeopleThisWeek from "./PeopleThisWeek";
import SomethingNew from "./SomethingNew";
import TonightHero from "./TonightHero";
import MorningAfter, { readMorningAnswered } from "./MorningAfter";
import YearReady from "./YearReady";
import TodayCard from "@components/play/TodayCard";
import { fetchDecidedLastNight, fetchTonightOverlap } from "./reads";
import { lastNightWindow, pickMorning, pickTonight, tonightCandidates, yesterdayOf } from "./picks";
import { NextStep, PassRow, buttonClass, inviteSomeone } from "./parts";

/**
 * Home (BUILD_PLAN.md phase 4; the Home, HomePhone and HomeMorning boards).
 *
 * The first card matches the hour, and only with something real behind it:
 * in the evening, Tonight — two people who both want the same title; the
 * morning after, last night's plan if it hasn't been logged. Then what you're
 * watching (where Up next went), who's waiting on you, your people this week
 * — a list that ends — and something new to watch. Today's game sits beside
 * your people on a computer.
 *
 * Everything is read in the browser under the viewer's own RLS, and the
 * device's clock decides the first card, so the cached page around it is the
 * same for everyone and costs no server work. The two hour-bound checks are
 * one small read each, made only at their hour (./reads.ts).
 */
type Waiting = { kind: "request"; request: Request; at: string } | { kind: "pass"; pass: Pass & { person: RoomPerson }; at: string };

export default function HomeV2() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const region = (user?.watch_region || "US").toUpperCase();
  const { getStatus } = useContext(UserPrefrenceContext);

  const { data: list, mutate } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const ids = useMemo(() => (list?.people ?? []).slice(0, 24).map((p) => p.person.id), [list]);
  const { data: activity } = useSWR(me && list ? ["people-activity", me, ids.join(",")] : null, () => fetchPeopleActivity(ids), { revalidateOnFocus: false });
  const { data: watching } = useSWR(me ? ["watching", me] : null, () => fetchCurrentlyWatching(me!), { revalidateOnFocus: false });
  // The Log it sheet's own cache entry: a title logged there leaves the shelf here.
  const { data: savesRead, error: savesError } = useSWR(me ? ["saves", me, region] : null, () => fetchSaves(me!, region), { revalidateOnFocus: false });
  // A failed read is an empty shelf, not a page that never finishes loading.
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

  // Arriving from Up next (`/app#watching`): the queue is drawn after the page, so scroll once it's there.
  const ready = !!list && !!saves;
  useEffect(() => {
    if (ready && window.location.hash === "#watching") document.getElementById("watching")?.scrollIntoView();
  }, [ready]);

  // The first card is decided before the page is drawn, so it never arrives late and pushes everything down.
  const topSettled =
    part === "evening" ? !!saves && (!overlapKey || overlap !== undefined || !!overlapError) : part === "morning" ? !!saves && (decided !== undefined || !!decidedError) : true;

  if (status === "anon") return <SignedOutDoor />;
  if (status !== "ok" || !list || !topSettled) return <HomeSkeleton />;

  const firstWeek = people.length < 3;
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const self = user?.username ? { username: user.username, avatarUrl: user.avatar_url ?? null } : null;

  const tonight = part === "evening" && saves ? pickTonight({ me: me!, saves, overlap: overlap ?? [], people, today: todayIso() }) : null;
  const titles = new Map<string, { name: string; image: string | null }>();
  for (const w of watching ?? []) titles.set(`${w.item_type === "tv" ? "tv" : "movie"}:${w.item_id}`, { name: w.item_name, image: w.image_url });
  for (const s of saves ?? []) titles.set(`${s.itemType}:${s.itemId}`, { name: s.itemName, image: s.imageUrl });
  const morning =
    part === "morning" && saves && (decided !== undefined || decidedError)
      ? pickMorning({ session: decided ?? null, saves, opened, titles, yesterday, statusOf: (id, type) => getStatus(id, type), answered })
      : null;

  const waiting: Waiting[] = [
    ...list.requests.map((r) => ({ kind: "request" as const, request: r, at: r.at })),
    ...list.passesToMe.slice(0, 10).map((p) => ({ kind: "pass" as const, pass: p, at: p.at })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const shownWaiting = waiting.slice(0, 4);

  // Today's game (BUILD_PLAN.md phase 6): beside your people on a computer,
  // after them on a phone. It loads nothing until it is near the screen.
  const game = <TodayCard />;
  // A new library: two ways to fill it — tap through films, or bring a diary from elsewhere with its dates.
  const beside = list.diaryEmpty ? (
    <NextStep
      title="Add what you've already seen"
      body="Tap through popular films and mark them in a minute, or bring your history from Letterboxd, Trakt, TV Time, IMDb or Netflix."
      action={
        <span className="flex flex-wrap gap-2">
          <Link href="/app?log=many" className={buttonClass.primary}>
            Mark films fast
          </Link>
          <Link href="/app/import" className={buttonClass.quiet}>
            Import history
          </Link>
        </span>
      }
    />
  ) : null;

  return (
    <div className="flex w-full flex-col pb-16">
      <h1 className="sr-only">Home</h1>

      {/* The first card matches the hour, or there isn't one. */}
      {morning ? (
        <MorningAfter pick={morning} yesterday={yesterday} me={self} />
      ) : tonight ? (
        <TonightHero pick={tonight} me={self} week={activity?.viewings ?? []} people={peopleById} />
      ) : null}

      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        {!morning && !tonight && (
          <p className="-mb-10 font-mono text-xs uppercase tracking-wider text-accent">
            {part === "morning" ? "Good morning" : part === "evening" ? "Good evening" : "Hello"}
            {user?.username ? `, ${user.username}` : ""}
          </p>
        )}

        {/* Mid-December to mid-January only: the year's story is ready. */}
        {me && <YearReady me={me} username={user?.username ?? null} />}

        {me && (
          <WatchingQueue me={me} username={user?.username ?? null} watching={watching} saves={saves} friendsWatching={activity?.watching ?? []} people={peopleById} />
        )}

        <div className="flex flex-wrap items-start gap-x-12 gap-y-16">
          <div className="flex min-w-0 grow-999 basis-150 flex-col gap-16">
            {/* Who's waiting? Sent to you by your people. */}
            {(shownWaiting.length > 0 || people.length > 0) && (
              <section id="waiting-list" aria-labelledby="waiting-h" className="scroll-mt-24">
                <h2 id="waiting-h" className="font-display text-3xl text-ink-0">
                  Waiting on you
                </h2>
                <p className="mb-5 mt-1 text-sm text-ink-500">Sent to you by your people. Nothing here expires; answer when you like.</p>
                {shownWaiting.length > 0 ? (
                  <ul className="divide-y divide-line rounded-card border border-line-strong bg-raised">
                    {shownWaiting.map((w) =>
                      w.kind === "request" ? (
                        <RequestRow key={w.request.kind === "follow" ? `f${w.request.id}` : `w${w.request.viewingId}`} request={w.request} onDone={() => void mutate()} />
                      ) : (
                        <PassRow key={`p${w.pass.id}`} pass={w.pass} />
                      ),
                    )}
                  </ul>
                ) : (
                  <p className="rounded-card border border-line bg-raised px-4 py-4 text-sm text-ink-400">Nothing waiting on you right now.</p>
                )}
                {waiting.length > shownWaiting.length && (
                  <Link href="/app/people" className="mt-4 inline-flex min-h-11 items-center text-sm text-ink-400 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                    The rest are in People
                  </Link>
                )}
                {me && (
                  <div className="mt-8">
                    <AsksForYou me={me} />
                  </div>
                )}
              </section>
            )}

            {/* What's new with your people? A list that ends. */}
            {firstWeek ? (
              <FirstWeek username={user?.username ?? null} named={list.named} people={people} />
            ) : (
              <PeopleThisWeek viewings={activity?.viewings ?? []} people={peopleById} />
            )}
          </div>

          {(game || beside) && (
            <aside aria-label="Beside your people" className="flex min-w-0 grow basis-80 flex-col gap-10">
              {game}
              {beside}
            </aside>
          )}
        </div>

        {me && (
          <div className="flex flex-col gap-10">
            <SomethingNew me={me} />
            <NewOnYourServices />
          </div>
        )}

        <p className="text-xs text-ink-500">Data and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </div>
  );
}

function FirstWeek({ username, named, people }: { username: string | null; named: { name: string; viewings: number }[]; people: RoomPerson[] }) {
  return (
    <section aria-labelledby="first-people" className="flex flex-col gap-4">
      <div>
        <h2 id="first-people" className="font-display text-3xl text-ink-0">
          Who do you watch with?
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-400">letsee is for the films you watch and the people you watch them with. Start with one person.</p>
      </div>
      {people.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/app/people/${encodeURIComponent(p.username)}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-raised pl-1 pr-4 text-sm text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover">
                <Avatar src={p.avatarUrl} name={p.username} size={32} />
                {p.username}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void inviteSomeone(username)} className={buttonClass.primary}>
          Invite someone
        </button>
        <Link href="/app/people/find" className={buttonClass.quiet}>
          Find people you know
        </Link>
      </div>
      {named.length > 0 && (
        <div className="rounded-card border border-line-strong px-4 py-3">
          <p className="text-xs font-medium text-ink-500">Names you&apos;ve watched with</p>
          <ul className="mt-2 divide-y divide-line">
            {named.slice(0, 5).map((n) => (
              <li key={n.name} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-base text-ink-0">
                  {n.name} <span className="text-sm text-ink-500">· {n.viewings === 1 ? "one film" : `${n.viewings} films`}</span>
                </span>
                <button type="button" onClick={() => void inviteSomeone(username)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0">
                  Invite
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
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
        <Link href="/signup" className={buttonClass.primary}>
          Create an account
        </Link>
        <Link href="/login?next=/app" className={buttonClass.quiet}>
          Sign in
        </Link>
      </div>
      <p className="text-sm text-ink-500">Bring your history from Letterboxd, Trakt, TV Time, IMDb or Netflix.</p>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-app gap-8 px-4 pb-16 pt-10 sm:px-6 lg:px-8" aria-hidden>
      <div className="h-8 w-40 rounded-full bg-hover" />
      <div className="h-72 rounded-card bg-hover" />
      <div className="grid gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 rounded-card bg-hover" />
        ))}
      </div>
    </div>
  );
}
