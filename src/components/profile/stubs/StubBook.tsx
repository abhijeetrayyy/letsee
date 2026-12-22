"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ChevronDown, ChevronLeft, ChevronRight, House, Play, Ticket, Users } from "lucide-react";
import Link from "@components/ui/AppLink";
import PhoneBar from "@components/ds/PhoneBar";
import DiaryStub from "@components/profile/stubs/DiaryStub";
import { useStubDetails } from "@components/profile/stubs/useStubDetails";
import { useInView } from "@/hooks/useInView";
import { fetchStubs, fetchYearDates, hasEarlierYear } from "@/lib/profile/stubBookData";
import {
  STUB_FILTERS,
  daysBetween,
  earlierLabel,
  hasCompany,
  keepStub,
  monthName,
  monthRange,
  planBook,
  runLabel,
  splitMonths,
  stubCount,
  type BookPlan,
  type CatchUpRun,
  type StubFilter,
} from "@/lib/profile/stubBook";
import { titlePath } from "@/utils/urls";

/**
 * The stub book (board StubBook, BUILD_PLAN phase 3): a year of someone's
 * diary as ticket stubs, grouped by month, newest first.
 *
 * The latest three months open (or as far back as the month someone came
 * for); the rest wait behind one row, so a year is read a few months at a
 * time. Days of catching up on a past sit at the end under their own divider,
 * as plainer rows that say when they were brought in. Filters work on what
 * the year holds; nothing here is counted for show.
 */

/** One column on a phone (board StubBook); on a wide screen four across, as on the profile. */
const GRID = "grid gap-2.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3 xl:grid-cols-4";

/** Stubs a month shows before "Show N more". */
const SHOWN = 12;

type Props = {
  userId: string;
  username: string;
  isOwner: boolean;
  /** Someone is reading signed in: on a phone the bar above already has Back, and holds "Your 2026". */
  signedIn: boolean;
  visibility: string;
  year: number;
  thisYear: number;
  /** yyyy-mm to open at, from the old month page or the profile's "This month". */
  focusMonth: string | null;
};

type Entry = Awaited<ReturnType<typeof fetchStubs>>[number];

/** The stubs of a run of months, in one read, without the days of catching up. */
function useStubs(userId: string, months: string[], plan: BookPlan | null, enabled: boolean) {
  const from = months.length ? monthRange(months[months.length - 1]).from : null;
  const to = months.length ? monthRange(months[0]).to : null;
  const live = plan ? plan.months.filter((m) => months.includes(m.month)).reduce((n, m) => n + m.live, 0) : 0;
  return useSWR(
    enabled && plan && from && to && live > 0 ? ["stub-book", userId, from, to, live] : null,
    // A little room over the count, for a night logged while the page was open.
    () => fetchStubs(userId, from!, to!, daysBetween(plan!.catchUp, from!, to!), live + 10),
    { revalidateOnFocus: false },
  );
}

export default function StubBook({ userId, username, isOwner, signedIn, visibility, year, thisYear, focusMonth }: Props) {
  const [filter, setFilter] = useState<StubFilter>("all");
  const [earlierOpen, setEarlierOpen] = useState(false);
  const { data: dates, error, isLoading, mutate } = useSWR(["stub-dates", userId, year], () => fetchYearDates(userId, year), { revalidateOnFocus: false });
  const { data: earlierYear } = useSWR(["stub-earlier-year", userId, year], () => hasEarlierYear(userId, year), { revalidateOnFocus: false });
  const plan = useMemo(() => (dates ? planBook(year, dates) : null), [dates, year]);

  const months = plan?.months.map((m) => m.month) ?? [];
  const { recent, earlier } = splitMonths(months, focusMonth);
  // A filter asks about the whole year, so it reads the whole year.
  const showEarlier = earlierOpen || filter !== "all";
  const recentStubs = useStubs(userId, recent, plan, true);
  const earlierStubs = useStubs(userId, earlier, plan, showEarlier);

  const base = `/app/profile/${encodeURIComponent(username)}`;
  const liveOf = (month: string) => plan?.months.find((m) => m.month === month)?.live ?? 0;
  const entriesFor = (month: string, list: Entry[] | undefined) => list?.filter((e) => e.watchedOn.startsWith(month) && e.itemName);

  // "With people" needs every month in hand before it can say how many.
  const everything = recentStubs.data && (!earlier.length || earlierStubs.data) ? [...recentStubs.data, ...(earlierStubs.data ?? [])] : null;
  const withCount = everything ? everything.filter((e) => e.itemName && hasCompany(e)).length : null;
  const filtered = everything ? everything.filter((e) => e.itemName && keepStub(e, filter)).length : null;

  const privacy =
    visibility === "private" ? "Only you can see this book." : visibility === "followers" ? "You and the people you accept can see it." : "Your profile is public, so anyone can open it.";

  return (
    <div className="w-full min-h-screen bg-page pb-16">
      <div className="mx-auto w-full max-w-app px-gutter sm:pt-4">
        {isOwner && (
          <PhoneBar>
            <Link href={`${base}/year/${year}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-inverse px-3.5 text-sm font-semibold text-ink-900">
              <Play className="size-3.5 fill-current" aria-hidden />
              Your {year}
            </Link>
          </PhoneBar>
        )}
        <div className={`flex h-14 items-center gap-1 ${signedIn ? "max-md:hidden" : ""}`}>
          <Link href={base} aria-label={isOwner ? "Back to your profile" : `Back to ${username}`} className="-ml-3 grid size-11 place-items-center rounded-full text-ink-0 hover:bg-hover">
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <span className="font-display text-xl text-ink-0">Stub book</span>
          <span className="flex-1" />
          {isOwner && (
            <Link href={`${base}/year/${year}`} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-inverse px-4 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
              <Play className="size-3.5 fill-current" aria-hidden />
              Your {year}
            </Link>
          )}
        </div>

        <h1 className="mt-3 font-display text-3xl leading-tight text-ink-0 sm:text-5xl">{isOwner ? `${year}, one stub at a time` : `${username}'s ${year}`}</h1>
        <p className="mt-2 text-sm text-ink-400 sm:text-base">
          {isOwner ? (
            <>
              Every log prints a stub. {privacy}
              {visibility !== "private" && (
                <>
                  {" "}
                  <Link href="/app/settings" className="text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                    Change who can
                  </Link>
                </>
              )}
            </>
          ) : (
            "Their diary, one stub at a time."
          )}
        </p>

        {error ? (
          <div className="mt-10">
            <p className="text-base text-ink-300">Couldn&apos;t open the stub book.</p>
            <button type="button" onClick={() => void mutate()} className="btn-secondary mt-4 min-h-11">
              Try again
            </button>
          </div>
        ) : isLoading || !plan ? (
          <div className={`mt-8 ${GRID}`} aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-27 rounded-control bg-raised sm:h-29" />
            ))}
          </div>
        ) : plan.live + plan.caughtUp === 0 ? (
          <Empty isOwner={isOwner} username={username} year={year} thisYear={thisYear} />
        ) : (
          <>
            {plan.live > 0 && (
              <div role="group" aria-label="Show" className="no-scrollbar -mx-gutter mt-5 flex gap-2 overflow-x-auto px-gutter pb-1">
                {STUB_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    onClick={() => setFilter(f.key)}
                    className={`h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${
                      filter === f.key ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {filter === "with" && withCount !== null && (isOwner ? withCount < 2 : withCount === 0) && (
              <div className="mt-5 flex max-w-read items-start gap-3 rounded-card border border-line bg-raised px-4 py-3.5">
                <Users className="mt-0.5 size-5 shrink-0 text-ink-0" aria-hidden />
                <p className="text-sm leading-relaxed text-ink-300">
                  {isOwner
                    ? `${withCount === 1 ? "Just one so far." : `Nobody is on a stub in ${year} yet.`} When you log, add who was there and their name prints on the stub next to yours.`
                    : `No one else is on ${username}'s stubs in ${year}.`}
                </p>
              </div>
            )}

            {(filter === "films" || filter === "series") && filtered === 0 && (
              <p className="mt-8 text-base text-ink-400">
                No {filter === "films" ? "films" : "series"} logged as {isOwner ? "you" : "they"} watched in {year}.
              </p>
            )}

            {plan.live === 0 && (
              <p className="mt-8 text-base text-ink-400">
                {isOwner ? `Nothing in ${year} was logged as you watched it yet, only brought in.` : `Nothing in ${year} was logged as it was watched, only brought in.`}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-10">
              {recent.map((m, i) => (
                <MonthSection key={m} userId={userId} first={i === 0} month={m} live={liveOf(m)} entries={entriesFor(m, recentStubs.data)} failed={!!recentStubs.error} filter={filter} isOwner={isOwner} focus={m === focusMonth} />
              ))}

              {earlier.length > 0 &&
                (showEarlier ? (
                  earlier.map((m) => (
                    <MonthSection key={m} userId={userId} month={m} live={liveOf(m)} entries={entriesFor(m, earlierStubs.data)} failed={!!earlierStubs.error} filter={filter} isOwner={isOwner} focus={false} />
                  ))
                ) : (
                  <button
                    type="button"
                    aria-expanded={false}
                    onClick={() => setEarlierOpen(true)}
                    className="flex min-h-13 w-full items-center justify-between gap-3 rounded-card bg-hover px-4 text-left transition-colors hover:bg-active"
                  >
                    <span className="text-sm font-medium text-ink-0">{earlierLabel(earlier)}</span>
                    <span className="flex items-center gap-1.5 text-sm text-ink-400">
                      {stubCount(earlier.reduce((n, m) => n + liveOf(m), 0))}
                      <ChevronDown className="size-4" aria-hidden />
                    </span>
                  </button>
                ))}
            </div>

            {plan.runs.length > 0 &&
              (filter === "all" ? (
                <CaughtUp userId={userId} runs={plan.runs} isOwner={isOwner} username={username} />
              ) : (
                <p className="mt-10 text-sm text-ink-500">
                  {plan.caughtUp.toLocaleString("en-GB")} more came in on days {isOwner ? "you" : username} caught up on {isOwner ? "your" : "their"} past. They&apos;re under All.
                </p>
              ))}

            {isOwner && <Kinds />}

            {isOwner && plan.live + plan.caughtUp >= 3 && (
              <Link href={`${base}/year/${year}`} data-theme="dark" className="mt-10 flex max-w-read items-center gap-4 rounded-card bg-page p-4 text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-raised">
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-xs uppercase tracking-wider text-accent">Your {year}</span>
                  <span className="mt-1 block font-display text-2xl leading-tight">Turn the book into a story</span>
                  <span className="mt-1 block text-sm text-ink-400">Your numbers, your people, your film of the year.</span>
                </span>
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-action text-on-action">
                  <Play className="size-4 fill-current" />
                </span>
              </Link>
            )}
          </>
        )}

        {plan && (earlierYear || year < thisYear) && (
          <nav aria-label="Years" className="mt-10 flex items-center justify-between gap-3 text-sm">
            {earlierYear ? (
              <Link href={`${base}/stubs?year=${year - 1}`} className="inline-flex min-h-11 items-center gap-1 text-ink-400 hover:text-ink-0">
                <ChevronLeft className="size-4" aria-hidden /> {year - 1}
              </Link>
            ) : (
              <span />
            )}
            {year < thisYear ? (
              <Link href={`${base}/stubs?year=${year + 1}`} className="inline-flex min-h-11 items-center gap-1 text-ink-400 hover:text-ink-0">
                {year + 1} <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </div>
  );
}

function MonthSection({
  userId,
  first = false,
  month,
  live,
  entries,
  failed,
  filter,
  isOwner,
  focus,
}: {
  userId: string;
  /** The first month on the page: its first stubs are on screen at once. */
  first?: boolean;
  month: string;
  live: number;
  entries: Entry[] | undefined;
  failed: boolean;
  filter: StubFilter;
  isOwner: boolean;
  focus: boolean;
}) {
  const [all, setAll] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const arrived = useRef(false);
  const loaded = !!entries;

  // Opened at this month: bring it into view once its stubs are in.
  useEffect(() => {
    if (!focus || !loaded || arrived.current) return;
    arrived.current = true;
    ref.current?.scrollIntoView({ block: "start" });
  }, [focus, loaded]);

  const detailOf = useStubDetails(userId, entries);
  const kept = entries?.filter((e) => keepStub(e, filter)) ?? [];
  if (entries && filter !== "all" && !kept.length) return null;
  const shown = all ? kept : kept.slice(0, SHOWN);
  const name = monthName(month);

  return (
    <section ref={ref} id={`m-${month}`} aria-labelledby={`m-${month}-title`} className="scroll-mt-20">
      <div className="flex items-baseline gap-3">
        <h2 id={`m-${month}-title`} className="font-display text-2xl text-ink-0">
          {name}
        </h2>
        <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{stubCount(entries ? kept.length : live)}</span>
      </div>
      {failed && !entries ? (
        <p className="mt-3 text-sm text-ink-500">Couldn&apos;t load {name}. Reload the page to try again.</p>
      ) : !entries ? (
        <div className={`mt-3 ${GRID}`} aria-hidden>
          {Array.from({ length: Math.min(live, 4) }, (_, i) => (
            <div key={i} className="h-27 rounded-control bg-raised sm:h-29" />
          ))}
        </div>
      ) : (
        <ol className={`mt-3 ${GRID}`}>
          {shown.map((e, i) => (
            <DiaryStub key={e.id} entry={e} isOwner={isOwner} detail={detailOf(e)} lazy={!(first && i < 4)} />
          ))}
        </ol>
      )}
      {kept.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="btn-secondary mt-3 min-h-11 w-full bg-raised sm:w-auto">
          Show {kept.length - shown.length} more from {name}
        </button>
      )}
    </section>
  );
}

/* ── Brought in ──────────────────────────────────────────────────────────── */

function CaughtUp({ userId, runs, isOwner, username }: { userId: string; runs: CatchUpRun[]; isOwner: boolean; username: string }) {
  return (
    <section aria-labelledby="brought-in" className="mt-14">
      <div className="flex items-center gap-3">
        <span aria-hidden className="h-px flex-1 bg-line-strong" />
        <h2 id="brought-in" className="font-mono text-xs uppercase tracking-wider text-ink-500">
          Brought in from {isOwner ? "your" : "their"} past
        </h2>
        <span aria-hidden className="h-px flex-1 bg-line-strong" />
      </div>
      <p className="mx-auto mt-2 max-w-prose text-center text-sm text-ink-500">
        {isOwner
          ? "These came in on days you caught up on years of watching, so they carry the day you brought them in, not the day you watched."
          : `These came in on days ${username} caught up on years of watching, so they carry the day they were brought in, not the day they were watched.`}
      </p>
      <div className="mt-6 flex flex-col gap-8">
        {runs.map((r) => (
          <Run key={r.from} userId={userId} run={r} />
        ))}
      </div>
    </section>
  );
}

/** Brought-in rows show a few at first; a run can hold hundreds. */
const PREVIEW = 4;

function Run({ userId, run }: { userId: string; run: CatchUpRun }) {
  const { ref, inView } = useInView<HTMLElement>("300px");
  const [all, setAll] = useState(false);
  const limit = all ? Math.min(run.count, 1000) : PREVIEW;
  const { data } = useSWR(inView ? ["brought-in", userId, run.from, run.to, limit] : null, () => fetchStubs(userId, run.from, run.to, [], limit), {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
  const items = (data ?? []).filter((e) => e.itemName);
  const label = runLabel(run);
  const several = run.from !== run.to;

  return (
    <section ref={ref} aria-label={label}>
      <h3 className="text-base font-semibold text-ink-300">
        {label} <span className="font-normal text-ink-500">· {run.count.toLocaleString("en-GB")} titles</span>
      </h3>
      {!data ? (
        <div className={`mt-2 ${GRID}`} aria-hidden>
          {Array.from({ length: Math.min(run.count, PREVIEW) }, (_, i) => (
            <div key={i} className="h-14 rounded-control border border-dashed border-line-strong" />
          ))}
        </div>
      ) : (
        <ul className={`mt-2 ${GRID}`}>
          {items.map((e) => (
            <li key={e.id}>
              <Link
                href={titlePath(e.itemType, e.itemId, e.itemName)}
                className="flex min-h-14 items-center gap-3 rounded-control border border-dashed border-line-strong px-3.5 py-2 transition-colors hover:bg-hover"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-ink-300">{e.itemName}</span>
                  <span className="text-xs text-ink-500">{e.itemType === "tv" ? "Series" : "Film"}</span>
                </span>
                {several && (
                  <span className="shrink-0 rounded-sm border border-line-strong px-1.5 py-0.5 font-mono text-xs uppercase tracking-wider text-ink-500">
                    {shortDay(e.watchedOn)}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!all && run.count > PREVIEW && (
        <button type="button" onClick={() => setAll(true)} className="btn-ghost mt-2 min-h-11 px-2">
          Show the other {(run.count - PREVIEW).toLocaleString("en-GB")}
        </button>
      )}
      {all && run.count > 1000 && <p className="mt-2 text-sm text-ink-500">And {(run.count - 1000).toLocaleString("en-GB")} more, all in the library.</p>}
    </section>
  );
}

function shortDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
}

/* ── The kinds of stub ───────────────────────────────────────────────────── */

/** What a stub can say, for someone whose every stub so far says "at home". */
function Kinds() {
  return (
    <section aria-labelledby="kinds" className="mt-14">
      <h2 id="kinds" className="font-display text-2xl text-ink-0">
        Four kinds of stub
      </h2>
      <p className="mt-1 text-sm text-ink-400">A stub prints the way the night went.</p>
      <ul className="mt-4 grid max-w-app grid-cols-2 gap-3 lg:grid-cols-4">
        <Kind label="At home" note="Where most nights are.">
          <House className="size-4" aria-hidden />
        </Kind>
        <Kind label="At the cinema" note="Log a cinema trip and it prints dark." dark>
          <Ticket className="size-4" aria-hidden />
        </Kind>
        <Kind label="Seen again" note="A rewatch gets stamped." stamp />
        <Kind label="Together" note="Add who was there and their face prints next to yours." admit="Admit two">
          <Users className="size-4" aria-hidden />
        </Kind>
      </ul>
    </section>
  );
}

function Kind({
  label,
  note,
  admit = "Admit one",
  dark = false,
  stamp = false,
  children,
}: {
  label: string;
  note: string;
  admit?: string;
  dark?: boolean;
  stamp?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1.5">
      <div className={`flex h-24 flex-col justify-between rounded-control p-3 ring-1 ring-inset ${dark ? "bg-inverse text-ink-900 ring-inverse" : "bg-raised text-ink-0 ring-line-strong"}`}>
        <span className={`font-mono text-xs uppercase tracking-wider ${dark ? "text-ink-900/70" : "text-ink-500"}`}>{admit}</span>
        {stamp ? (
          <span className="w-fit -rotate-6 rounded-sm border-2 border-accent px-1.5 font-mono text-xs font-medium uppercase tracking-wider text-accent">{label}</span>
        ) : (
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            {children}
            {label}
          </span>
        )}
      </div>
      <span className="text-sm leading-snug text-ink-400">{note}</span>
    </li>
  );
}

function Empty({ isOwner, username, year, thisYear }: { isOwner: boolean; username: string; year: number; thisYear: number }) {
  return (
    <div className="mt-10">
      <p className="text-base text-ink-300">{isOwner ? `Nothing logged in ${year} yet.` : `${username} hasn't logged anything in ${year}.`}</p>
      {isOwner && year === thisYear && (
        <>
          <p className="mt-1 text-sm text-ink-500">Every log prints a stub here, with the day and who was there.</p>
          <Link href="/app" className="btn-secondary mt-5 inline-flex min-h-11">
            Start with what you&apos;re watching
          </Link>
        </>
      )}
    </div>
  );
}
