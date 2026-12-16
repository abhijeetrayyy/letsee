/**
 * How a year was logged, told honestly.
 *
 * Most people arrive at letsee with years of watching behind them and bring it
 * in by hand over a few evenings: every film they remember, logged as "today".
 * Counting those days as the year they watched would be a lie the person can
 * see straight through ("206 films in February?"). So the story separates the
 * days someone caught up on their past from the days they logged as they
 * watched.
 *
 * There is no import flag to read: the 2026 catch-ups on this app were typed
 * in, not imported, and every one of them is dated the day it was typed. The
 * rule is the one a person would use looking at their own diary: nobody
 * finishes six films or series in a day, so a day with six or more is a day of
 * catching up. A Letterboxd import keeps its real dates and passes through
 * untouched, because its days rarely hold six.
 */

/** Six or more finished titles on one date: a day of catching up, not watching. */
export const CATCH_UP_DAY = 6;

export type StoryViewing = {
  /** `movie:123` or `tv:456`. */
  key: string;
  /** `YYYY-MM-DD`. */
  watchedOn: string;
};

export type MonthSplit = { live: number; caughtUp: number };

export type YearSplit = {
  /** Dates with CATCH_UP_DAY or more viewings. */
  catchUpDays: number;
  /** Viewings on those dates. */
  caughtUp: number;
  /** Every other viewing: logged as it was watched. */
  asWatched: number;
  /** Twelve months, January first. */
  months: MonthSplit[];
  /** The month with most viewings logged as watched (0 = January), if any. */
  busiestLiveMonth: { month: number; count: number } | null;
  /** The first and the most recent viewing logged as watched. */
  firstLive: StoryViewing | null;
  latestLive: StoryViewing | null;
  /** Keys of titles logged as watched, most recent first, each once. */
  liveKeys: string[];
};

/**
 * The days of catching up, from one date per finished title. The stub book
 * and the year card read the same rule from here, so a day the story calls
 * catching up is never a night of watching somewhere else.
 */
export function catchUpDays(dates: string[], threshold = CATCH_UP_DAY): Set<string> {
  const perDay = new Map<string, number>();
  for (const d of dates) perDay.set(d, (perDay.get(d) ?? 0) + 1);
  return new Set([...perDay].filter(([, n]) => n >= threshold).map(([d]) => d));
}

export function splitYear(viewings: StoryViewing[], threshold = CATCH_UP_DAY): YearSplit {
  const catchUpDates = catchUpDays(
    viewings.map((v) => v.watchedOn),
    threshold,
  );

  const months: MonthSplit[] = Array.from({ length: 12 }, () => ({ live: 0, caughtUp: 0 }));
  const live: StoryViewing[] = [];
  let caughtUp = 0;
  for (const v of viewings) {
    const m = Number(v.watchedOn.slice(5, 7)) - 1;
    const month = m >= 0 && m < 12 ? months[m] : null;
    if (catchUpDates.has(v.watchedOn)) {
      caughtUp += 1;
      if (month) month.caughtUp += 1;
    } else {
      live.push(v);
      if (month) month.live += 1;
    }
  }

  live.sort((a, b) => a.watchedOn.localeCompare(b.watchedOn));
  const peak = months.reduce((best, m, i) => (m.live > months[best].live ? i : best), 0);

  const liveKeys: string[] = [];
  const seen = new Set<string>();
  for (let i = live.length - 1; i >= 0; i--) {
    if (seen.has(live[i].key)) continue;
    seen.add(live[i].key);
    liveKeys.push(live[i].key);
  }

  return {
    catchUpDays: catchUpDates.size,
    caughtUp,
    asWatched: live.length,
    months,
    busiestLiveMonth: months[peak].live > 0 ? { month: peak, count: months[peak].live } : null,
    firstLive: live[0] ?? null,
    latestLive: live[live.length - 1] ?? null,
    liveKeys,
  };
}
