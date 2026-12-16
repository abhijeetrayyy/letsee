"use client";

import useSWR from "swr";
import { ArrowRight, Clapperboard, Ticket, Trophy } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import YearCard from "@components/profile/YearCard";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { dayLong, useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { useDayResults } from "@/lib/play/results";
import { faceUrl, stillUrl } from "@/lib/play/images";
import { findWhoRooms, type WhoRoom } from "@/lib/play/who";
import { FRAME_START, frameDone, stateFromScore, type FrameState } from "@/lib/play/frame";
import { CHAIN_START, chainDone, type ChainState } from "@/lib/play/chain";
import { chainDid, frameDid } from "@/lib/play/copy";
import type { ChainPuzzle, FramePuzzle } from "@/lib/play/types";
import { ClueTrack, FrameStill, PeopleDid } from "./parts";

/**
 * Play (boards Play, PlayPhone): games you play with your people.
 *
 * Today's Frame of the day, lit by its own first clue; the games you play
 * with your people (Who said it? only where a group room has takes to draw
 * from); this year's collections, which grow as you log; and a note about the
 * awards ballot, which opens later. Every read is the browser's own, under
 * RLS, and the puzzles are a static chunk: the page itself is static.
 */
export default function PlayHub() {
  const day = useLocalDay();
  const { user, ready } = useAuth();
  const me = user?.id ?? null;
  const username = user?.username ?? null;
  const { frame, chain, loading } = usePuzzleDay(day);
  const results = useDayResults(day, me);
  const { data: whoRooms } = useSWR(me ? ["play-who-rooms", me] : null, ([, id]: [string, string]) => findWhoRooms(id), { revalidateOnFocus: false });
  const year = day ? Number(day.slice(0, 4)) : null;

  return (
    <div className="w-full pb-16">
      {/* Today, on a dark band lit by the frame itself. */}
      <div data-theme="dark" className="relative isolate overflow-hidden bg-page">
        {frame && (
          <div aria-hidden className="absolute inset-0 -z-10">
            {/* Only a wash of the frame's colours: blurred this far, it gives nothing away. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={stillUrl(frame.still)} alt="" decoding="async" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50" style={{ filter: "blur(64px) saturate(1.4)" }} />
            <div className="absolute inset-0 bg-linear-to-b from-page/40 via-page/70 to-page" />
          </div>
        )}
        <div className="mx-auto max-w-app px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12 lg:px-8">
          <header>
            <p className="font-mono text-xs uppercase tracking-wider text-ink-400">{day ? dayLong(day) : " "}</p>
            <h1 className="mt-2 text-5xl leading-tight text-ink-0 sm:text-6xl">Play</h1>
            <p className="mt-3 max-w-read text-lg text-ink-400">
              Games you play with your people. A score lives inside one round, then turns into a moment in your rooms. Nothing here counts days.
            </p>
          </header>
          <div className="mt-8 sm:mt-10">
            {!day || loading ? (
              <div className="aspect-video w-full rounded-card bg-raised lg:w-3/5" aria-hidden />
            ) : frame ? (
              <Today day={day} frame={frame} me={me} results={results} />
            ) : (
              <p className="text-base text-ink-400">No frame today. New ones are on their way.</p>
            )}
          </div>
        </div>
      </div>

      <section aria-labelledby="play-together" className="mx-auto max-w-app px-4 pt-12 sm:px-6 sm:pt-16 lg:px-8">
        <h2 id="play-together" className="text-3xl text-ink-0 sm:text-4xl">
          Play with your people
        </h2>
        <p className="mt-2 max-w-read text-base text-ink-400">When a round ends it can land in a room as a moment, never a scoreboard.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {me && whoRooms && whoRooms.length > 0 && day && <WhoCard room={whoRooms[0]} day={day} />}
          {chain && day && <ChainCard day={day} chain={chain} me={me} results={results} />}
          <GameCard
            visual={
              <span className="grid size-16 place-items-center rounded-card bg-hover text-ink-0">
                <Clapperboard className="size-7" aria-hidden />
              </span>
            }
            title="Decide tonight"
            body="Pick tonight's film together: who's watching, how long you've got, and one answer for all of you."
            href="/app/tonight"
            cta="Decide tonight"
          />
        </div>
        {ready && !me && (
          <p className="mt-6 text-base text-ink-400">
            <Link href={`/login?next=${encodeURIComponent("/app/play")}`} className="font-medium text-accent underline decoration-line-input underline-offset-4">
              Sign in
            </Link>{" "}
            to see how your people did, and to play Who said it? with a group.
          </p>
        )}
      </section>

      {me && username && year && (
        <section aria-labelledby="play-year" data-theme="dark" className="mt-16 bg-page">
          <div className="mx-auto max-w-app px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
            <h2 id="play-year" className="text-3xl text-ink-0 sm:text-4xl">
              This year
            </h2>
            <p className="mt-2 max-w-read text-base text-ink-400">Collections that grow as you log. Nothing expires, nothing resets.</p>
            <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
              <div className="min-w-0 max-w-read">
                <YearCard userId={me} username={username} year={year} isOwner eager />
              </div>
              <Link
                href={`/app/profile/${encodeURIComponent(username)}/stubs`}
                className="group flex flex-col gap-3 self-start rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover"
              >
                <span className="grid size-12 place-items-center rounded-card bg-hover text-ink-0">
                  <Ticket className="size-6" aria-hidden />
                </span>
                <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Stub book</span>
                <span className="text-xl font-semibold text-ink-0">Your stub book</span>
                <span className="text-sm text-ink-400">Every log becomes a ticket stub with the day, the place and who you watched with. Flip through your year by month.</span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-ink-0">
                  Open the stub book
                  <ArrowRight className="size-4" aria-hidden />
                </span>
              </Link>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="play-awards" className="mx-auto max-w-app px-4 pt-16 sm:px-6 lg:px-8">
        <div className="grid gap-8 rounded-card bg-raised p-6 ring-1 ring-inset ring-line-strong sm:p-8 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div>
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-ink-500">
              <Trophy className="size-3.5" aria-hidden />
              Predictions · with your room
            </p>
            <h2 id="play-awards" className="mt-2 text-3xl text-ink-0">
              When the awards land
            </h2>
            <p className="mt-3 max-w-read text-base text-ink-400">
              Fill a ballot with your room before the winners are read. Picks lock when the show starts, and afterwards the room gets one moment: who called what.
            </p>
            <p className="mt-3 text-sm text-ink-500">The ballot opens when the nominations are out.</p>
          </div>
          <div role="img" aria-label="A ballot: best picture, director, lead actress and lead actor, each waiting for your pick" className="flex flex-col divide-y divide-line self-center rounded-card ring-1 ring-inset ring-line">
            {["Best picture", "Director", "Lead actress", "Lead actor"].map((c) => (
              <div key={c} aria-hidden className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-ink-0">{c}</span>
                <span className="text-ink-500">Your pick</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <p className="mx-auto mt-12 max-w-app px-4 text-center text-sm text-ink-500 sm:px-6 lg:px-8">Scores stay inside one round. Nothing here counts days or puts your people in order.</p>
    </div>
  );
}

function Today({ day, frame, me, results }: { day: string; frame: FramePuzzle; me: string | null; results: ReturnType<typeof useDayResults> }) {
  const [stored] = useStored<FrameState>(`play:frame:${day}`, FRAME_START);
  const { mine, theirs } = results.forGame("frame");
  const state = !frameDone(stored) && mine ? stateFromScore(mine.score) : stored;
  const done = frameDone(state);
  const started = !done && (state.clue > 1 || state.wrong.length > 0);
  return (
    <section aria-labelledby="play-frame" className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
      {/* The button below is the way in for the keyboard; the picture is one more place to click. */}
      <Link href="/app/play/frame" tabIndex={-1} aria-label={done ? "See how everyone did today" : "Play today's frame"} className="block">
        <FrameStill puzzle={frame} cropped={!done} eager alt={done ? "Today's frame" : "Today's first clue: a tight crop of one frame from a film"} caption={done ? "Today's frame" : "Clue 1 of 5 · a tight crop"} />
      </Link>
      <div className="flex flex-col gap-5 lg:py-2">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">Today · Frame of the day</p>
          <h2 id="play-frame" className="mt-2 text-3xl leading-tight text-ink-0 sm:text-4xl">
            Name the film from one frame
          </h2>
          <p className="mt-2 text-base text-ink-400">Five clues, one at a time: a tight crop, the whole frame, the year and genres, a face from the cast, the tagline. A wrong guess opens the next clue.</p>
        </div>
        <ClueTrack state={state} size="sm" />
        {me && <PeopleDid rows={theirs} line={frameDid} label="How your people did today" />}
        {me && results.loaded && results.available && !theirs.length && <p className="text-sm text-ink-400">None of your people have played today&apos;s frame yet.</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/app/play/frame" className="btn-primary min-h-11 px-5">
            {done ? "See how everyone did" : started ? `Carry on: clue ${state.clue} of 5` : "Play today's frame"}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <span className="text-sm text-ink-400">{done ? (state.solvedAt ? `You got it on clue ${state.solvedAt}.` : "It got away today.") : started ? "Your round is waiting." : "You haven't played today."}</span>
        </div>
      </div>
    </section>
  );
}

/** One game in "Play with your people": a picture, what it is, today's line, the way in. */
function GameCard({ visual, title, body, meta, people, href, cta }: { visual: React.ReactNode; title: string; body: string; meta?: string; people?: React.ReactNode; href: string; cta: string }) {
  return (
    <article className="flex flex-col gap-4 rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong">
      <div className="flex min-h-16 items-center">{visual}</div>
      <div className="flex flex-1 flex-col gap-2">
        <h3 className="text-xl font-semibold text-ink-0">{title}</h3>
        <p className="text-sm text-ink-400">{body}</p>
        {meta && <p className="font-mono text-xs uppercase tracking-wider text-ink-500">{meta}</p>}
        {people}
      </div>
      <Link href={href} className="btn-secondary min-h-11 self-start px-5">
        {cta}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </article>
  );
}

function WhoCard({ room, day }: { room: WhoRoom; day: string }) {
  const [state] = useStored<{ at: number; guesses: string[] }>(`play:who:${day}:${room.club.id}`, WHO_EMPTY);
  const total = Math.min(5, room.takes.length);
  const done = state.at >= total && state.guesses.length > 0;
  const started = !done && state.guesses.length > 0;
  return (
    <GameCard
      visual={
        <span className="flex items-center gap-2">
          <Faces people={room.members.slice(0, 4).map((m) => ({ username: m.username, avatarUrl: m.avatarUrl }))} size={40} max={4} />
          <span aria-hidden className="grid size-10 place-items-center rounded-full bg-hover font-display text-lg text-ink-0">
            ?
          </span>
        </span>
      }
      title="Who said it?"
      body="Read a take from your group, guess which friend wrote it. Five takes a round."
      meta={`${room.club.name} · ${done ? "played today" : started ? `round ${Math.min(state.at + 1, total)} of ${total}` : "a new round today"}`}
      href={`/app/play/who?room=${encodeURIComponent(room.club.slug)}`}
      cta={done ? "See your round" : started ? "Carry on the round" : `Play with ${room.club.name}`}
    />
  );
}
const WHO_EMPTY = { at: 0, guesses: [] as string[] };

function ChainCard({ day, chain, me, results }: { day: string; chain: ChainPuzzle; me: string | null; results: ReturnType<typeof useDayResults> }) {
  const [stored] = useStored<ChainState>(`play:chain:${day}`, CHAIN_START);
  const { mine, theirs } = results.forGame("chain");
  const done = chainDone(stored) || !!mine;
  const started = !done && (stored.step > 1 || stored.wrong.length > 0);
  const first = theirs[0];
  return (
    <GameCard
      visual={
        <span aria-hidden className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={faceUrl(chain.from.profile) ?? ""} alt="" loading="lazy" className="size-14 rounded-full object-cover ring-1 ring-line-strong" />
          <span className="flex items-center gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`size-2 rounded-full ${i === 1 ? "bg-line-input" : "bg-line-strong"}`} />
            ))}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={faceUrl(chain.to.profile) ?? ""} alt="" loading="lazy" className="size-14 rounded-full object-cover ring-1 ring-line-strong" />
        </span>
      }
      title="Cast chain"
      body="Link two actors through the films they've made and the people in them."
      meta={`Today · ${chain.from.name} to ${chain.to.name}`}
      people={me && first ? <PeopleDid rows={[first]} line={chainDid} label="One of your people today" /> : undefined}
      href="/app/play/chain"
      cta={done ? "See your chain" : started ? "Carry on the chain" : "Start the chain"}
    />
  );
}
