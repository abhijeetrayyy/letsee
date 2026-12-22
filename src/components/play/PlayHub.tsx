"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import useSWR from "swr";
import { ChevronLeft, ChevronRight, Play as PlayMark } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import YearCard from "@components/profile/YearCard";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { dayLong, dayShort, dayTag, useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { useDayResults, type PlayPerson } from "@/lib/play/results";
import { useRoomPeople } from "@/lib/play/people";
import { findWhoRooms, type WhoRoom } from "@/lib/play/who";
import { pickRound } from "@/lib/play/round";
import { FRAME_START, frameDone, stateFromScore, type FrameState } from "@/lib/play/frame";
import { CHAIN_START, chainDone, type ChainState } from "@/lib/play/chain";
import { chainDid, frameDid, frameDidShort } from "@/lib/play/copy";
import type { ChainPuzzle, FramePuzzle } from "@/lib/play/types";
import { tonightHref } from "@/lib/people/tonight";
import { fetchYearCard, type YearCardData } from "@/lib/profile/yearCardData";
import { buildYearCard, cardSummary, fillOneTonight, type Tonight, type YearCard as Card } from "@/utils/yearCard";
import { ChainArt, ChainThumb, DecideArt, DecideThumb, StubPile, WhoArt, WhoThumb, YearGrid } from "./art";
import { ClueTrack, FrameStill, OnFilm, PeopleList } from "./parts";

type Results = ReturnType<typeof useDayResults>;
type Me = { id: string; username: string | null; avatarUrl: string | null };

/**
 * Play (boards Play, PlayPhone): games you play with your people, on the dark
 * from top to bottom.
 *
 * Today's Frame of the day as one big card; the three games you play with
 * your people, each under a picture of itself; this year's two collections;
 * and the awards ballot, which opens later. The year card opens in place at
 * `#card` (board YearCard), so its way back is Play.
 *
 * Every read is the browser's own, under RLS, and the puzzles are a static
 * chunk: the page itself is static.
 */
export default function PlayHub() {
  const day = useLocalDay();
  const { user, ready } = useAuth();
  const me: Me | null = user?.id ? { id: user.id, username: user.username ?? null, avatarUrl: user.avatar_url ?? null } : null;
  const { frame, chain, loading } = usePuzzleDay(day);
  const results = useDayResults(day, me?.id ?? null);
  const people = useRoomPeople(me?.id ?? null, true);
  const { data: whoRooms } = useSWR(me ? ["play-who-rooms", me.id] : null, ([, id]: [string, string]) => findWhoRooms(id), { revalidateOnFocus: false });
  const year = day ? Number(day.slice(0, 4)) : null;
  // The same key as the card itself (profile/YearCard), so opening it reads nothing again.
  const { data: yearData } = useSWR(me && year ? ["year-card", me.id, year, true] : null, ([, id, y]: [string, string, number, boolean]) => fetchYearCard(id, y, true), {
    revalidateOnFocus: false,
  });
  const card = useMemo(() => (yearData && year ? buildYearCard(year, yearData.viewings, yearData.facts) : null), [yearData, year]);
  const tonight = useMemo(() => (card && yearData ? fillOneTonight(card, yearData.tonight) : null), [card, yearData]);
  const cardView = useCardView();
  const showCard = cardView.open && !!me?.username && !!year;

  return (
    <div data-theme="dark" data-film-top data-film-page className="min-h-screen w-full bg-page text-ink-300">
      {showCard && me?.username && year ? (
        <div className="mx-auto max-w-read px-4 pb-24 sm:px-6">
          <div className="flex h-14 items-center lg:h-20">
            <button type="button" onClick={cardView.close} className="-ml-1.5 inline-flex min-h-11 items-center gap-1 pr-3 text-base font-medium text-ink-0 hover:text-ink-300">
              <ChevronLeft className="size-5" aria-hidden />
              Play
            </button>
          </div>
          <YearCard userId={me.id} username={me.username} year={year} isOwner eager page />
        </div>
      ) : (
        <>
          <header className="mx-auto max-w-app px-gutter pb-7.5 pt-2.5 lg:pb-10 lg:pt-14">
            <p className="hidden font-mono text-xs uppercase tracking-wider text-ink-400 lg:block">{day ? dayLong(day) : " "}</p>
            <div className="flex min-h-12 items-baseline justify-between gap-3 lg:mt-3 lg:min-h-0">
              <h1 className="text-4xl leading-tight text-ink-0 lg:text-6xl lg:leading-none">Play</h1>
              <span className="font-mono text-xs uppercase tracking-wider text-ink-500 lg:hidden">{day ? dayTag(day) : ""}</span>
            </div>
            <p className="max-w-read text-base text-ink-400 lg:mt-3 lg:text-lg">
              <span className="lg:hidden">Games with your people. Nothing to keep up with, nothing to lose.</span>
              <span className="hidden lg:inline">Games you play with your people. A score lives inside one round, then turns into a moment in your rooms. Nothing here counts days.</span>
            </p>
          </header>

          <section aria-label="Today's Frame of the day" className="mx-auto max-w-app px-gutter">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-wider text-ink-400 lg:hidden">Today</h2>
            {!day || loading ? (
              <div className="h-96 rounded-card border border-line-strong bg-raised lg:h-130" aria-hidden />
            ) : frame ? (
              <Today day={day} frame={frame} me={me} results={results} people={people} />
            ) : (
              <p className="text-base text-ink-400">No frame today. New ones are on their way.</p>
            )}
          </section>

          <section aria-labelledby="play-together" className="mx-auto max-w-app px-gutter pt-7.5 lg:pt-18">
            <h2 id="play-together" className="text-2xl text-ink-0 lg:text-3xl">
              Play with your people
            </h2>
            <p className="mt-1.5 hidden text-base text-ink-400 lg:block">When a round ends it can land in a room as a moment, never a scoreboard.</p>
            <div className="mt-3 grid gap-3 lg:mt-5 lg:grid-cols-3 lg:gap-5">
              <WhoCard rooms={whoRooms} day={day} me={me} />
              {chain && day && <ChainCard day={day} chain={chain} signedIn={!!me} results={results} />}
              <DecideCard me={me} people={people} saved={yearData?.tonight ?? []} />
            </div>
            {ready && !me && (
              <p className="mt-5 text-base text-ink-400">
                <Link href={`/login?next=${encodeURIComponent("/app/play")}`} className="font-medium text-accent underline decoration-line-input underline-offset-4">
                  Sign in
                </Link>{" "}
                to see how your people did, and to play Who said it? with a group.
              </p>
            )}
          </section>

          {me?.username && year && <ThisYear username={me.username} year={year} data={yearData} card={card} tonight={tonight} onOpenCard={cardView.opening} />}

          <Awards me={me} people={people} />

          <div className="mt-7.5 border-line-strong pb-24 lg:mt-20 lg:border-t lg:pb-12">
            <p className="mx-auto max-w-app text-balance px-gutter text-center text-sm text-ink-500 lg:pt-8">Scores stay inside one round. Nothing here counts days or puts your people in order.</p>
          </div>
        </>
      )}
    </div>
  );
}

/* ── Today ─────────────────────────────────────────────────────────────── */

/** One card: the frame filling its left side, and the way into the game beside it. On a phone, the frame on top. */
function Today({ day, frame, me, results, people }: { day: string; frame: FramePuzzle; me: Me | null; results: Results; people: PlayPerson[] }) {
  const [stored] = useStored<FrameState>(`play:frame:${day}`, FRAME_START);
  const { mine, theirs } = results.forGame("frame");
  const state = !frameDone(stored) && mine ? stateFromScore(mine.score) : stored;
  const done = frameDone(state);
  const started = !done && (state.clue > 1 || state.wrong.length > 0);
  // Only when results can be read; otherwise everyone would look as if they hadn't played.
  const waiting = results.available ? people.filter((p) => !theirs.some((t) => t.person.id === p.id)).slice(0, Math.max(0, 3 - theirs.length)) : [];
  const shown = theirs.slice(0, 4);
  const enter = done ? "See how everyone did" : started ? `Carry on: clue ${state.clue} of 5` : "Play today's frame";
  const said = done ? (state.solvedAt ? `You got it on clue ${state.solvedAt}.` : "It got away today.") : started ? "Your round is waiting." : "You haven't played today.";

  return (
    <div className="grid overflow-hidden rounded-card border border-line-strong bg-raised lg:grid-cols-[minmax(0,1fr)_28.75rem]">
      <div className="relative h-47.5 sm:h-80 lg:h-auto lg:min-h-130">
        {/* The button is the way in for the keyboard; the picture is one more place to press. */}
        <Link href="/app/play/frame" tabIndex={-1} aria-label={enter} className="absolute inset-0 block">
          <FrameStill puzzle={frame} cropped={!done} eager fill alt={done ? "Today's frame" : "Today's first clue: a tight crop of one frame from a film"} />
        </Link>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-t from-page/90 to-transparent to-55% lg:from-page/70 lg:to-30%" />
        <OnFilm mono className="pointer-events-none absolute left-3 top-3 lg:bottom-5.5 lg:left-6 lg:top-auto">
          {done ? (
            "The whole frame"
          ) : (
            <>
              Clue 1 of 5<span className="hidden whitespace-pre lg:inline"> · a tight crop</span>
            </>
          )}
        </OnFilm>
        <h3 className="pointer-events-none absolute bottom-3 left-4 font-display text-3xl font-medium text-ink-0 lg:hidden">Frame of the day</h3>
      </div>

      <div className="flex flex-col gap-3.5 px-4 pb-4 pt-3.5 lg:justify-center lg:gap-5 lg:px-10 lg:py-9">
        <div className="hidden lg:block">
          <p className="font-mono text-xs uppercase tracking-wider text-accent">Today · Frame of the day</p>
          <h2 className="mt-2.5 text-4xl leading-tight text-ink-0">Name the film from one frame</h2>
          <p className="mt-2.5 text-pretty text-base text-ink-400">
            Five clues, one at a time: a tight crop, the whole frame, the year and genres, a face from the cast, the tagline. A wrong guess opens the next clue.
          </p>
        </div>
        <p className="text-pretty text-base text-ink-400 lg:hidden">Name the film from one frame. Five clues, one at a time. A wrong guess opens the next.</p>

        <ClueTrack state={state} className="hidden w-56 lg:grid" />

        {me && (shown.length > 0 || waiting.length > 0) && (
          <>
            <div className="hidden lg:block">
              <PeopleList rows={shown} waiting={waiting} line={frameDid} label="How your people did today" clues aside={() => <span className="shrink-0 text-sm text-ink-500">open till midnight</span>} />
            </div>
            <ul aria-label="How your people did today" className="flex flex-wrap gap-2 lg:hidden">
              {shown.map(({ person, score }) => (
                <PersonPill key={person.id} person={person}>
                  <span className="shrink-0 font-semibold text-accent">{frameDidShort(score)}</span>
                </PersonPill>
              ))}
              {waiting.map((person) => (
                <PersonPill key={person.id} person={person}>
                  <span className="shrink-0">not yet</span>
                </PersonPill>
              ))}
            </ul>
          </>
        )}
        {me && results.loaded && results.available && !shown.length && !waiting.length && <p className="text-sm text-ink-400">None of your people have played today&apos;s frame yet.</p>}

        <div className="flex flex-col gap-3 lg:items-start">
          <Link href="/app/play/frame" className="btn-primary h-12.5 px-6 text-base">
            {!done && <PlayMark className="size-3.5 fill-current" aria-hidden />}
            {enter}
            {done && <ChevronRight className="size-4" aria-hidden />}
          </Link>
          <p className={`text-center text-sm text-ink-500 ${done || started ? "" : "hidden lg:block"}`}>{said}</p>
        </div>
      </div>
    </div>
  );
}

function PersonPill({ person, children }: { person: PlayPerson; children: React.ReactNode }) {
  return (
    <li className="flex h-8 max-w-full items-center gap-2 rounded-full border border-line-strong bg-page pl-1 pr-3 text-sm text-ink-400">
      <Avatar src={person.avatarUrl} name={person.username} size={24} />
      <span className="min-w-0 truncate text-ink-0">{person.username}</span>
      <span aria-hidden>·</span>
      {children}
    </li>
  );
}

/* ── Play with your people ─────────────────────────────────────────────── */

/**
 * One game. On a wide screen a card: its picture on top, then what it is, how
 * today stands, and the way in. On a phone a row, all of it the way in, with
 * the picture small at the left.
 */
function Game({
  title,
  body,
  brief,
  meta,
  briefMeta = meta,
  href,
  cta,
  art,
  thumb,
}: {
  title: string;
  body: string;
  /** The same in fewer words, for the row on a phone. */
  brief: string;
  meta?: string | null;
  briefMeta?: string | null;
  href: string;
  cta: string;
  art: React.ReactNode;
  thumb: React.ReactNode;
}) {
  const state = "font-mono text-xs uppercase tracking-wide text-ink-500";
  return (
    <article className="overflow-hidden rounded-card border border-line-strong bg-raised lg:flex lg:flex-col">
      <Link href={href} className="flex items-center gap-3.5 p-3.5 transition-colors hover:bg-hover lg:hidden">
        <span aria-hidden className="grid w-16 shrink-0 place-items-center">
          {thumb}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <strong className="text-lg font-semibold leading-snug text-ink-0">{title}</strong>
          <span className="text-pretty text-sm text-ink-400">{brief}</span>
          {briefMeta && <span className={state}>{briefMeta}</span>}
        </span>
        <ChevronRight className="size-4.5 shrink-0 text-ink-500" aria-hidden />
      </Link>

      <div aria-hidden className="hidden h-55 shrink-0 border-b border-line-strong bg-page lg:block">
        {art}
      </div>
      <div className="hidden flex-1 flex-col gap-2 px-6 pb-6 pt-5 lg:flex">
        <h3 className="font-display text-2xl font-medium text-ink-0">{title}</h3>
        <p className="text-pretty text-base leading-normal text-ink-400">{body}</p>
        {meta && <p className={state}>{meta}</p>}
        <div className="mt-auto pt-3.5">
          <Link href={href} className="btn-secondary min-h-11 max-w-full px-4.5 text-sm">
            <span className="truncate">{cta}</span>
            <ChevronRight className="size-4 shrink-0" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}

const WHO_EMPTY = { at: 0, guesses: [] as string[] };

/** Who said it?, with the take you'd be asked next. Without a group to play it in, the card says what it needs. */
function WhoCard({ rooms, day, me }: { rooms: WhoRoom[] | undefined; day: string | null; me: Me | null }) {
  const room = rooms?.[0] ?? null;
  const [state] = useStored<{ at: number; guesses: string[] }>(room && day ? `play:who:${day}:${room.club.id}` : null, WHO_EMPTY);
  const round = useMemo(() => (room && day && me ? pickRound(room, day, me.id) : []), [room, day, me]);
  const total = round.length;
  const answered = state.guesses.filter(Boolean).length;
  const done = total > 0 && answered >= total;
  const started = answered > 0 && !done;
  const next = round[Math.min(state.at, Math.max(0, total - 1))] ?? null;
  const faces = room ? room.members.slice(0, 4).map((m) => ({ username: m.username, avatarUrl: m.avatarUrl })) : [];

  const game = {
    title: "Who said it?",
    body: "Read a take from your group, guess which friend wrote it. Five takes a round.",
    brief: "Read a take, guess which friend wrote it.",
    art: <WhoArt quote={next?.body ?? null} faces={faces} />,
    thumb: <WhoThumb faces={faces} />,
  };
  if (!room) {
    return <Game {...game} meta={me && !rooms ? null : "Played in a group room"} href="/app/play/who" cta={me && !rooms ? "Open the game" : "See what it needs"} />;
  }
  const at = `round ${Math.min(state.at + 1, total)} of ${total}`;
  return (
    <Game
      {...game}
      meta={`${room.club.name} · ${done ? "played today" : started ? `you're on ${at}` : "a new round today"}`}
      briefMeta={`${room.club.name} · ${done ? "played today" : started ? at : "a new round"}`}
      href={`/app/play/who?room=${encodeURIComponent(room.club.slug)}`}
      cta={done ? "See your round" : started ? "Carry on the round" : `Play with ${room.club.name}`}
    />
  );
}

function ChainCard({ day, chain, signedIn, results }: { day: string; chain: ChainPuzzle; signedIn: boolean; results: Results }) {
  const [stored] = useStored<ChainState>(`play:chain:${day}`, CHAIN_START);
  const { mine, theirs } = results.forGame("chain");
  const done = chainDone(stored) || !!mine;
  const started = !done && (stored.step > 1 || stored.wrong.length > 0);
  const first = signedIn ? theirs[0] : undefined;
  return (
    <Game
      title="Cast chain"
      body="Link two actors through films and the people in them, in as few films as you can."
      brief="Link two actors through films, in as few as you can."
      meta={`Today · ${chain.from.name} to ${chain.to.name}${first ? ` · ${first.person.username} ${chainDid(first.score)}` : ""}`}
      briefMeta={`${chain.from.name} to ${chain.to.name}`}
      href="/app/play/chain"
      cta={done ? "See your chain" : started ? "Carry on the chain" : "Start the chain"}
      art={<ChainArt chain={chain} />}
      thumb={<ChainThumb chain={chain} />}
    />
  );
}

/** Decide tonight, with whoever last passed you something you've still to watch, or whoever you talked to last. */
function DecideCard({ me, people, saved }: { me: Me | null; people: PlayPerson[]; saved: YearCardData["tonight"] }) {
  const pass = saved.find((s) => s.passedBy && people.some((p) => p.username === s.passedBy)) ?? null;
  const partner = people.find((p) => p.username === pass?.passedBy) ?? people[0] ?? null;
  const posters = saved.flatMap((s) => (s.imageUrl ? [s.imageUrl] : [])).slice(0, 3);
  // The one they passed you goes in front.
  const fan = pass?.imageUrl ? [pass.imageUrl, ...posters.filter((p) => p !== pass.imageUrl)].slice(0, 3) : posters;
  const others = partner ? `You and ${partner.username}` : "You and your people";
  return (
    <Game
      title="Decide tonight"
      body={`A duel. ${others} swipe the same picks; the first one you ${partner ? "both" : "all"} keep is tonight's film.`}
      brief={`A duel: ${others.charAt(0).toLowerCase()}${others.slice(1)} swipe the same picks. The first one you ${partner ? "both" : "all"} keep wins.`}
      meta={pass && partner ? `${partner.username} passed you ${pass.itemName}` : null}
      href={partner ? tonightHref([partner.username]) : "/app/tonight"}
      cta={partner ? `Start a duel with ${partner.username}` : "Start a duel"}
      art={<DecideArt posters={fan} you={me?.username ? { username: me.username, avatarUrl: me.avatarUrl } : null} partner={partner} />}
      thumb={<DecideThumb posters={fan} />}
    />
  );
}

/* ── This year ─────────────────────────────────────────────────────────── */

const NTH = ["a first", "a second", "a third", "a fourth", "a fifth", "a sixth", "a seventh", "an eighth", "a ninth", "a tenth"];

/** "Past Lives, from priya, would finish a third line." */
function tonightLine(card: Card, { title, fills, finishesLine }: Tonight): string {
  const who = title.passedBy ? `, from ${title.passedBy},` : "";
  const lines = card.rows.length + card.cols.length;
  return `${title.itemName}${who} would ${finishesLine ? `finish ${NTH[lines] ?? "another"} line` : `fill “${fills[0]?.prompt?.short}”`}.`;
}

function ThisYear({ username, year, data, card, tonight, onOpenCard }: { username: string; year: number; data: YearCardData | undefined; card: Card | null; tonight: Tonight | null; onOpenCard: () => void }) {
  const stubs = useMemo(() => [...(data?.viewings ?? [])].sort((a, b) => b.watchedOn.localeCompare(a.watchedOn) || b.id - a.id).slice(0, 3), [data]);
  const book = `/app/profile/${encodeURIComponent(username)}/stubs`;
  const four = data?.four.length ?? 0;
  const tile = "flex flex-col gap-3 rounded-card border border-line-strong bg-raised p-3 transition-colors hover:bg-hover sm:hidden";
  const wide = "hidden items-center gap-7 rounded-card border border-line-strong bg-raised p-6 sm:flex";
  const kicker = "font-mono text-xs uppercase tracking-wider text-ink-400";
  return (
    <section aria-labelledby="play-year" className="mx-auto max-w-app px-gutter pt-7.5 lg:pt-18">
      <h2 id="play-year" className="text-2xl text-ink-0 lg:text-3xl">
        This year
      </h2>
      <p className="mt-1.5 hidden text-base text-ink-400 sm:block">Collections that grow as you log. Nothing expires, nothing resets.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-1 lg:mt-5 lg:gap-5 xl:grid-cols-2">
        {/* A plain link to the hash: the card opens in place, and Back closes it. */}
        <a href="#card" onClick={onOpenCard} className={tile}>
          <span aria-hidden>
            <YearGrid card={card} tonight={tonight} four={four} className="gap-0.75" />
          </span>
          <span className="flex flex-col">
            <strong className="text-base font-semibold text-ink-0">Year card</strong>
            <span className="text-sm leading-snug text-ink-400">Prompts your diary fills.{card ? ` ${card.filled} of 25 so far.` : ""}</span>
          </span>
        </a>
        <Link href={book} className={tile}>
          <span aria-hidden className="flex flex-1">
            <StubPile stubs={stubs} small className="min-h-36 w-full" />
          </span>
          <span className="flex flex-col">
            <strong className="text-base font-semibold text-ink-0">Stub book</strong>
            <span className="text-sm leading-snug text-ink-400">Every log becomes a ticket stub. Flip through your year.</span>
          </span>
        </Link>

        <article className={wide}>
          <div aria-hidden>
            <YearGrid card={card} tonight={tonight} four={four} className="w-60 gap-1.25" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <p className={kicker}>{card ? cardSummary(card) : "Year card"}</p>
            <h3 className="font-display text-3xl font-medium leading-tight text-ink-0">
              {username}&apos;s {year}
            </h3>
            <p className="text-pretty text-base leading-normal text-ink-400">Twenty-five prompts your diary fills as you log: something made before 1970, a double bill, a night at the cinema. Lines are just for fun.</p>
            {card && tonight && <p className="text-sm text-ink-0">{tonightLine(card, tonight)}</p>}
            <a href="#card" onClick={onOpenCard} className="btn-secondary mt-1.5 min-h-11 px-4.5 text-sm">
              Open your card
              <ChevronRight className="size-4" aria-hidden />
            </a>
          </div>
        </article>

        <article className={wide}>
          <div aria-hidden>
            <StubPile stubs={stubs} className="size-60" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <p className={kicker}>Stub book{stubs[0] ? ` · latest ${dayShort(stubs[0].watchedOn)}` : ""}</p>
            <h3 className="font-display text-3xl font-medium leading-tight text-ink-0">Stub book</h3>
            <p className="text-pretty text-base leading-normal text-ink-400">Every log becomes a ticket stub with the day, the place and who you watched with. Flip through your year by month.</p>
            <Link href={book} className="btn-secondary mt-1.5 min-h-11 px-4.5 text-sm">
              Open the stub book
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}

/**
 * The year card in place of Play, at `/app/play#card`: an address of its own
 * to come back to, no server render, and the browser's Back closes it.
 * Everything Play reads is kept (SWR), so it returns at once, where you were.
 */
function useCardView() {
  const open = useSyncExternalStore(
    (onChange) => {
      // The Play tab, pressed while the card is open, changes the address without a hashchange; the Navigation API says so.
      const nav = (window as { navigation?: EventTarget }).navigation;
      window.addEventListener("hashchange", onChange);
      nav?.addEventListener("currententrychange", onChange);
      return () => {
        window.removeEventListener("hashchange", onChange);
        nav?.removeEventListener("currententrychange", onChange);
      };
    },
    () => window.location.hash === "#card",
    () => false,
  );
  const from = useRef<number | null>(null);
  const opening = useCallback(() => {
    from.current = window.scrollY;
  }, []);
  useEffect(() => {
    if (open) window.scrollTo({ top: 0, behavior: "instant" });
    else if (from.current !== null) {
      window.scrollTo({ top: from.current, behavior: "instant" });
      from.current = null;
    }
  }, [open]);
  const close = useCallback(() => {
    // Opened from here, Back is the way out; arrived at directly, there is nothing of ours behind it.
    if (from.current !== null) window.history.back();
    else {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
  }, []);
  return { open, opening, close };
}

/* ── The awards ballot ─────────────────────────────────────────────────── */

const CATEGORIES = ["Best picture", "Director", "Lead actress", "Lead actor"];
const SEATS = 4;

/** What a ballot will look like: a column for each of you, every place still empty. */
function Awards({ me, people }: { me: Me | null; people: PlayPerson[] }) {
  const faces = [...(me?.username ? [{ username: me.username, avatarUrl: me.avatarUrl }] : []), ...people].slice(0, SEATS);
  return (
    <section aria-labelledby="play-awards" className="mx-auto max-w-app px-gutter pt-7.5 lg:pt-18">
      <div className="flex flex-col gap-3.5 rounded-card border border-line-strong bg-raised p-4 sm:p-8 lg:flex-row lg:items-center lg:gap-12">
        <div className="lg:w-90 lg:shrink-0">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-400">Predictions · with your room</p>
          <h2 id="play-awards" className="mt-1.5 text-2xl text-ink-0 lg:mt-2.5 lg:text-3xl">
            When the awards land
          </h2>
          <p className="mt-1.5 text-pretty text-base text-ink-400 lg:mt-2.5">
            Fill a ballot with your room before the winners are read. Picks lock when the show starts, and afterwards the room gets one moment: who called what.
          </p>
          <p className="mt-2.5 hidden text-sm text-ink-500 lg:block">The ballot opens when the nominations are out.</p>
        </div>

        <ul aria-label="A ballot, still empty" className="flex flex-col gap-2 sm:hidden">
          {CATEGORIES.map((c) => (
            <li key={c} className="grid grid-cols-2 items-center gap-2.5 text-sm text-ink-0">
              {c}
              <span className="grid h-8 place-items-center rounded-control border border-dashed border-line-input text-xs text-ink-500">Your pick</span>
            </li>
          ))}
        </ul>
        <div role="img" aria-label="A ballot, still empty: best picture, director, lead actress and lead actor, with a column for each of you" className="hidden min-w-0 flex-1 sm:block">
          <div aria-hidden className="grid grid-cols-[minmax(7.5rem,1.3fr)_repeat(4,minmax(0,1fr))] items-center gap-2">
            <span />
            {Array.from({ length: SEATS }, (_, i) => (
              <span key={i} className="flex justify-center">
                {faces[i] ? <Avatar src={faces[i].avatarUrl} name={faces[i].username} size={32} /> : <span className="size-8 rounded-full border border-dashed border-line-input" />}
              </span>
            ))}
            {CATEGORIES.map((c) => (
              <BallotRow key={c} name={c} />
            ))}
          </div>
        </div>
        <p className="text-sm text-ink-500 lg:hidden">The ballot opens when the nominations are out.</p>
      </div>
    </section>
  );
}

function BallotRow({ name }: { name: string }) {
  return (
    <>
      <span className="text-base text-ink-0">{name}</span>
      {Array.from({ length: SEATS }, (_, i) => (
        <span key={i} className="h-10 rounded-control border border-dashed border-line-input" />
      ))}
    </>
  );
}
