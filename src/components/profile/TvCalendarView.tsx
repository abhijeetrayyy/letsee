"use client";

import Link from "@components/ui/AppLink";
import { useCallback, useEffect, useState } from "react";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

type CalendarData = Record<string, Array<{
  show_id: string;
  show_name: string;
  show_image: string | null;
  season_number: number;
  episode_number: number;
  watched_at: string;
}>>;

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;
const yearOptions = Array.from({ length: 10 }, (_, i) => currentYear - i);
const monthName = (m: number, style: "short" | "long") => new Date(2000, m - 1).toLocaleDateString(undefined, { month: style });

/** The filter pills the series list above uses (ProfileTvProgress). */
const chip = (on: boolean) =>
  `inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium transition-colors ${
    on ? "bg-action text-on-action" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
  }`;

/**
 * Episodes by the day they were watched, a month (or a year) at a time —
 * "Episodes by month" under Series progress. The year and the month are pills,
 * always on screen, so an empty month is somewhere to move on from rather than
 * a dead end.
 */
export default function TvCalendarView({
  userId,
  isOwner = false,
}: {
  userId: string;
  isOwner?: boolean;
}) {
  const [data, setData] = useState<CalendarData>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [selectedMonth, setSelectedMonth] = useState(String(currentMonth));
  const [totalEpisodes, setTotalEpisodes] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const params = new URLSearchParams({ userId });
      if (selectedYear) params.set("year", selectedYear);
      if (selectedMonth) params.set("month", selectedMonth);

      const res = await fetch(`/api/profile/tv-calendar?${params.toString()}`);
      if (!res.ok) throw new Error(String(res.status));
      const result = await res.json();
      setData(result.data ?? {});
      setTotalEpisodes(result.totalEpisodes ?? 0);
    } catch (e) {
      console.error(e);
      setData({});
      setTotalEpisodes(0);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [userId, selectedYear, selectedMonth]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const sortedDates = Object.keys(data).sort((a, b) => b.localeCompare(a));
  const year = Number(selectedYear);
  const month = selectedMonth ? Number(selectedMonth) : null;
  // A month that hasn't happened yet can't hold anything.
  const months = Array.from({ length: year === currentYear ? currentMonth : 12 }, (_, i) => i + 1);
  const period = month ? `${monthName(month, "long")} ${year}` : String(year);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div role="group" aria-label="Year" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {yearOptions.map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={selectedYear === String(y)}
              onClick={() => {
                setSelectedYear(String(y));
                setSelectedMonth("");
              }}
              className={`${chip(selectedYear === String(y))} font-mono tabular-nums`}
            >
              {y}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Month" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          <button type="button" aria-pressed={!month} onClick={() => setSelectedMonth("")} className={chip(!month)}>
            All year
          </button>
          {months.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={month === m}
              aria-label={monthName(m, "long")}
              onClick={() => setSelectedMonth(String(m))}
              className={chip(month === m)}
            >
              {monthName(m, "short")}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div aria-busy="true" aria-label="Loading the episodes" className="flex flex-col gap-6">
          <div className="h-4 w-40 rounded-full bg-hover" />
          {[3, 2].map((rows, day) => (
            <div key={day} className="flex flex-col gap-2">
              <div className="h-3 w-24 rounded-full bg-hover" />
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="flex min-h-14 items-center gap-3 border-b border-line py-2">
                  <div className="h-12 w-8 shrink-0 rounded-xs bg-hover" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-1/2 rounded-full bg-hover" />
                    <div className="h-3 w-16 rounded-full bg-hover" />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : failed ? (
        <p className="text-sm text-ink-400">
          The episodes didn&apos;t load.{" "}
          <button type="button" onClick={() => void fetchData()} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      ) : totalEpisodes === 0 ? (
        <p className="text-sm text-ink-500">
          {isOwner ? `No episodes logged in ${period}.` : `No episodes in ${period}.`}
          {month ? (
            <>
              {" "}
              <button type="button" onClick={() => setSelectedMonth("")} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
                See all of {year}
              </button>
            </>
          ) : isOwner ? (
            " Mark an episode on any series and the day you watched it shows up here."
          ) : null}
        </p>
      ) : (
        <>
          <p className="text-sm text-ink-500">
            <span className="font-mono tabular-nums text-ink-0">{totalEpisodes.toLocaleString()}</span> {totalEpisodes === 1 ? "episode" : "episodes"} in {period}
          </p>

          <div className="flex flex-col gap-6">
            {sortedDates.map((date) => {
              const episodes = data[date];
              const day = new Date(date + "T00:00:00").toLocaleDateString(undefined, {
                weekday: "short",
                day: "numeric",
                month: "short",
              });

              return (
                <section key={date} aria-label={day}>
                  <h3 className="mb-1 font-mono text-xs uppercase tracking-wider text-ink-500">
                    {day} · {episodes.length} {episodes.length === 1 ? "episode" : "episodes"}
                  </h3>
                  <ul className="flex flex-col">
                    {episodes.map((ep, idx) => (
                      <li key={`${ep.show_id}-${ep.season_number}-${ep.episode_number}-${idx}`} className="border-b border-line last:border-0">
                        <Link
                          href={titlePath("tv", ep.show_id, ep.show_name)}
                          className="-mx-2 flex min-h-14 items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-hover"
                        >
                          {ep.show_image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              loading="lazy"
                              decoding="async"
                              src={getPosterUrl(ep.show_image, "w92")}
                              alt=""
                              className="h-12 w-8 shrink-0 rounded-xs bg-hover object-cover"
                            />
                          ) : (
                            <span aria-hidden className="h-12 w-8 shrink-0 rounded-xs bg-hover" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-display text-base text-ink-0">{ep.show_name}</span>
                            <span className="block font-mono text-xs text-ink-500">
                              S{ep.season_number} E{ep.episode_number}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">
                            {new Date(ep.watched_at).toLocaleTimeString(undefined, {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
