import { ArrowRight, Check, ChevronDown, File, Heart, Lock, Plus, Search, Send, Shield, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { titlePath } from "@/utils/urls";
import { SLOW_HORSES_STILLS, TITLES, art, wallPoster } from "./wall";

/**
 * The front door's scenes (board Landing): each part of the app drawn at the
 * size it has on the board, with real films and the app's own words. They are
 * pictures, not working parts: each is one image to a screen reader, with a
 * sentence for what it shows, and nothing in them can be tapped. The people
 * (ray, priya, sam) are invented, as on the boards.
 *
 * Plain markup on the server, no script. A poster below the first screen
 * loads as it comes near.
 */

const card = "overflow-hidden rounded-card bg-raised shadow-xl ring-1 ring-line";
const label = "font-mono text-xs uppercase tracking-wider";

/** A person in a drawing: their first letter on a disc, as on the boards. */
export function Face({ name, size = "size-6 text-xs", solid = false, className = "" }: { name: string; size?: string; solid?: boolean; className?: string }) {
  return <span className={`grid shrink-0 place-items-center rounded-full font-semibold ${size} ${solid ? "bg-inverse text-ink-900" : "bg-active text-ink-0"} ${className}`}>{name.slice(0, 1)}</span>;
}

function Picture({ path, size = "w154", className }: { path: string; size?: Parameters<typeof art>[1]; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={art(path, size)} alt="" loading="lazy" decoding="async" className={`shrink-0 bg-hover object-cover ${className}`} />;
}

/* ── Your diary, and who can see it ────────────────────────────────────── */

const DAYS = [
  { day: "07", month: "Dec · Mon", title: "About Time", meta: "Film · 2013 · Watching, part-way through", poster: TITLES.aboutTime.poster },
  { day: "07", month: "Dec · Mon", title: "Panchayat", meta: "Series · 2020 · Watched", poster: TITLES.panchayat.poster },
  { day: "25", month: "Nov · Wed", title: "Scam 1992: The Harshad Mehta Story", meta: "Series · 2020 · Watched", poster: TITLES.scam1992.poster },
  { day: "25", month: "Nov · Wed", title: "Rocket Boys", meta: "Series · 2022 · Watched", poster: TITLES.rocketBoys.poster },
  { day: "24", month: "Nov · Tue", title: "Yes Man", meta: "Film · 2008 · Watched", poster: TITLES.yesMan.poster },
];

/** The app's own three choices (settings/PrivacySection). None is marked as where you start: new profiles are open. */
const WHO = [
  { who: "Only you", what: "Nobody else can open your profile." },
  { who: "People who follow you", what: "Others see your name and picture." },
  { who: "Anyone", what: "Open to everyone on letsee." },
];

export function DiaryScene() {
  return (
    <figure
      role="img"
      aria-label="A diary: five films and series, each on the day it was watched, with a menu open over it for who can see it: only you, people who follow you, or anyone."
      className="relative w-180 max-w-full"
    >
      <div className={card}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4.5 sm:px-5.5">
          <span className="flex flex-col gap-1">
            <span className="font-display text-2xl font-medium leading-none text-ink-0">ray&apos;s diary</span>
            <span className={`${label} text-ink-500`}>December and November</span>
          </span>
          <span className="inline-flex h-9.5 shrink-0 items-center gap-2 rounded-full bg-inverse px-3.5 text-sm font-medium text-ink-900">
            <Lock className="size-3.5" />
            Only you
            <ChevronDown className="size-3.5" />
          </span>
        </div>
        <div className="divide-y divide-line">
          {DAYS.map((d) => (
            <div key={d.title} className="flex items-center gap-4 px-4 py-3 sm:px-5.5">
              <span className="flex w-20 shrink-0 flex-col font-mono text-xs uppercase leading-tight tracking-wide text-ink-500">
                <span className="text-xl font-medium text-ink-0">{d.day}</span>
                {d.month}
              </span>
              <Picture path={d.poster} className="aspect-2/3 w-11 rounded-media" />
              <span className="flex min-w-0 flex-col">
                <strong className="truncate text-base font-semibold text-ink-0">{d.title}</strong>
                <span className="truncate text-sm text-ink-400">{d.meta}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute right-3 top-17.5 flex w-64 flex-col gap-0.5 rounded-card bg-overlay p-2 shadow-2xl ring-1 ring-line sm:right-4.5 sm:w-80">
        <span className={`${label} px-3 pb-1.5 pt-2 text-ink-500`}>Who can see your profile</span>
        {WHO.map((w, i) => (
          <span key={w.who} className={`flex items-start gap-3 rounded-control px-3 py-2.5 ${i === 0 ? "bg-page" : ""}`}>
            <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${i === 0 ? "bg-inverse text-ink-900" : "ring-1 ring-inset ring-line-input"}`}>{i === 0 && <Check className="size-3" strokeWidth={3} />}</span>
            <span className="flex min-w-0 flex-col">
              <strong className="text-base font-semibold leading-snug text-ink-0">{w.who}</strong>
              <span className="text-sm leading-snug text-ink-400">{w.what}</span>
            </span>
          </span>
        ))}
      </div>
    </figure>
  );
}

/* ── Log it: the form, and the stub it becomes ─────────────────────────── */

const chip = "inline-flex h-8.5 items-center gap-1.5 rounded-full px-3 text-sm";
const chipOn = `${chip} bg-inverse font-medium text-ink-900`;
const chipOff = `${chip} text-ink-0 ring-1 ring-inset ring-line-strong`;

export function LogScene() {
  return (
    <figure
      role="img"
      aria-label="Logging RRR: Sunday 11 October, at home, with sam and neha, and the words “We paused for Naatu Naatu twice.” Beside it, the printed ticket stub it becomes."
      className="flex w-full flex-col items-center justify-center gap-5 lg:flex-row"
    >
      <div className={`${card} flex w-75 max-w-full shrink-0 flex-col gap-3.5 p-4.5`}>
        <span className="flex items-center gap-3">
          <Picture path={TITLES.rrr.poster} className="aspect-2/3 w-10 rounded-media" />
          <span className="flex flex-col">
            <strong className="text-lg font-semibold leading-snug text-ink-0">RRR</strong>
            <span className="font-mono text-xs text-ink-500">2022 · 3h 7m</span>
          </span>
        </span>
        <span className="flex flex-col gap-1.5">
          <span className={`${label} text-ink-500`}>When</span>
          <span className="flex flex-wrap gap-1.5">
            <span className={chipOff}>Today</span>
            <span className={chipOn}>Sun 11 Oct</span>
          </span>
        </span>
        <span className="flex flex-col gap-1.5">
          <span className={`${label} text-ink-500`}>Where</span>
          <span className="flex flex-wrap gap-1.5">
            <span className={chipOn}>Home</span>
            <span className={chipOff}>Cinema</span>
            <span className={chipOff}>Somewhere else</span>
          </span>
        </span>
        <span className="flex flex-col gap-1.5">
          <span className={`${label} text-ink-500`}>Who with</span>
          <span className="flex flex-wrap gap-1.5">
            {["sam", "neha"].map((n) => (
              <span key={n} data-theme="dark" className={`${chip} bg-page pl-1 font-medium text-ink-0`}>
                <Face name={n} size="size-6.5 text-xs" />
                {n}
              </span>
            ))}
            <span className={`${chip} border border-dashed border-line-input text-ink-400`}>
              <Plus className="size-3.5" />
              Add
            </span>
          </span>
        </span>
        <span className="flex flex-col gap-1.5">
          <span className={`${label} text-ink-500`}>Words, if you like</span>
          <span className="rounded-control px-3 py-2.5 font-display text-lg leading-snug text-ink-0 ring-1 ring-inset ring-line-input">We paused for Naatu Naatu twice.</span>
        </span>
        <span className="grid h-11 place-items-center rounded-full bg-inverse text-base font-semibold text-ink-900">Save to your diary</span>
      </div>

      <span className={`${label} flex shrink-0 flex-col items-center gap-1.5 text-ink-500`}>
        Becomes
        <ArrowRight className="size-5 rotate-90 lg:rotate-0" />
      </span>

      {/* The stub, printed: its picture, the perforation with a notch at each end, and the night. */}
      <div className="relative w-85 max-w-full shrink-0 rotate-2 rounded-card bg-raised shadow-2xl">
        <div data-theme="dark" className="relative h-42.5 overflow-hidden rounded-t-card bg-page">
          <Picture path={TITLES.rrr.wide} size="w780" className="h-full w-full" />
          <span className="absolute inset-0 bg-linear-to-t from-page to-transparent to-75%" />
          <span className="absolute bottom-3 left-4.5 flex flex-col gap-1">
            <span className="font-display text-4xl font-medium leading-none text-ink-0">RRR</span>
            <span className={`${label} text-ink-400`}>2022 · 3h 7m · S. S. Rajamouli</span>
          </span>
        </div>
        <span className="relative block h-5.5">
          <span className="absolute -left-2.75 top-0 size-5.5 rounded-full bg-page" />
          <span className="absolute -right-2.75 top-0 size-5.5 rounded-full bg-page" />
          <span className="absolute inset-x-4.5 top-2.5 border-t-2 border-dashed border-line-strong" />
        </span>
        <div className="flex flex-col gap-3.5 px-4.5 pb-4.5 pt-0.5">
          <span className="flex justify-between gap-2.5 font-mono text-sm font-medium text-ink-0">
            {[
              ["Date", "SUN 11 OCT 2026"],
              ["Where", "HOME"],
              ["With", "sam · neha"],
            ].map(([k, v]) => (
              <span key={k} className="flex flex-col gap-0.5 tracking-tight">
                <span className={`${label} font-normal text-ink-500`}>{k}</span>
                {v}
              </span>
            ))}
          </span>
          <span className="font-display text-xl italic leading-snug text-ink-0">“We paused for Naatu Naatu twice.”</span>
          <span className={`${label} flex items-center justify-between border-t border-line pt-2.5 text-ink-500`}>
            letsee · Stub book
            <Face name="R" solid />
          </span>
        </div>
      </div>
    </figure>
  );
}

/* ── Pass: a room with one person ──────────────────────────────────────── */

export function PassScene() {
  return (
    <figure
      role="img"
      aria-label="Your room with sam. You passed Panchayat: “Start with season one. Trust me on Phulera.” sam finished it and wrote back to say thank you."
      className={`${card} w-155 max-w-full`}
    >
      <div className="flex items-center gap-3 border-b border-line px-4 py-4 sm:px-5">
        <Face name="sam" size="size-10 text-base" />
        <span className="flex flex-col">
          <strong className="text-lg font-semibold leading-snug text-ink-0">sam</strong>
          <span className="text-sm leading-snug text-ink-500">Your room</span>
        </span>
      </div>
      <div className="flex flex-col gap-3.5 bg-page p-4 sm:p-5">
        <div className="flex w-90 max-w-full flex-col gap-2.5 self-end rounded-card bg-raised p-3.5 ring-1 ring-inset ring-line">
          <span className={`${label} flex justify-between gap-3 text-ink-500`}>
            <span className="inline-flex items-center gap-1.5 text-accent">
              <Send className="size-3.5" />
              You passed
            </span>
            Sun 22 Nov
          </span>
          <span className="flex gap-3">
            <Picture path={TITLES.panchayat.poster} className="aspect-2/3 w-14 self-start rounded-media" />
            <span className="flex min-w-0 flex-col gap-1">
              <strong className="text-base font-semibold leading-snug text-ink-0">Panchayat</strong>
              <span className="text-sm leading-snug text-ink-400">Series · 2020</span>
              <span className="font-display text-lg leading-snug text-ink-300">“Start with season one. Trust me on Phulera.”</span>
            </span>
          </span>
        </div>
        <span className={`${label} self-center text-center text-ink-500`}>sam finished season 1 · Tue 24 Nov</span>
        <div className="flex w-95 max-w-full flex-col gap-2 self-start rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong">
          <span className={`${label} inline-flex items-center gap-2 text-accent`}>
            <Heart className="size-3.5" />
            sam said thank you for the pass
          </span>
          <span className="font-display text-xl leading-snug text-ink-0">“Finished season one in two nights. Phulera has my whole heart.”</span>
        </div>
        <span className="self-end rounded-card rounded-br-sm bg-inverse px-3.5 py-2.5 text-base text-ink-900">Season two is even better. Go.</span>
      </div>
      <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
        <span className="flex h-11 min-w-0 flex-1 items-center truncate rounded-full px-4 text-sm text-ink-500 ring-1 ring-inset ring-line-strong">Write to sam</span>
        <span className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-ink-0">
          <Send className="size-4" />
          Pass something
        </span>
      </div>
    </figure>
  );
}

/* ── Decide: the stack, and the yes you share ──────────────────────────── */

export function DecideScene() {
  return (
    <figure
      role="img"
      aria-label="Deciding tonight with sam: a stack of posters to say no or yes to, with Dune: Part Two on top. Beside it, the answer: you both said yes to Dune: Part Two, nine o'clock to 11:47."
      className="flex w-full flex-wrap items-center justify-center gap-6"
    >
      <div className={`${card} flex w-85 max-w-full shrink-0 flex-col gap-4 p-5`}>
        <span className="flex items-center gap-3">
          <span className="flex">
            <Face name="R" solid size="size-8 text-sm" className="ring-2 ring-raised" />
            <Face name="sam" size="size-8 text-sm" className="-ml-1.5 ring-2 ring-raised" />
          </span>
          <span className="flex flex-col">
            <strong className="text-base font-semibold leading-snug text-ink-0">Tonight with sam</strong>
            <span className={`${label} text-ink-500`}>Under 3 hours · 3 of 12</span>
          </span>
        </span>
        <span className="relative block h-87.5">
          <Picture path={wallPoster("The Lunchbox")} className="absolute left-1/2 top-3.5 aspect-2/3 w-49 -translate-x-31 -rotate-7 rounded-card" />
          <Picture path={wallPoster("Whiplash")} className="absolute left-1/2 top-3.5 aspect-2/3 w-49 -translate-x-18 rotate-6 rounded-card" />
          <span data-theme="dark" className="absolute left-1/2 top-0 block aspect-2/3 w-55.5 -translate-x-1/2 overflow-hidden rounded-card shadow-2xl">
            <Picture path={TITLES.dune2.poster} size="w342" className="h-full w-full" />
            <span className="absolute inset-x-0 bottom-0 flex flex-col bg-linear-to-t from-page via-page/85 to-transparent px-3 pb-2.5 pt-10 text-ink-0">
              <strong className="text-base font-semibold leading-snug">Dune: Part Two</strong>
              <span className="text-xs leading-snug text-ink-400">2024 · 2h 47m · on sam&apos;s Watch later</span>
            </span>
          </span>
        </span>
        <span className="flex justify-center gap-10 text-xs text-ink-400">
          <span className="flex flex-col items-center gap-1">
            <span className="grid size-14 place-items-center rounded-full text-ink-0 ring-1 ring-inset ring-line-strong">
              <X className="size-5.5" />
            </span>
            No
          </span>
          <span className="flex flex-col items-center gap-1">
            <span className="grid size-14 place-items-center rounded-full bg-inverse text-ink-900">
              <Check className="size-6" />
            </span>
            Yes
          </span>
        </span>
      </div>

      <div data-theme="dark" className="w-75 max-w-full shrink-0 overflow-hidden rounded-card bg-page text-ink-0 shadow-2xl">
        <span className="relative block h-42.5">
          <Picture path={TITLES.dune2.wide} size="w780" className="h-full w-full" />
          <span className="absolute inset-0 bg-linear-to-t from-page to-transparent to-70%" />
        </span>
        <span className="flex flex-col gap-2 px-4.5 pb-4.5 pt-1">
          <span className={`${label} text-accent`}>You both said yes</span>
          <span className="font-display text-3xl font-medium leading-tight">Dune: Part Two</span>
          <span className="text-sm text-ink-400">Start at 9:00 pm, done by 11:47 pm.</span>
          <span className="flex items-center gap-2 pb-1.5 pt-1 text-sm text-ink-400">
            <span className="flex">
              <Face name="R" solid className="ring-2 ring-page" />
              <Face name="sam" className="-ml-1.5 ring-2 ring-page" />
            </span>
            You and sam, on the third card
          </span>
          <span className="grid h-11.5 place-items-center rounded-full bg-inverse text-base font-semibold text-ink-900">Lock it in for 9:00</span>
        </span>
      </div>
    </figure>
  );
}

/* ── Play, on the dark band ────────────────────────────────────────────── */

const game = "flex min-w-0 flex-col rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong sm:p-5";
const corner = "absolute size-5.5 border-ink-0";

export function FrameScene() {
  return (
    <figure role="img" aria-label="Frame of the day: a tight crop of one frame from a film, with a box to name it and five clues. priya got it on clue two, sam is still guessing." className={`${game} gap-4`}>
      <span className={`${label} flex justify-between gap-3 text-ink-400`}>
        <span>Frame of the day · Wed 16 Dec</span>
        <span className="shrink-0 text-accent">Clue 1 of 5</span>
      </span>
      <span className="relative block aspect-video overflow-hidden rounded-control bg-page">
        <Picture path={TITLES.pastLives.wide} size="w1280" className="h-full w-full origin-[64%_18%] scale-300" />
        <span className={`${corner} left-3.5 top-3.5 border-l-2 border-t-2`} />
        <span className={`${corner} right-3.5 top-3.5 border-r-2 border-t-2`} />
        <span className={`${corner} bottom-3.5 left-3.5 border-b-2 border-l-2`} />
        <span className={`${corner} bottom-3.5 right-3.5 border-b-2 border-r-2`} />
      </span>
      <span className="grid grid-cols-5 gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1.5 rounded-full ${i === 0 ? "bg-accent" : "bg-active"}`} />
        ))}
      </span>
      <span className="flex gap-2.5">
        <span className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-page px-4 text-base text-ink-500 ring-1 ring-inset ring-line-input">
          <Search className="size-4.5" />
          Name the film
        </span>
        <span className="grid h-12 shrink-0 place-items-center rounded-full bg-inverse px-5.5 text-base font-semibold text-ink-900">Guess</span>
      </span>
      <span className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2.5 text-sm text-ink-0">
          <span className="flex">
            <Face name="priya" size="size-7 text-xs" className="ring-2 ring-raised" />
            <Face name="sam" size="size-7 text-xs" className="-ml-2 ring-2 ring-raised" />
          </span>
          priya got it on clue 2. sam is still guessing.
        </span>
        <span className="text-sm text-ink-500">Each wrong guess opens the next clue.</span>
      </span>
    </figure>
  );
}

export function WhoScene() {
  return (
    <figure role="img" aria-label="Who said it? A line about Dune: Part Two, “The arena scene alone. Go big screen if you can,” and three friends who might have written it: priya, sam and aman." className={`${game} gap-4.5`}>
      <span className={`${label} flex justify-between gap-3 text-ink-400`}>
        <span>Who said it? · Round 3 of 5</span>
        <span className="shrink-0 text-accent">Sunday Film Club</span>
      </span>
      <span className="flex items-center gap-3">
        <Picture path={TITLES.dune2.poster} className="aspect-2/3 w-10 rounded-media" />
        <span className="flex flex-col text-sm text-ink-400">
          <span>
            A take on <strong className="font-semibold text-ink-0">Dune: Part Two</strong>
          </span>
          One of these three wrote it.
        </span>
      </span>
      <span className="w-100 max-w-full text-balance font-display text-3xl italic leading-tight text-ink-0">“The arena scene alone. Go big screen if you can.”</span>
      <span className="flex flex-col gap-2">
        {["priya", "sam", "aman"].map((n) => (
          <span key={n} className="flex h-14 items-center gap-3 rounded-card bg-page px-3.5 text-base font-medium text-ink-0 ring-1 ring-inset ring-line-strong">
            <Face name={n} size="size-8 text-sm" />
            {n}
          </span>
        ))}
      </span>
      <span className="text-sm text-ink-500">One guess each. When it&apos;s done, tell the room how you did, or don&apos;t.</span>
    </figure>
  );
}

/* ── Series: the shield ────────────────────────────────────────────────── */

const row = "flex items-center gap-4 px-4 py-3.5 sm:px-5";
const still = "aspect-video w-28 shrink-0 rounded-control sm:w-37.5";

function HiddenStill({ path }: { path: string }) {
  return (
    <span data-theme="dark" className={`${still} relative block overflow-hidden bg-raised`}>
      <Picture path={path} size="w92" className="h-full w-full scale-125 blur-md saturate-50" />
      <span className="absolute inset-0 grid place-items-center text-ink-0">
        <Lock className="size-5" />
      </span>
    </span>
  );
}

export function SeriesScene() {
  return (
    <div className={`${card} w-170 max-w-full`}>
      <figure role="img" aria-label="Season one of Slow Horses with the spoiler shield on. Episode three is watched, episode four is up next, and the titles and pictures of episodes five and six are hidden." className="divide-y divide-line">
        <div className="flex flex-wrap items-center gap-3.5 px-4 py-4 sm:px-5">
          <Picture path={TITLES.slowHorses.poster} className="aspect-2/3 w-10 rounded-media" />
          <span className="flex min-w-0 flex-1 basis-48 flex-col">
            <strong className="text-lg font-semibold leading-snug text-ink-0">Slow Horses</strong>
            <span className="text-sm leading-snug text-ink-400">Season 1 · you&apos;re on episode 4</span>
          </span>
          <span className="inline-flex h-9 items-center gap-2 rounded-full pl-3 pr-1.5 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong">
            <Shield className="size-4" />
            Spoiler shield
            <span className="grid h-6 place-items-center rounded-full bg-action px-2.5 text-xs font-semibold text-on-action">On</span>
          </span>
        </div>
        <div className={row}>
          <Picture path={SLOW_HORSES_STILLS.e3} size="w300" className={still} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-mono text-xs tracking-wide text-ink-500">S1 E3</span>
            <strong className="text-base font-semibold leading-snug text-ink-0">Bad Tradecraft</strong>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
              <Check className="size-3.5" />
              Watched 9 Nov
            </span>
          </span>
        </div>
        <div className={`${row} bg-page`}>
          <Picture path={SLOW_HORSES_STILLS.e4} size="w300" className={`${still} ring-2 ring-ink-0 ring-offset-2 ring-offset-page`} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2 font-mono text-xs tracking-wide text-ink-500">
              S1 E4
              <span className="rounded-sm bg-action px-1.5 py-0.5 font-sans font-bold uppercase text-on-action">Up next</span>
            </span>
            <strong className="text-base font-semibold leading-snug text-ink-0">Visiting Hours</strong>
            <span className="text-sm leading-snug text-ink-400">Synopsis hidden until you press play.</span>
          </span>
        </div>
        <div className={row}>
          <HiddenStill path={SLOW_HORSES_STILLS.e5} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-mono text-xs tracking-wide text-ink-500">S1 E5</span>
            <span className="text-base italic leading-snug text-ink-500">Title hidden until you get there</span>
          </span>
        </div>
        <div className={row}>
          <HiddenStill path={SLOW_HORSES_STILLS.e6} />
          <span className="flex min-w-0 flex-col gap-1.5">
            <span className="flex flex-col gap-0.5">
              <span className="font-mono text-xs uppercase tracking-wide text-ink-500">S1 E6 · Season finale</span>
              <span className="text-base italic leading-snug text-ink-500">Title hidden until you get there</span>
            </span>
            <span className="flex items-center gap-2 text-sm leading-snug text-ink-300">
              <Face name="priya" size="size-5.5 text-xs" />
              priya left a note here. It opens when you reach it.
            </span>
          </span>
        </div>
      </figure>
      <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-line px-4 py-1.5 sm:px-5">
        <span className="py-2 text-sm text-ink-400">priya is on S2 E2. Notes from past your episode stay folded.</span>
        <Link href={titlePath("tv", 95480, "Slow Horses")} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:text-accent-soft">
          See the series page
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

/* ── Bring your history ────────────────────────────────────────────────── */

const FILES = [
  { type: ".zip", name: "Letterboxd export", body: "Your diary, ratings, rewatches and Watch later. Half stars stay half stars." },
  { type: "The file you saved", name: "TV Time export", body: "Shows, seasons and every episode you ticked, with the days you ticked them." },
  { type: ".csv", name: "IMDb ratings", body: "Every rating becomes a Watched mark. Ten points become five stars, halves kept." },
];

export function FileCards() {
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {FILES.map((f) => (
        <li key={f.name} className="flex flex-col gap-3 rounded-card bg-page p-5 ring-1 ring-inset ring-line">
          <span className="flex items-center justify-between gap-3">
            <span aria-hidden className="grid size-11 place-items-center rounded-control bg-raised text-ink-0 ring-1 ring-inset ring-line">
              <File className="size-5" />
            </span>
            <span className={`${label} text-ink-500`}>{f.type}</span>
          </span>
          <strong className="text-lg font-semibold leading-snug text-ink-0">{f.name}</strong>
          <span className="text-pretty text-sm leading-relaxed text-ink-400">{f.body}</span>
        </li>
      ))}
    </ul>
  );
}

const LANDED = ["Her", "Whiplash", "A Separation", "Life of Pi", "The Matrix"];

export function ImportScene() {
  return (
    <figure role="img" aria-label="An import on its way: 462 of 643 titles are in." className="flex flex-wrap items-center gap-x-10 gap-y-6 rounded-card bg-page p-5 ring-1 ring-inset ring-line sm:p-6">
      <span className="flex min-w-0 flex-1 basis-80 flex-col gap-2">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-display text-2xl font-medium text-ink-0">Bringing in 643 titles</span>
          <span className="shrink-0 font-mono text-xs text-ink-400">462 IN</span>
        </span>
        <span className="text-sm text-ink-400">528 films and 115 series. Close it whenever you like; open it again and it carries on.</span>
        <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-active">
          <span className="block h-full w-18/25 rounded-full bg-action" />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 basis-80 items-end gap-2.5 overflow-hidden pb-1 pt-4 lg:basis-115">
        {LANDED.map((n) => (
          <Picture key={n} path={wallPoster(n)} className="aspect-2/3 w-15 rounded-media" />
        ))}
        <Picture path={wallPoster("The Godfather")} className="aspect-2/3 w-15 -translate-y-3 -rotate-7 rounded-media shadow-xl" />
        <span className="aspect-2/3 w-15 shrink-0 rounded-media border-2 border-dashed border-line-input" />
        <span className="aspect-2/3 w-15 shrink-0 rounded-media border-2 border-dashed border-line-strong" />
      </span>
    </figure>
  );
}

/* ── The last row of posters ───────────────────────────────────────────── */

const LAST = [
  ["The Lunchbox", "mt-6 opacity-75"],
  ["Oppenheimer", "mt-2 opacity-85"],
  ["Gangubai Kathiawadi", ""],
  ["Mughal-e-Azam", "mt-4.5"],
  ["Past Lives", "mt-1"],
  ["Panchayat", "mt-5.5"],
  ["Whiplash", "mt-1.5"],
  ["About Time", "mt-3 opacity-85"],
  ["A Separation", "mt-7 opacity-75"],
];

export function LastRow() {
  return (
    <div aria-hidden className="flex w-full justify-center gap-3 lg:gap-3.5">
      {LAST.map(([name, place]) => (
        <Picture key={name} path={wallPoster(name)} className={`aspect-2/3 w-20 self-start rounded-media sm:w-30 ${place}`} />
      ))}
    </div>
  );
}
