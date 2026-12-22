import { ArrowRight, Check } from "lucide-react";
import Link from "@components/ui/AppLink";
import FrontSearch from "@components/doors/FrontSearch";
import PosterWall from "@components/doors/PosterWall";
import { DecideScene, DiaryScene, Face, FileCards, FrameScene, ImportScene, LastRow, LogScene, PassScene, SeriesScene, WhoScene } from "@components/doors/scenes";
import { titlePath } from "@/utils/urls";
import { TITLES, TRY, art } from "./wall";

/**
 * The front door (board Landing), signed out — the proxy sends anyone signed
 * in to Home. A wall of posters, one line, a search field and Join; then a
 * section for each doubt a stranger has, each beside a drawing of the part of
 * the app that answers it (./scenes); Play on a dark band of its own; Bring
 * your history on white, for the people TV Time left behind; and the ask
 * again, then the TMDB credit.
 *
 * Static and read-free: the pictures are a fixed list (./wall), the only
 * script is the search field's, and every word is about what the app does
 * today. New profiles are open until their owner says otherwise, so nothing
 * here says a diary starts private.
 */
const join = "inline-flex h-13 items-center justify-center rounded-full bg-action px-7 text-base font-semibold text-on-action transition-colors hover:bg-action-hover active:bg-action-press";
const wide = "mx-auto w-full max-w-app px-gutter";
const eyebrow = "font-mono text-xs uppercase tracking-wider text-accent";
const heading = "text-4xl leading-10 text-ink-0 sm:text-5xl sm:leading-13";

/** The page's own sections: the footer's way around it. */
const HERE = [
  ["#diary", "Your diary"],
  ["#people", "Your people"],
  ["#play", "Play"],
  ["#history", "Bring your history"],
];

export default function FrontDoor() {
  return (
    <div className="flex w-full flex-col overflow-x-clip">
      {/* ── The wall, one line, the search, Join ─────────────────────────── */}
      <header data-theme="dark" data-film-top className="relative isolate overflow-hidden bg-page text-ink-0">
        <PosterWall />
        <div aria-hidden className="absolute inset-0 -z-10">
          {/* Dark behind the words, light over the wall: left to right on a wide window, top to bottom on a phone. */}
          <div className="absolute inset-0 bg-linear-to-b from-page/25 via-page/90 via-24% to-page/95 lg:hidden" />
          <div className="absolute inset-0 hidden bg-linear-to-r from-page/95 from-34% via-page/50 via-60% to-page/20 to-80% lg:block" />
          <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-page/50 to-transparent lg:from-page/90" />
          <div className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-page to-transparent" />
        </div>

        <div className={`${wide} relative pb-16 pt-28 sm:pb-24 lg:pb-32 lg:pt-24`}>
          <div className="flex w-150 max-w-full flex-col gap-6">
            <p className="font-mono text-xs uppercase tracking-wider text-ink-400">A diary for films and series, kept with your people</p>
            <h1 className="text-5xl leading-none text-ink-0 sm:text-6xl">Your film diary, with your people in it.</h1>
            <p className="w-135 max-w-full text-pretty text-lg leading-relaxed text-ink-400">
              Log what you watch and who you watched it with. Pass a film to a friend, decide tonight together, and play a little on the side. You choose who sees any of it.
            </p>
            <div className="flex w-140 max-w-full flex-col gap-3">
              <FrontSearch />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="pr-0.5 text-ink-500">Or try</span>
                {TRY.map((t) => (
                  <Link
                    key={t.id}
                    href={titlePath(t.type, t.id, t.name)}
                    className="inline-flex h-11 items-center rounded-full bg-raised/85 px-3.5 text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover sm:h-9"
                  >
                    {t.name}
                  </Link>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2">
              <Link href="/signup" className={join}>
                Join letsee
              </Link>
              <Link href="/login" className="inline-flex min-h-11 items-center text-base font-medium text-ink-0 underline decoration-line-input underline-offset-4 hover:decoration-ink-0">
                Sign in
              </Link>
              <p className="text-sm text-ink-500">Free. No ads, and nothing about you for sale.</p>
            </div>
          </div>

          {/* A pass, as it arrives in a room. */}
          <figure role="img" aria-label="priya passed you Past Lives: “Watch it alone, then call me.”" className="absolute bottom-18 right-gutter hidden w-93 gap-3.5 rounded-card bg-page/95 p-3.5 shadow-2xl ring-1 ring-inset ring-line-strong lg:flex">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art(TITLES.pastLives.poster)} alt="" decoding="async" className="aspect-2/3 w-14 shrink-0 rounded-media bg-hover object-cover" />
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-center gap-2 text-sm text-ink-400">
                <Face name="priya" />
                <span>
                  <strong className="font-semibold text-ink-0">priya</strong> passed you <strong className="font-semibold text-ink-0">Past Lives</strong>
                </span>
              </span>
              <span className="font-display text-xl italic leading-snug text-ink-0">“Watch it alone, then call me.”</span>
              <span className="font-mono text-xs uppercase tracking-wider text-ink-500">In your room with priya</span>
            </span>
          </figure>
        </div>
      </header>

      <div className={`${wide} flex flex-col gap-24 py-20 lg:gap-32 lg:pb-28 lg:pt-30`}>
        <Feature id="diary" name="Your diary" title="Yours first. You choose who sees it." scene={<DiaryScene />}>
          <p>Every film and episode you mark or log goes into your diary, on the day you watched it. Open it to anyone, to the people who follow you, or keep it to yourself.</p>
          <Points items={["Takes start private; share one at a time", "Each list has its own setting", "No streaks, no badges, no follower counts up front"]} />
        </Feature>

        <Feature id="log" name="Log it" title="Log the night, not just the film." scene={<LogScene />} flip>
          <p>Add the day, where you were and who was beside you. Each log becomes a stub, and your stubs fill a book you can flip through at the end of the year.</p>
          <Points items={["Stars and words are optional", "A rewatch gets a stub of its own", "Log a whole weekend at once with Log many"]} />
        </Feature>

        <Feature id="people" name="Pass" title="Hand a film to one person, with a line from you." scene={<PassScene />}>
          <p>A pass goes to someone you know, not into a feed. It waits on their Watch later with your name on it, and once they&apos;ve watched it they can say thank you.</p>
          <Points items={["Pass any film, series or episode", "Copy a link for someone who isn't on letsee yet", "No likes and no counts, just the two of you"]} />
        </Feature>

        <Feature id="decide" name="Decide tonight" title="Pick tonight's film together, in two minutes." scene={<DecideScene />} flip>
          <p>You each swipe the same twelve, starting with what&apos;s on both your Watch later lists. A no is never shown to anyone, and the first film you both say yes to is the one.</p>
          <Points items={["Say how long you've got before you start", "Works on one sofa, or across two cities", "Bring up to eight people for a Sunday pick"]} />
        </Feature>
      </div>

      {/* ── Play, in the dark ────────────────────────────────────────────── */}
      <section id="play" aria-labelledby="h-play" data-theme="dark" className="scroll-mt-14 bg-page text-ink-0">
        <div className={`${wide} flex flex-col gap-10 py-20 lg:py-28`}>
          <div className="grid items-end gap-x-6 gap-y-4 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <p className={eyebrow}>Play</p>
              <h2 id="h-play" className={heading}>
                A little game after dinner, with your people.
              </h2>
            </div>
            <p className="w-138 max-w-full text-pretty text-lg leading-relaxed text-ink-400 lg:pl-8">
              A frame to guess every day, and a guessing game about what your friends wrote. Everyone plays the same round, then you compare notes. Scores stay inside the round.
            </p>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <FrameScene />
            <WhoScene />
          </div>
          <p className="text-sm text-ink-400">Also in Play: Cast chain, your Year card, and deciding tonight together.</p>
        </div>
      </section>

      <div className={`${wide} py-20 lg:py-28`}>
        <Feature id="series" name="Series" title="Halfway through a series? Nothing gets spoiled." scene={<SeriesScene />}>
          <p>The spoiler shield hides episode titles, stills, synopses and how many episodes someone is in, past the one you&apos;re on. Friends who are ahead can leave notes; they stay folded until you get there.</p>
          <Points items={["On for every series, from the first episode", "Your next episode is always one tap away", "Lift it on any page, whenever you like"]} />
        </Feature>
      </div>

      {/* ── Bring your history, on white ─────────────────────────────────── */}
      <section id="history" aria-labelledby="h-history" className="scroll-mt-14 border-y border-line bg-raised">
        <div className={`${wide} flex flex-col gap-10 py-20 lg:py-26`}>
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-2 xl:grid-cols-[minmax(0,35rem)_minmax(0,1fr)]">
            <div className="flex flex-col gap-4.5">
              <p className={eyebrow}>Bring your history</p>
              <h2 id="h-history" className={`${heading} w-100 max-w-full`}>
                Your diary doesn&apos;t have to start today.
              </h2>
              <p className="text-pretty text-lg leading-relaxed text-ink-400">Bring the years you&apos;ve already logged somewhere else. Ratings, dates and rewatches come with them, and the reviews you wrote come in as private notes.</p>
            </div>
            <div data-theme="dark" className="flex flex-col gap-3 rounded-card bg-page p-6 text-ink-0">
              <p className={eyebrow}>For TV Time people</p>
              <h3 className="text-balance font-display text-2xl font-medium leading-tight sm:text-3xl">TV Time shut down on 15 July 2026. Your shows don&apos;t have to go with it.</h3>
              <p className="text-pretty text-base leading-relaxed text-ink-400">
                If you saved your data before it closed, bring the file: every show and every episode you ticked comes back, on the days you ticked them. If you didn&apos;t, start with what you&apos;re watching now and fill in the rest one series at a time.
              </p>
              <Link href="/app/import?from=tvtime" className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-ink-0 underline decoration-line-input underline-offset-4 hover:decoration-ink-0">
                Bring your TV Time file
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
          <FileCards />
          <ImportScene />
          <p className="-mt-4 text-sm text-ink-500">Trakt, Simkl and Netflix histories come in the same way.</p>
        </div>
      </section>

      {/* ── The ask, again ───────────────────────────────────────────────── */}
      <section aria-labelledby="h-join" data-theme="dark" className="overflow-hidden bg-page text-ink-0">
        <div className={`${wide} flex flex-col items-center pb-20 pt-16 text-center lg:pb-28 lg:pt-26`}>
          <LastRow />
          <h2 id="h-join" className="mt-10 text-5xl leading-tight text-ink-0 sm:text-6xl">
            Films are better with your people.
          </h2>
          <p className="mt-4 w-140 max-w-full text-balance text-lg leading-relaxed text-ink-400">Start with your favourite four. Your history and your people are two short steps after that.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className={join}>
              Join letsee
            </Link>
            <Link href="/login" className="inline-flex h-13 items-center justify-center rounded-full px-6 text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover">
              Sign in
            </Link>
          </div>
          <p className="mt-4 text-sm text-ink-500">Free. Everything here today stays free.</p>
        </div>
      </section>

      <footer>
        <div className={`${wide} flex flex-col gap-3 pb-12 pt-8`}>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-1">
            <span className="font-display text-2xl font-medium text-ink-0">letsee</span>
            <nav aria-label="On this page and beyond" className="flex flex-wrap gap-x-5 text-sm text-ink-400">
              {HERE.map(([href, name]) => (
                <a key={href} href={href} className="inline-flex min-h-11 items-center hover:text-ink-0">
                  {name}
                </a>
              ))}
              <Link href="/app/support" className="inline-flex min-h-11 items-center hover:text-ink-0">
                Supporter
              </Link>
              <Link href="/app/search" className="inline-flex min-h-11 items-center hover:text-ink-0">
                Look something up
              </Link>
            </nav>
            <span className="font-mono text-xs uppercase tracking-wider text-ink-500 lg:ml-auto">letsee.online</span>
          </div>
          <p className="text-sm text-ink-500">
            Film and series data and images from{" "}
            <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="underline decoration-line-input underline-offset-4 hover:text-ink-0">
              TMDB
            </a>
            . This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
        </div>
      </footer>
    </div>
  );
}

/**
 * One section: the words in their narrow measure on one side, the scene given
 * the rest. A scene in two pieces (`flip`: the log and its stub, the stack and
 * its answer) needs the wider window before it can sit beside the words.
 */
function Feature({ id, name, title, scene, flip = false, children }: { id: string; name: string; title: string; scene: React.ReactNode; flip?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className={`flex scroll-mt-20 flex-col gap-10 ${flip ? "xl:flex-row-reverse xl:items-center xl:gap-12" : "lg:flex-row lg:items-center lg:gap-16"}`}>
      <div className={`flex w-150 max-w-full flex-col gap-4.5 text-pretty text-lg leading-relaxed text-ink-400 ${flip ? "xl:w-90 xl:shrink-0" : "lg:w-90 lg:shrink-0"}`}>
        <p className={eyebrow}>{name}</p>
        <h2 id={`h-${id}`} className={heading}>
          {title}
        </h2>
        {children}
      </div>
      <div className={`flex min-w-0 flex-1 ${flip ? "" : "lg:justify-end"}`}>{scene}</div>
    </section>
  );
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5 text-base leading-snug">
      {items.map((i) => (
        <li key={i} className="flex items-start gap-2.5 text-ink-300">
          <Check className="mt-0.5 size-4.5 shrink-0 text-accent" aria-hidden />
          {i}
        </li>
      ))}
    </ul>
  );
}
