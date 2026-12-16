/**
 * The stub book (docs/design/BUILD_PLAN.md phase 3, board StubBook): the
 * diary as ticket stubs, one year at a time, the newest month first.
 *
 * The days someone caught up on their past (utils/yearStory.ts: six or more
 * finished titles on one date) are not printed as nights. They wait under a
 * quiet divider as plainer "brought in" rows, grouped into the runs of days it
 * took to bring a history in, so February does not pretend to hold 143 films.
 *
 * Plain functions, tested (tests/unit/stub-book.test.ts). The profile's diary
 * fold uses the same line, stamp and grouping, so a stub reads the same in
 * both places. The reads are in stubBookData.ts.
 */
import { CATCH_UP_DAY, catchUpDays } from "@/utils/yearStory";
import { stubWith } from "@/lib/people/stub";
import type { DiaryEntry } from "@/utils/viewings";

export type StubFilter = "all" | "films" | "series" | "with";

export const STUB_FILTERS: { key: StubFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "films", label: "Films" },
  { key: "series", label: "Series" },
  { key: "with", label: "With people" },
];

/** Consecutive days of catching up: one sitting of bringing a past in. */
export type CatchUpRun = { from: string; to: string; days: string[]; count: number };

/** What a year's dates say before a single stub is read. */
export type BookPlan = {
  year: number;
  /** Months with stubs logged as watched, newest first. */
  months: { month: string; live: number }[];
  /** Runs of catch-up days, newest first. */
  runs: CatchUpRun[];
  /** Every catch-up date, oldest first. */
  catchUp: string[];
  live: number;
  caughtUp: number;
};

/** From one date per viewing (any order), the shape of the year's book. */
export function planBook(year: number, dates: string[], threshold = CATCH_UP_DAY): BookPlan {
  const inYear = dates.filter((d) => d.startsWith(`${year}-`));
  const catchUp = catchUpDays(inYear, threshold);
  const perMonth = new Map<string, number>();
  const perDay = new Map<string, number>();
  let live = 0;
  let caughtUp = 0;
  for (const d of inYear) {
    if (catchUp.has(d)) {
      caughtUp += 1;
      perDay.set(d, (perDay.get(d) ?? 0) + 1);
    } else {
      live += 1;
      perMonth.set(d.slice(0, 7), (perMonth.get(d.slice(0, 7)) ?? 0) + 1);
    }
  }
  const months = [...perMonth].sort((a, b) => b[0].localeCompare(a[0])).map(([month, n]) => ({ month, live: n }));

  const days = [...catchUp].sort();
  const runs: CatchUpRun[] = [];
  for (const d of days) {
    const last = runs[runs.length - 1];
    if (last && nextDay(last.to) === d) {
      last.to = d;
      last.days.push(d);
      last.count += perDay.get(d) ?? 0;
    } else {
      runs.push({ from: d, to: d, days: [d], count: perDay.get(d) ?? 0 });
    }
  }
  runs.reverse();
  return { year, months, runs, catchUp: days, live, caughtUp };
}

function parts(day: string): [number, number, number] {
  const [y, m, d] = day.split("-").map(Number);
  return [y, m ?? 1, d ?? 1];
}

function nextDay(day: string): string {
  const [y, m, d] = parts(day);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** The first and last day of a yyyy-mm. */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** The catch-up dates that fall between two days, inclusive. */
export function daysBetween(days: string[], from: string, to: string): string[] {
  return days.filter((d) => d >= from && d <= to);
}

/** "December": a book is one year, so its months need no year. */
export function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long" });
}

/** "December 2026", for the profile's diary, which runs across years. */
export function monthLabel(day: string): string {
  const [y, m] = parts(day);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });
}

/** "Mon 7 Dec": the date in a stub's stamp, which sets it in capitals. */
export function stubStamp(day: string): string {
  const [y, m, d] = parts(day);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
}

function dayMonth(day: string): { d: number; month: string } {
  const [y, m, d] = parts(day);
  return { d, month: new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long" }) };
}

/** "Brought in 18 August", "Brought in 13 to 18 August", "Brought in 30 July to 2 August". */
export function runLabel(run: Pick<CatchUpRun, "from" | "to">): string {
  const a = dayMonth(run.from);
  const b = dayMonth(run.to);
  if (run.from === run.to) return `Brought in ${a.d} ${a.month}`;
  if (a.month === b.month) return `Brought in ${a.d} to ${b.d} ${b.month}`;
  return `Brought in ${a.d} ${a.month} to ${b.d} ${b.month}`;
}

/** Entries already in date order, grouped by month in that order. */
export function byMonth<T extends { watchedOn: string }>(entries: T[]): { month: string; items: T[] }[] {
  const out: { month: string; items: T[] }[] = [];
  for (const e of entries) {
    const month = e.watchedOn.slice(0, 7);
    const last = out[out.length - 1];
    if (last?.month === month) last.items.push(e);
    else out.push({ month, items: [e] });
  }
  return out;
}

const PLACE: Record<DiaryEntry["place"], string> = { home: "at home", cinema: "at the cinema", other: "out" };

type StubFacts = Pick<DiaryEntry, "itemType" | "place" | "companions">;

/**
 * A stub's one line: "Film · at the cinema", "Series · at home · with Ana".
 * People on letsee are on the stub as faces; a name that isn't on letsee is
 * printed in words. A rewatch is the stub's stamp, not a word here.
 */
export function stubLine(e: StubFacts): string {
  const named = e.companions.filter((c) => !c.username && !c.userId && c.name).map((c) => c.name as string);
  return [e.itemType === "tv" ? "Series" : "Film", PLACE[e.place] ?? PLACE.home, stubWith(named) || null].filter(Boolean).join(" · ");
}

/** The faces on a stub: who was there and is on letsee. */
export function stubPeople(e: Pick<DiaryEntry, "companions">): { username: string; avatarUrl: string | null }[] {
  return e.companions.filter((c) => c.username).map((c) => ({ username: c.username as string, avatarUrl: c.avatarUrl }));
}

/** Anyone named on it, on letsee or not. */
export function hasCompany(e: Pick<DiaryEntry, "companions">): boolean {
  return e.companions.some((c) => c.username || (!c.userId && c.name));
}

export function keepStub(e: StubFacts, filter: StubFilter): boolean {
  if (filter === "films") return e.itemType === "movie";
  if (filter === "series") return e.itemType === "tv";
  if (filter === "with") return hasCompany(e);
  return true;
}

/**
 * Which months the book opens with and which wait behind one "earlier" row:
 * the latest `open`, and the month someone came for (the old month page's
 * address), with everything newer than it.
 */
export function splitMonths(months: string[], focus: string | null, open = 3): { recent: string[]; earlier: string[] } {
  const at = focus ? months.indexOf(focus) : -1;
  const cut = Math.max(open, at + 1);
  return { recent: months.slice(0, cut), earlier: months.slice(cut) };
}

/** "September back to January", or one month's name. */
export function earlierLabel(months: string[]): string {
  if (!months.length) return "";
  const first = monthName(months[0]);
  if (months.length === 1) return first;
  return `${first} back to ${monthName(months[months.length - 1])}`;
}

/** "1 stub", "12 stubs". */
export function stubCount(n: number): string {
  return `${n.toLocaleString("en-GB")} ${n === 1 ? "stub" : "stubs"}`;
}
