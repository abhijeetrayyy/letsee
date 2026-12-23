"use client";

import useSWR from "swr";
import { Eye, Lock, Ticket } from "lucide-react";
import Link from "@components/ui/AppLink";
import DiaryStub from "@components/profile/stubs/DiaryStub";
import { useStubDetails } from "@components/profile/stubs/useStubDetails";
import { fetchDiary, fetchLately } from "@/lib/db/viewings";
import { byMonth, monthLabel, stubCount } from "@/lib/profile/stubBook";
import ProfileSection from "./ProfileSection";
import WatchedLately from "./WatchedLately";
import type { Audience } from "./profileLogic";

/** How many stubs the strip shows before the book takes over. */
export const STRIP = 12;
/** Four across on a wide screen (board Profile). */
const GRID = "grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
/** The diary read the strip and the year card share (one request between them). */
export const diaryKey = (userId: string) => ["diary", userId, STRIP] as const;
export const fetchStrip = (userId: string) => fetchDiary(userId, { limit: STRIP });
/** What someone has marked, for a profile with no dated logs (./WatchedLately). */
export const latelyKey = (userId: string) => ["lately-marked", userId] as const;
export const fetchMarked = (userId: string) => fetchLately(userId, STRIP);

/**
 * The diary as a strip of stubs (board Profile): the latest viewings, a month
 * at a time, then the stub book, which holds the rest — every year, and the
 * history someone brought in. Read in the browser; RLS on `viewings` decides
 * what a visitor gets, and `profile_show_diary` whether the strip is shown to
 * them at all. Someone who only ever taps Watched has no stubs: then this is
 * the last things they watched, as posters.
 */
export default function StubStrip({
  userId,
  username,
  mine,
  open,
  audience,
  quick = false,
}: {
  userId: string;
  username: string;
  /** Your own profile, in your own view. */
  mine: boolean;
  /** Someone signed in, looking at another person's: they can mark what they see. */
  quick?: boolean;
  /** Whether this viewer is shown the diary. */
  open: boolean;
  /** Who else sees it, said on your own strip. */
  audience: Audience;
}) {
  const { data, error, isLoading, mutate } = useSWR(open ? diaryKey(userId) : null, () => fetchStrip(userId), { revalidateOnFocus: false });
  const book = `/app/profile/${encodeURIComponent(username)}/stubs`;
  const detailOf = useStubDetails(userId, open ? data : undefined);
  const noStubs = open && !!data && !data.some((e) => e.itemName);
  const { data: marked, isLoading: readingMarks } = useSWR(noStubs ? latelyKey(userId) : null, () => fetchMarked(userId), { revalidateOnFocus: false });

  if (!open) {
    return (
      <section id="diary" aria-label="Diary" className="flex scroll-mt-20 items-start gap-3.5 rounded-card border border-line bg-raised px-5 py-5">
        <Lock className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden />
        <p className="text-sm leading-relaxed text-ink-300">
          {username} keeps their diary to themselves. You can still see what they&apos;ve watched and are watching, their lists and their public takes.
        </p>
      </section>
    );
  }

  const entries = (data ?? []).filter((e) => e.itemName);
  if (noStubs && marked?.length) {
    return (
      <ProfileSection
        id="diary"
        title="Watched lately"
        description={mine ? "What you've marked. Log one with its day and it prints a stub in your diary." : `The last things ${username} marked.`}
      >
        <WatchedLately entries={marked} quick={quick} />
      </ProfileSection>
    );
  }
  // Nothing at all, on someone else's: their page says so once, at the top (ProfileV2).
  if (noStubs && !mine && !readingMarks) return null;
  const months = byMonth(entries).slice(0, 2);
  const who = audience.who === "everyone" && audience.diary ? "Anyone can see your diary" : audience.who === "followers" && audience.diary ? "The people you accept see your diary" : "Only you see your diary";

  return (
    <ProfileSection
      id="diary"
      title="Diary"
      description="Every log prints a stub"
      action={
        mine ? (
          <Link href="/app/settings#privacy" className="group inline-flex min-h-11 items-center text-ink-300 hover:text-ink-0">
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-hover px-2.5 text-xs">
              {audience.who !== "nobody" && audience.diary ? <Eye className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
              {who}
            </span>
          </Link>
        ) : null
      }
    >
      {(isLoading || readingMarks) && !entries.length ? (
        <div className={GRID} aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-27 rounded-control bg-raised sm:h-29" />
          ))}
        </div>
      ) : error && !entries.length ? (
        <p className="text-sm text-ink-400">
          The diary didn&apos;t load.{" "}
          <button type="button" onClick={() => void mutate()} className="min-h-11 font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      ) : !entries.length ? (
        <p className="rounded-card border border-dashed border-line-strong px-5 py-5 text-sm leading-relaxed text-ink-400">
          Nothing in your diary yet. Log a film or an episode with its day and it prints a stub here. Logged them somewhere else?{" "}
          <Link href="/app/import" className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Bring your history
          </Link>
          .
        </p>
      ) : (
        // By month on a wide screen; on a phone one row to swipe, the day on each stub saying when (board ProfilePhone).
        <div className="no-scrollbar flex flex-col gap-5 max-sm:-mx-gutter max-sm:snap-x max-sm:scroll-px-gutter max-sm:flex-row max-sm:gap-2.5 max-sm:overflow-x-auto max-sm:px-gutter">
          {months.map((m) => (
            <div key={m.month} className="flex shrink-0 flex-col gap-3">
              <div className="flex items-center gap-3 max-sm:hidden">
                <h3 className="font-mono text-xs font-normal uppercase tracking-wider text-ink-0">{monthLabel(m.items[0].watchedOn)}</h3>
                <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{stubCount(m.items.length)}</span>
                <span aria-hidden className="h-px flex-1 bg-line" />
              </div>
              <ol className={`${GRID} max-sm:flex max-sm:gap-2.5 max-sm:[&>li]:w-73 max-sm:[&>li]:snap-start`}>
                {m.items.map((e) => (
                  <DiaryStub key={e.id} entry={e} isOwner={mine} detail={detailOf(e)} share="hover" />
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      {entries.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href={book} className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2 max-sm:w-full">
            <Ticket className="size-4" aria-hidden />
            {mine ? "Open your stub book" : `Open ${username}'s stub book`}
          </Link>
          <span className="text-sm text-ink-500">{mine ? "Earlier months, and the history you brought in, live there." : "Every earlier month lives there."}</span>
        </div>
      )}
    </ProfileSection>
  );
}
