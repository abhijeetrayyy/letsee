/**
 * The year card (board YearCard, docs/design/BUILD_PLAN.md phase 3): five by
 * five prompts that fill themselves from what someone logged as they watched
 * this year. The centre is free and holds their four.
 *
 * ── What may fill a square ──────────────────────────────────────────────────
 * Only viewings logged as they were watched. A day of catching up on a past
 * (utils/yearStory.ts: six or more finished titles on one date) would fill
 * half the card on its own, and a card that fills itself is not a card. So
 * the days the story calls catching up are dropped here first, by the same
 * rule, whoever calls this.
 *
 * ── What a prompt may ask ───────────────────────────────────────────────────
 * Only what the data can answer: where and when it was logged, whether it was
 * a rewatch and who was there (`viewings`, `viewing_companions`), and the
 * title's year, length, language and genres (`title_metadata`, already cached
 * for every title, so no TMDB call per view). Nothing a person would have to
 * be asked ("set in a village", "a double role") and nothing the system
 * infers about taste.
 *
 * ── Nothing un-fills ────────────────────────────────────────────────────────
 * Logging more can only fill squares, never empty one: every rule only grows
 * with the year (a regular is anyone on two viewings; the third language is
 * any language after the first two the year was in).
 *
 * The prompts are kept here, in one static list; the card is filled in the
 * browser from rows the viewer may already read (components/profile/YearCard).
 */
import { CATCH_UP_DAY, catchUpDays } from "@/utils/yearStory";

export type CardViewing = {
  id: number;
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl: string | null;
  /** yyyy-mm-dd */
  watchedOn: string;
  place: "home" | "cinema" | "other";
  rewatch: boolean;
  /** Who was there: one key per person (`u:<id>` or `n:<name>`) and the name to print. */
  people: { key: string; name: string }[];
};

export type TitleFacts = {
  releaseYear: number | null;
  /** Minutes, films only. */
  runtime: number | null;
  /** ISO 639-1. */
  language: string | null;
  genres: string[];
};

export type CardContext = {
  year: number;
  /** The first two languages the year's viewings were in, in the order they came. */
  firstLanguages: string[];
  /** Days with two or more titles logged as watched. */
  doubleBills: Set<string>;
  /** People on two or more of the year's viewings. */
  regulars: Set<string>;
};

type Base = {
  id: string;
  /** The square's label. */
  short: string;
  /** The prompt in full, for the details and for a screen reader. */
  prompt: string;
  /** Said to the owner while it's open. */
  hint: (ctx: CardContext) => string;
  /** One more fact for the square's line, when there is one worth saying. */
  detail?: (v: CardViewing, f: TitleFacts | null, ctx: CardContext) => string | null;
};

/** Answerable by a title before anyone watches it, so a Watch later title can fill it tonight. */
export type TitlePrompt = Base & { kind: "title"; fits: (t: { itemType: "movie" | "tv" }, f: TitleFacts | null, ctx: CardContext) => boolean };
/** Answerable only by the night itself: where, when, with whom. */
export type NightPrompt = Base & { kind: "night"; fits: (v: CardViewing, ctx: CardContext) => boolean };
export type Prompt = TitlePrompt | NightPrompt;

export const CENTRE = 12;

const genre = (f: TitleFacts | null, ...names: string[]) => !!f && f.genres.some((g) => names.includes(g));
const madeIn = (f: TitleFacts | null, from: number, to: number) => !!f?.releaseYear && f.releaseYear >= from && f.releaseYear <= to;
const any = () => "Anything you log that fits lands here on its own.";

function weekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "2h 31m", "1h 24m", "52m". */
export function runtimeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

/** "Kurdish" for "ku"; the code itself where the platform doesn't know it. */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function andList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const t = (p: Omit<TitlePrompt, "kind">): TitlePrompt => ({ kind: "title", ...p });
const n = (p: Omit<NightPrompt, "kind">): NightPrompt => ({ kind: "night", ...p });

/**
 * The card, row by row; `null` is the free centre. Easy and hard squares are
 * spread so no line is all of one.
 */
export const YEAR_CARD: readonly (Prompt | null)[] = [
  t({ id: "romance", short: "Love story", prompt: "A love story", hint: any, fits: (_, f) => genre(f, "Romance") }),
  n({ id: "cinema", short: "At the cinema", prompt: "A night at the cinema", hint: () => "Log a cinema trip and it lands here.", fits: (v) => v.place === "cinema" }),
  t({ id: "nineties", short: "From the 90s", prompt: "Something from the 1990s", hint: any, fits: (_, f) => madeIn(f, 1990, 1999) }),
  n({ id: "rewatch", short: "A rewatch", prompt: "Something seen again", hint: () => "Log one you've seen before as a rewatch.", fits: (v) => v.rewatch }),
  t({ id: "animated", short: "Animated", prompt: "An animated film or series", hint: any, fits: (_, f) => genre(f, "Animation") }),

  t({ id: "before-1970", short: "Before 1970", prompt: "Something made before 1970", hint: any, fits: (_, f) => !!f?.releaseYear && f.releaseYear < 1970 }),
  t({ id: "crime", short: "Crime", prompt: "A crime story", hint: any, fits: (_, f) => genre(f, "Crime") }),
  n({
    id: "with-someone",
    short: "With someone",
    prompt: "Watched with someone",
    hint: () => "When you log, add who was there.",
    fits: (v) => v.people.length > 0,
    detail: (v) => `with ${andList(v.people.map((p) => p.name))}`,
  }),
  t({
    id: "over-three-hours",
    short: "Over 3 hours",
    prompt: "A film over three hours",
    hint: any,
    fits: (x, f) => x.itemType === "movie" && (f?.runtime ?? 0) >= 180,
    detail: (_, f) => (f?.runtime ? runtimeLabel(f.runtime) : null),
  }),
  t({ id: "mystery", short: "Mystery", prompt: "A mystery", hint: any, fits: (_, f) => genre(f, "Mystery") }),

  t({
    id: "third-language",
    short: "A third language",
    prompt: "A third language this year",
    hint: (ctx) =>
      ctx.firstLanguages.length >= 2
        ? `Your year so far is in ${andList(ctx.firstLanguages.map(languageName))}. Anything in another language lands here.`
        : "Anything in a third language this year lands here.",
    fits: (_, f, ctx) => ctx.firstLanguages.length >= 2 && !!f?.language && !ctx.firstLanguages.includes(f.language),
    detail: (_, f) => (f?.language ? languageName(f.language) : null),
  }),
  n({ id: "double-bill", short: "Double bill", prompt: "Two in one day", hint: () => "Log two on the same day.", fits: (v, ctx) => ctx.doubleBills.has(v.watchedOn) }),
  null,
  n({ id: "friday", short: "On a Friday", prompt: "On a Friday", hint: () => "Anything you log on a Friday lands here.", fits: (v) => weekday(v.watchedOn) === 5 }),
  t({ id: "documentary", short: "Documentary", prompt: "A documentary", hint: any, fits: (_, f) => genre(f, "Documentary") }),

  n({ id: "series", short: "Series finished", prompt: "A whole series, finished", hint: () => "Finish a series and log it.", fits: (v) => v.itemType === "tv" }),
  n({
    id: "same-person-twice",
    short: "Same person, twice",
    prompt: "With the same person twice",
    hint: () => "Watch with someone again, and add them when you log.",
    fits: (v, ctx) => v.people.some((p) => ctx.regulars.has(p.key)),
    detail: (v, _, ctx) => {
      const who = v.people.filter((p) => ctx.regulars.has(p.key)).map((p) => p.name);
      return who.length ? `with ${andList(who)} again` : null;
    },
  }),
  t({
    id: "under-ninety",
    short: "Under 90 min",
    prompt: "A film under 90 minutes",
    hint: any,
    fits: (x, f) => x.itemType === "movie" && !!f?.runtime && f.runtime < 90,
    detail: (_, f) => (f?.runtime ? runtimeLabel(f.runtime) : null),
  }),
  t({ id: "new-this-year", short: "New this year", prompt: "Something that came out this year", hint: any, fits: (_, f, ctx) => f?.releaseYear === ctx.year }),
  t({ id: "horror", short: "Horror", prompt: "A horror film", hint: any, fits: (_, f) => genre(f, "Horror") }),

  t({ id: "eighties", short: "From the 80s", prompt: "Something from the 1980s", hint: any, fits: (_, f) => madeIn(f, 1980, 1989) }),
  t({ id: "comedy", short: "Comedy", prompt: "A comedy", hint: any, fits: (_, f) => genre(f, "Comedy") }),
  t({ id: "sci-fi", short: "Sci-fi", prompt: "Science fiction", hint: any, fits: (_, f) => genre(f, "Science Fiction", "Sci-Fi & Fantasy") }),
  t({ id: "war", short: "War", prompt: "Set in a war", hint: any, fits: (_, f) => genre(f, "War", "War & Politics") }),
  t({ id: "history", short: "From history", prompt: "A story from history", hint: any, fits: (_, f) => genre(f, "History") }),
];

export type Square = {
  index: number;
  centre: boolean;
  prompt: Prompt | null;
  /** The viewing that filled it, if any. */
  by: CardViewing | null;
  /** The year that title came out, when known. */
  made: number | null;
  detail: string | null;
};

export type YearCard = {
  year: number;
  squares: Square[];
  /** Squares filled, the centre included. */
  filled: number;
  /** Completed rows and columns, 0–4. */
  rows: number[];
  cols: number[];
  /** Viewings logged as watched that the card was filled from. */
  live: number;
  ctx: CardContext;
};

export const titleKey = (x: { itemType: string; itemId: string }) => `${x.itemType}:${x.itemId}`;

function context(year: number, live: CardViewing[], facts: Map<string, TitleFacts>): CardContext {
  const firstLanguages: string[] = [];
  const perDay = new Map<string, number>();
  const perPerson = new Map<string, number>();
  for (const v of live) {
    const lang = facts.get(titleKey(v))?.language;
    if (lang && firstLanguages.length < 2 && !firstLanguages.includes(lang)) firstLanguages.push(lang);
    perDay.set(v.watchedOn, (perDay.get(v.watchedOn) ?? 0) + 1);
    for (const p of new Set(v.people.map((x) => x.key))) perPerson.set(p, (perPerson.get(p) ?? 0) + 1);
  }
  return {
    year,
    firstLanguages,
    doubleBills: new Set([...perDay].filter(([, c]) => c >= 2).map(([d]) => d)),
    regulars: new Set([...perPerson].filter(([, c]) => c >= 2).map(([k]) => k)),
  };
}

function fitsViewing(p: Prompt, v: CardViewing, f: TitleFacts | null, ctx: CardContext): boolean {
  return p.kind === "night" ? p.fits(v, ctx) : p.fits(v, f, ctx);
}

/** Rows and columns complete when these squares are filled. */
export function linesOf(filled: Set<number>): { rows: number[]; cols: number[] } {
  const five = [0, 1, 2, 3, 4];
  return {
    rows: five.filter((r) => five.every((c) => filled.has(r * 5 + c))),
    cols: five.filter((c) => five.every((r) => filled.has(r * 5 + c))),
  };
}

export function buildYearCard(year: number, viewings: CardViewing[], facts: Map<string, TitleFacts>, threshold = CATCH_UP_DAY): YearCard {
  const inYear = viewings.filter((v) => v.watchedOn.startsWith(`${year}-`));
  const caughtUp = catchUpDays(
    inYear.map((v) => v.watchedOn),
    threshold,
  );
  const live = inYear.filter((v) => !caughtUp.has(v.watchedOn)).sort((a, b) => a.watchedOn.localeCompare(b.watchedOn) || a.id - b.id);
  const ctx = context(year, live, facts);

  // Each square takes the first viewing that fits it and hasn't filled another
  // square yet, so one film doesn't paper the whole card; when every fit is
  // taken, it shares.
  const used = new Set<number>();
  const squares: Square[] = YEAR_CARD.map((prompt, index) => {
    if (!prompt) return { index, centre: true, prompt: null, by: null, made: null, detail: null };
    const fits = live.filter((v) => fitsViewing(prompt, v, facts.get(titleKey(v)) ?? null, ctx));
    const by = fits.find((v) => !used.has(v.id)) ?? fits[0] ?? null;
    if (by) used.add(by.id);
    const f = by ? (facts.get(titleKey(by)) ?? null) : null;
    return { index, centre: false, prompt, by, made: f?.releaseYear ?? null, detail: by && prompt.detail ? prompt.detail(by, f, ctx) : null };
  });

  const filledSet = new Set(squares.filter((s) => s.centre || s.by).map((s) => s.index));
  const { rows, cols } = linesOf(filledSet);
  return { year, squares, filled: filledSet.size, rows, cols, live: live.length, ctx };
}

export type TonightCandidate = {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl: string | null;
  facts: TitleFacts | null;
  /** Who passed it to them, when someone did. */
  passedBy: string | null;
};

export type Tonight = {
  title: TonightCandidate;
  /** The open squares it would fill. */
  fills: Square[];
  /** Whether it would complete a row or a column. */
  finishesLine: boolean;
};

/**
 * One title from their Watch later that would fill an open square tonight:
 * one that finishes a line first, then one somebody passed them, then the one
 * that fills the most, then the most recently saved (the order given).
 * Night prompts are left alone: no title can promise a cinema or a friend.
 */
export function fillOneTonight(card: YearCard, candidates: TonightCandidate[]): Tonight | null {
  const open = card.squares.filter((s) => !s.centre && !s.by && s.prompt?.kind === "title");
  if (!open.length) return null;
  const filled = new Set(card.squares.filter((s) => s.centre || s.by).map((s) => s.index));
  const linesNow = card.rows.length + card.cols.length;
  let best: { tonight: Tonight; score: number } | null = null;
  for (const c of candidates) {
    const fills = open.filter((s) => (s.prompt as TitlePrompt).fits(c, c.facts, card.ctx));
    if (!fills.length) continue;
    const after = linesOf(new Set([...filled, ...fills.map((s) => s.index)]));
    const finishesLine = after.rows.length + after.cols.length > linesNow;
    const score = (finishesLine ? 100 : 0) + (c.passedBy ? 10 : 0) + fills.length;
    if (!best || score > best.score) best = { tonight: { title: c, fills, finishesLine }, score };
  }
  return best?.tonight ?? null;
}

/** Would filling this one square complete a line? */
export function wouldFinishLine(card: YearCard, index: number): boolean {
  const filled = new Set(card.squares.filter((s) => s.centre || s.by).map((s) => s.index));
  if (filled.has(index)) return false;
  const after = linesOf(new Set([...filled, index]));
  return after.rows.length + after.cols.length > card.rows.length + card.cols.length;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** "Year card · 13 of 25 · two lines". */
export function cardSummary(card: Pick<YearCard, "filled" | "rows" | "cols">): string {
  const lines = card.rows.length + card.cols.length;
  return `Year card · ${card.filled} of 25${lines ? ` · ${WORDS[lines] ?? lines} ${lines === 1 ? "line" : "lines"}` : ""}`;
}
