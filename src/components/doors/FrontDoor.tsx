import { Check, Lock, Send, Shuffle, Ticket, Tv } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import Stub from "@components/ds/Stub";
import FrontSearch from "@components/doors/FrontSearch";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { TRY, WALL, wallColumns } from "./wall";

/**
 * The front door (board Landing), signed out — the proxy sends anyone signed
 * in to Home. A wall of posters, one line, a search field and Join; then a
 * section for each doubt a stranger has, each answered with a piece of the
 * real product drawn from its own components (the stub, faces), not a
 * screenshot; then Bring your history, for the people TV Time left behind;
 * then the TMDB credit.
 *
 * Static and read-free: the wall is a fixed list (./wall), and every word is
 * about what the app does today. People in the examples (priya, sam) are
 * illustrations, as on the boards.
 */
const P = (path: string, size: "w92" | "w154" | "w185" | "w342" = "w185") => getPosterUrl(path, size);
const poster = (name: string) => WALL.find((w) => w.name === name)?.path ?? WALL[0].path;
const priya = { username: "priya", avatarUrl: null };
const sam = { username: "sam", avatarUrl: null };

const join = "inline-flex h-12 items-center justify-center rounded-full bg-action px-6 text-base font-semibold text-on-action transition-colors hover:bg-action-hover";
const quiet = "inline-flex h-12 items-center justify-center rounded-full px-6 text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover";

export default function FrontDoor() {
  const columns = wallColumns(WALL, 8, 5);
  return (
    <div className="flex w-full flex-col">
      {/* ── The wall, one line, the search, Join ─────────────────────────── */}
      <header data-theme="dark" className="relative isolate overflow-hidden bg-page text-ink-0">
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -right-24 -top-24 flex -rotate-6 gap-4 sm:right-0">
            {columns.map((col, c) => (
              <div key={c} className={`flex w-28 shrink-0 flex-col gap-4 sm:w-32 ${c % 2 ? "-mt-20" : ""} ${c > 3 ? "hidden md:flex" : ""}`}>
                {col.map((p, r) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={`${c}-${r}`} src={P(p.path, "w154")} alt="" decoding="async" fetchPriority="low" className="aspect-2/3 w-full rounded-media bg-raised object-cover" />
                ))}
              </div>
            ))}
          </div>
          <div className="absolute inset-0 bg-linear-to-r from-page via-page/90 to-page/40" />
          <div className="absolute inset-0 bg-linear-to-b from-page/80 via-transparent to-page" />
        </div>

        <div className="mx-auto flex max-w-app flex-col gap-12 px-4 pb-20 pt-14 sm:px-6 sm:pb-28 sm:pt-24 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div className="flex max-w-read flex-col gap-6">
            <p className="font-mono text-xs uppercase tracking-wider text-ink-400">A diary for films and series, kept with your people</p>
            <h1 className="text-5xl leading-none text-ink-0 sm:text-6xl">Your film diary, with your people in it.</h1>
            <p className="max-w-prose text-lg leading-relaxed text-ink-400">
              Log what you watch and who you watched it with. Pass a film to a friend, decide tonight together, and play a little on the side. You choose who sees any of it.
            </p>
            <div className="flex flex-col gap-3">
              <FrontSearch />
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-500">
                Or try
                {TRY.map((t) => (
                  <Link key={t.id} href={titlePath(t.type, t.id, t.name)} className="inline-flex min-h-11 items-center text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                    {t.name}
                  </Link>
                ))}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/signup" className={join}>
                Join letsee
              </Link>
              <Link href="/login" className={quiet}>
                Sign in
              </Link>
            </div>
            <p className="text-sm text-ink-500">Free. No ads, and nothing about you for sale.</p>
            <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {[
                ["#diary", "Your diary"],
                ["#people", "Your people"],
                ["#play", "Play"],
                ["#history", "Bring your history"],
              ].map(([href, label]) => (
                <a key={href} href={href} className="inline-flex min-h-11 items-center text-ink-400 hover:text-ink-0">
                  {label}
                </a>
              ))}
            </nav>
          </div>

          {/* A pass, as it arrives in a room. */}
          <figure className="w-full max-w-sheet shrink-0 rounded-card bg-raised p-4 lg:w-96 ring-1 ring-inset ring-line-strong">
            <div className="flex gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://image.tmdb.org/t/p/w154/k3waqVXSnvCZWfJYNtdamTgTtTA.jpg" alt="" decoding="async" className="aspect-2/3 w-20 shrink-0 rounded-media bg-hover object-cover" />
              <figcaption className="flex min-w-0 flex-col gap-1.5">
                <span className="flex items-center gap-2 text-sm text-ink-300">
                  <Avatar src={null} name="priya" size={24} />
                  <span>
                    <strong className="font-semibold text-ink-0">priya</strong> passed you <strong className="font-semibold text-ink-0">Past Lives</strong>
                  </span>
                </span>
                <span className="font-display text-lg italic leading-snug text-ink-0">“Watch it alone, then call me.”</span>
                <span className="mt-auto font-mono text-xs uppercase tracking-wider text-ink-500">In your room with priya</span>
              </figcaption>
            </div>
          </figure>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-app flex-col gap-24 px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        {/* ── Your diary ─────────────────────────────────────────────────── */}
        <Feature id="diary" eyebrow="Your diary" title="Yours first. You choose who sees it." fragment={<DiaryFragment />}>
          <p>Every film and episode you mark or log goes into your diary, on the day you watched it. Anyone can see it, only the people you accept, or only you: you pick, and change it whenever you like.</p>
          <Points items={["Takes start private; share one at a time", "Each list has its own setting", "No streaks, no badges, no follower counts up front"]} />
        </Feature>

        {/* ── Log it ─────────────────────────────────────────────────────── */}
        <Feature id="log" eyebrow="Log it" title="Log the night, not just the film." fragment={<LogFragment />} flip>
          <p>Add the day, where you were and who was beside you. Each log becomes a stub, and your stubs fill a book you can flip through at the end of the year.</p>
          <Points items={["Stars and words are optional", "A rewatch gets a stub of its own", "Log a whole weekend at once with Log many"]} />
        </Feature>

        {/* ── Pass ───────────────────────────────────────────────────────── */}
        <Feature id="people" eyebrow="Pass" title="Hand a film to one person, with a line from you." fragment={<PassFragment />}>
          <p>A pass goes to someone you know, not into a feed. It waits on their Watch later with your name on it, and you hear once they&apos;ve watched it.</p>
          <Points items={["Pass any film, series or episode", "Copy a link for someone who isn't on letsee yet", "No likes and no counts, just the two of you"]} />
        </Feature>

        {/* ── Decide ─────────────────────────────────────────────────────── */}
        <Feature id="decide" eyebrow="Decide tonight" title="Pick tonight's film together." fragment={<DecideFragment />} flip>
          <p>Say who&apos;s watching and how long you&apos;ve got, and get one film that fits, with the reason why. Not that one? Ask for the next.</p>
          <Points items={["Say how long you've got before you start", "Works on one sofa, or across two cities", "Bring up to eight people for a Sunday pick"]} />
        </Feature>

        {/* ── Play ───────────────────────────────────────────────────────── */}
        <Feature id="play" eyebrow="Play" title="A little game after dinner, with your people." fragment={<PlayFragment />}>
          <p>A frame to guess every day, a chain of actors to build, and a game about who wrote which take. Everyone plays the same round, then you compare notes.</p>
        </Feature>

        {/* ── Series ─────────────────────────────────────────────────────── */}
        <Feature id="series" eyebrow="Series" title="Halfway through a series? Nothing gets spoiled." fragment={<SeriesFragment />} flip>
          <p>The spoiler shield hides episode titles, stills, synopses and how many episodes someone is in, past the one you&apos;re on. Your people&apos;s notes wait until you get there.</p>
          <Points items={["On for every series, from the first episode", "Your next episode is always one tap away", "Lift it on any page, whenever you like"]} />
        </Feature>

        {/* ── Bring your history ─────────────────────────────────────────── */}
        <section id="history" aria-labelledby="h-history" className="flex scroll-mt-20 flex-col gap-8">
          <div className="flex max-w-read flex-col gap-3">
            <p className="font-mono text-xs uppercase tracking-wider text-accent">Bring your history</p>
            <h2 id="h-history" className="text-4xl leading-tight text-ink-0 sm:text-5xl">
              Your diary doesn&apos;t have to start today.
            </h2>
            <p className="text-lg leading-relaxed text-ink-400">Bring the years you&apos;ve already logged somewhere else. Ratings, dates and rewatches come with them, and the reviews you wrote come in as private notes.</p>
          </div>
          <div data-theme="dark" className="flex flex-col gap-3 rounded-card bg-page p-6 text-ink-0 sm:p-8">
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-accent">
              <Tv className="size-4" aria-hidden />
              For TV Time people
            </p>
            <p className="font-display text-3xl leading-tight">TV Time shut down on 15 July 2026. Your shows don&apos;t have to go with it.</p>
            <p className="max-w-prose text-base leading-relaxed text-ink-400">
              If you saved your data before it closed, bring the file: every show and every episode you ticked comes back, on the days you ticked them. If you didn&apos;t, start with what you&apos;re watching now and fill in the rest one series at a time.
            </p>
            <Link href="/app/import?from=tvtime" className="mt-2 inline-flex h-11 items-center self-start rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900">
              Bring your TV Time file
            </Link>
          </div>
          <ul className="grid gap-3 md:grid-cols-3">
            {[
              { badge: ".ZIP", name: "Letterboxd export", body: "Your diary, ratings, rewatches and watchlist. Half stars stay half stars." },
              { badge: "TV", name: "TV Time export", body: "Shows, seasons and every episode you ticked, with the days you ticked them." },
              { badge: ".CSV", name: "IMDb ratings", body: "Every rating becomes a Watched mark. Ten points become five stars, halves kept." },
            ].map((s) => (
              <li key={s.name} className="flex gap-4 rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-control bg-hover font-mono text-xs font-semibold text-ink-300">
                  {s.badge}
                </span>
                <span className="min-w-0">
                  <strong className="block text-base font-semibold text-ink-0">{s.name}</strong>
                  <span className="mt-1 block text-sm leading-relaxed text-ink-400">{s.body}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-500">Trakt, Simkl and Netflix histories come in the same way.</p>
        </section>

        {/* ── Join ───────────────────────────────────────────────────────── */}
        <section aria-labelledby="h-join" className="flex flex-col items-start gap-5 border-t border-line pt-16">
          <h2 id="h-join" className="text-4xl leading-tight text-ink-0 sm:text-5xl">
            Films are better with your people.
          </h2>
          <p className="max-w-prose text-lg text-ink-400">Start with your favourite four. Your history and your people are two short steps after that.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className={join}>
              Join letsee
            </Link>
            <Link href="/login" className={quiet}>
              Sign in
            </Link>
          </div>
          <p className="text-sm text-ink-500">Free. Everything here today stays free.</p>
        </section>
      </div>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-app flex-col gap-3 px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="font-display text-2xl text-ink-0">letsee</span>
            <Link href="/app/support" className="inline-flex min-h-11 items-center text-sm text-ink-400 hover:text-ink-0">
              Supporter
            </Link>
            <Link href="/app/search" className="inline-flex min-h-11 items-center text-sm text-ink-400 hover:text-ink-0">
              Look something up
            </Link>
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

/* ── Fragments: the product's own pieces, drawn small ──────────────────── */

function DiaryFragment() {
  return (
    <figure className="flex flex-col gap-3 rounded-card bg-raised-2 p-4 ring-1 ring-inset ring-line sm:p-5">
      <figcaption className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Your diary · December</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-hover px-2.5 py-1 text-xs text-ink-300">
          <Lock className="size-3.5" aria-hidden />
          Only you
        </span>
      </figcaption>
      <Stub size="compact" title="Inception" poster={P(poster("Inception"), "w154")} meta="Film · at home" date="Mon 7 Dec" lazy />
      <Stub size="compact" title="The Lunchbox" poster={P(poster("The Lunchbox"), "w154")} meta="Film · at home" date="Sat 5 Dec" people={[sam]} lazy />
      <Stub size="compact" title="Dune" poster={P(poster("Dune"), "w154")} meta="Film · at the cinema" date="Fri 27 Nov" cinema again lazy />
      <ul className="mt-2 grid gap-1 border-t border-line pt-3 text-sm">
        {[
          ["Anyone", "Everyone can read your profile"],
          ["The people you accept", "Only those you let in, one by one"],
          ["Only you", "Nothing leaves your diary"],
        ].map(([a, b], i) => (
          <li key={a} className="flex items-baseline gap-2">
            <Check className={`size-4 shrink-0 self-center ${i === 2 ? "text-accent" : "text-transparent"}`} aria-hidden />
            <strong className="font-semibold text-ink-0">{a}</strong>
            <span className="text-ink-500">{b}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function LogFragment() {
  return (
    <figure className="flex flex-col gap-4 rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={P(poster("Interstellar"), "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-12 rounded-media bg-hover object-cover" />
        <span>
          <strong className="block font-display text-xl text-ink-0">Interstellar</strong>
          <span className="text-sm text-ink-500">Film · 2h 49m</span>
        </span>
      </div>
      <dl className="grid gap-3 text-sm">
        {[
          ["When", ["Today", "Sun 11 Oct"], 0],
          ["Where", ["Home", "Cinema", "A friend's"], 0],
        ].map(([label, opts, on]) => (
          <div key={label as string} className="flex flex-wrap items-center gap-2">
            <dt className="w-16 font-mono text-xs uppercase tracking-wider text-ink-500">{label as string}</dt>
            {(opts as string[]).map((o, i) => (
              <dd key={o} className={`rounded-full px-3 py-1.5 ${i === on ? "bg-inverse text-ink-900" : "text-ink-300 ring-1 ring-inset ring-line-strong"}`}>
                {o}
              </dd>
            ))}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <dt className="w-16 font-mono text-xs uppercase tracking-wider text-ink-500">With</dt>
          <dd className="flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-ink-0 ring-1 ring-inset ring-line-strong">
            <Avatar src={null} name="sam" size={22} />
            sam
          </dd>
        </div>
      </dl>
      <p className="rounded-control bg-page px-3 py-2.5 font-display text-base italic text-ink-300">“We paused for the docking scene twice.”</p>
      <span className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-action text-sm font-semibold text-on-action">
        <Ticket className="size-4" aria-hidden />
        Save to your diary
      </span>
    </figure>
  );
}

function PassFragment() {
  return (
    <figure className="flex flex-col gap-4 rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
      <figcaption className="flex items-center gap-2.5 border-b border-line pb-3">
        <Avatar src={null} name="sam" size={32} />
        <strong className="font-semibold text-ink-0">sam</strong>
        <span className="text-sm text-ink-500">Your room</span>
      </figcaption>
      <div className="flex gap-3 rounded-control bg-page p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={P(poster("Peaky Blinders"), "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-14 shrink-0 rounded-media bg-hover object-cover" />
        <span className="min-w-0">
          <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">You passed · Sun 22 Nov</span>
          <strong className="block font-display text-lg text-ink-0">Peaky Blinders</strong>
          <span className="block font-display text-base italic text-ink-300">“Start with season one. Trust me on Tommy.”</span>
        </span>
      </div>
      <p className="font-mono text-xs uppercase tracking-wider text-accent">sam finished season 1 · Tue 24 Nov</p>
      <p className="self-start rounded-card bg-hover px-3.5 py-2.5 text-sm text-ink-0">Finished season one in two nights. Thank you for the pass.</p>
      <span className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-full px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input">
        <Send className="size-4" aria-hidden />
        Pass something
      </span>
    </figure>
  );
}

function DecideFragment() {
  return (
    <figure className="flex flex-col gap-4 rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
      <figcaption className="flex items-center gap-3">
        <Faces people={[{ username: "you", avatarUrl: null }, sam]} size={30} />
        <span>
          <strong className="block font-semibold text-ink-0">Tonight with sam</strong>
          <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Under 3 hours</span>
        </span>
      </figcaption>
      <div className="flex gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={P(poster("Blade Runner 2049"), "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-28 shrink-0 rounded-media bg-hover object-cover" />
        <span className="flex min-w-0 flex-col gap-1.5">
          <strong className="font-display text-2xl leading-tight text-ink-0">Blade Runner 2049</strong>
          <span className="text-sm text-ink-500">2h 44m</span>
          <span className="text-sm leading-relaxed text-ink-300">On sam&apos;s Watch later, and you loved the first one.</span>
        </span>
      </div>
      <div className="flex gap-2">
        <span className="inline-flex h-11 flex-1 items-center justify-center rounded-full text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input">Next</span>
        <span className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-action text-sm font-semibold text-on-action">
          <Shuffle className="size-4" aria-hidden />
          This one
        </span>
      </div>
    </figure>
  );
}

function PlayFragment() {
  return (
    <figure data-theme="dark" className="flex flex-col gap-4 rounded-card bg-page p-5 text-ink-0">
      <figcaption className="font-mono text-xs uppercase tracking-wider text-ink-400">Frame of the day · clue 1 of 5</figcaption>
      <div className="relative aspect-video overflow-hidden rounded-media bg-raised">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={P(poster("Your Name."), "w342")} alt="" loading="lazy" decoding="async" className="h-full w-full scale-150 object-cover blur-sm" />
      </div>
      <p className="text-sm text-ink-400">Name the film. Each wrong guess opens the frame a little wider.</p>
      <p className="flex items-center gap-2 text-sm text-ink-300">
        <Faces people={[priya, sam]} size={24} />
        priya got it on clue 2. sam is still guessing.
      </p>
    </figure>
  );
}

function SeriesFragment() {
  const rows = [
    { ep: "S1 E3", title: "Watched 9 Nov", seen: true },
    { ep: "S1 E4 · Up next", title: "Synopsis hidden until you press play", next: true },
    { ep: "S1 E5", title: "Title hidden until you get there" },
    { ep: "S1 E6", title: "Title hidden until you get there" },
  ];
  return (
    <figure className="flex flex-col gap-3 rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
      <figcaption className="flex items-center justify-between gap-3">
        <span>
          <strong className="block font-display text-xl text-ink-0">Peaky Blinders</strong>
          <span className="text-sm text-ink-500">Season 1 · you&apos;re on episode 4</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-hover px-2.5 py-1 text-xs text-ink-300">
          <Lock className="size-3.5" aria-hidden />
          Spoiler shield on
        </span>
      </figcaption>
      <ol className="flex flex-col divide-y divide-line">
        {rows.map((r) => (
          <li key={r.ep} className="flex items-center gap-3 py-2.5">
            <span className={`w-28 shrink-0 font-mono text-xs uppercase tracking-wider ${r.next ? "text-accent" : "text-ink-500"}`}>{r.ep}</span>
            <span className={`min-w-0 text-sm ${r.seen ? "text-ink-300" : r.next ? "font-medium text-ink-0" : "italic text-ink-500"}`}>{r.title}</span>
          </li>
        ))}
      </ol>
      <p className="flex items-center gap-2 text-sm text-ink-400">
        <Avatar src={null} name="priya" size={24} />
        priya left a note further on. It opens when you reach it.
      </p>
    </figure>
  );
}


/** One section: the words on one side, a piece of the product on the other. */
function Feature({ id, eyebrow, title, fragment, flip = false, children }: { id: string; eyebrow: string; title: string; fragment: React.ReactNode; flip?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className={`flex scroll-mt-20 flex-col gap-10 lg:items-center lg:gap-16 ${flip ? "lg:flex-row-reverse" : "lg:flex-row"}`}>
      <div className="flex min-w-0 flex-col gap-4 text-lg leading-relaxed text-ink-400 lg:flex-1">
        <p className="font-mono text-xs uppercase tracking-wider text-accent">{eyebrow}</p>
        <h2 id={`h-${id}`} className="text-4xl leading-tight text-ink-0 sm:text-5xl">
          {title}
        </h2>
        {children}
      </div>
      <div className="w-full min-w-0 max-w-sheet lg:flex-1">{fragment}</div>
    </section>
  );
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2 text-base">
      {items.map((i) => (
        <li key={i} className="flex items-start gap-2.5 text-ink-300">
          <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
          {i}
        </li>
      ))}
    </ul>
  );
}
