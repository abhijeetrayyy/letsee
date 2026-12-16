"use client";

import useSWR from "swr";
import { Lock, Ticket } from "lucide-react";
import Link from "@components/ui/AppLink";
import DiaryStub from "@components/profile/stubs/DiaryStub";
import { fetchDiary } from "@/lib/db/viewings";
import { byMonth, monthLabel, stubCount } from "@/lib/profile/stubBook";
import ProfileSection from "./ProfileSection";
import type { Audience } from "./profileLogic";

/** How many stubs the strip shows before the book takes over. */
export const STRIP = 8;
/** The diary read the strip and the year card share (one request between them). */
export const diaryKey = (userId: string) => ["diary", userId, STRIP] as const;
export const fetchStrip = (userId: string) => fetchDiary(userId, { limit: STRIP });

/**
 * The diary as a strip of stubs (board Profile): the latest viewings, a month
 * at a time, then the stub book, which holds the rest — every year, and the
 * history someone brought in. Read in the browser; RLS on `viewings` decides
 * what a visitor gets, and `profile_show_diary` whether the strip is shown to
 * them at all.
 */
export default function StubStrip({
  userId,
  username,
  mine,
  open,
  audience,
}: {
  userId: string;
  username: string;
  /** Your own profile, in your own view. */
  mine: boolean;
  /** Whether this viewer is shown the diary. */
  open: boolean;
  /** Who else sees it, said on your own strip. */
  audience: Audience;
}) {
  const { data, error, isLoading, mutate } = useSWR(open ? diaryKey(userId) : null, () => fetchStrip(userId), { revalidateOnFocus: false });
  const book = `/app/profile/${encodeURIComponent(username)}/stubs`;

  if (!open) {
    return (
      <section id="diary" aria-label="Diary" className="flex scroll-mt-20 items-start gap-3.5 rounded-card border border-line bg-raised px-5 py-5">
        <Lock className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden />
        <p className="text-sm leading-relaxed text-ink-300">
          {username} keeps their diary to themselves. You can still see what they&apos;re watching, their lists and their public takes.
        </p>
      </section>
    );
  }

  const entries = (data ?? []).filter((e) => e.itemName);
  const months = byMonth(entries).slice(0, 2);
  const who = audience.who === "everyone" && audience.diary ? "Anyone can see your diary" : audience.who === "followers" && audience.diary ? "The people you accept see your diary" : "Only you see your diary";

  return (
    <ProfileSection
      id="diary"
      title="Diary"
      description="Every log prints a stub"
      action={
        mine ? (
          <Link href="/app/settings#privacy" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-hover px-3 text-xs text-ink-300 hover:text-ink-0">
            <Lock className="size-3.5" aria-hidden />
            {who}
          </Link>
        ) : null
      }
    >
      {isLoading && !entries.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-card bg-raised" />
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
          {mine ? (
            <>
              Nothing in your diary yet. Log a film or an episode with its day and it prints a stub here. Logged them somewhere else?{" "}
              <Link href="/app/import" className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
                Bring your history
              </Link>
              .
            </>
          ) : (
            `Nothing in ${username}'s diary yet.`
          )}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {months.map((m) => (
            <div key={m.month} className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <h3 className="font-mono text-xs font-normal uppercase tracking-wider text-ink-0">{monthLabel(m.items[0].watchedOn)}</h3>
                <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{stubCount(m.items.length)}</span>
                <span aria-hidden className="h-px flex-1 bg-line" />
              </div>
              <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {m.items.map((e) => (
                  <DiaryStub key={e.id} entry={e} isOwner={mine} />
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      {entries.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href={book} className="inline-flex h-11 items-center gap-2 rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-opacity hover:opacity-90">
            <Ticket className="size-4" aria-hidden />
            {mine ? "Open your stub book" : `Open ${username}'s stub book`}
          </Link>
          <span className="text-sm text-ink-500">{mine ? "Earlier months, and the history you brought in, live there." : "Every earlier month lives there."}</span>
        </div>
      )}
    </ProfileSection>
  );
}
