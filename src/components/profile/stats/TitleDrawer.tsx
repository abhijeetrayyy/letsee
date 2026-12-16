"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import AppLink from "@components/ui/AppLink";
import { LoaderCircle } from "lucide-react";
import Sheet from "@components/ds/Sheet";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { formatStars } from "@/utils/ratingScale";
import type { TitleQuery, TitleRow } from "./types";

const PAGE_SIZE = 24;

/**
 * The titles behind one bar.
 *
 * ── Why this exists at all ─────────────────────────────────────────────────
 * "You have watched 90 things rated 6–7" is a fact nobody can do anything
 * with. *Which* 90 is the interesting part, and it is the difference between a
 * chart people look at once and one they use. Every bar in this section opens
 * this sheet (ds/Sheet: Escape, the scrim and the close button all shut it,
 * and focus goes back to the bar).
 *
 * Paged, never "load everything": the RPC caps a page at 100 and reports the
 * true total, so a 3,000-title bucket costs the same first paint as a 12-title
 * one.
 */
export default function TitleDrawer({
  userId,
  query,
  onClose,
}: {
  userId: string;
  query: TitleQuery;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<TitleRow[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  /** Bumped by Try again, to read the first page once more. */
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(
    async (offset: number) => {
      const params = new URLSearchParams({
        userId,
        source: query.source,
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (query.bucket != null) params.set("bucket", String(query.bucket));
      if (query.type) params.set("type", query.type);
      if (query.genre) params.set("genre", query.genre);
      if (query.decade != null) params.set("decade", String(query.decade));

      const response = await fetch(`/api/profile/stats/titles?${params}`);
      if (!response.ok) throw new Error(String(response.status));
      return (await response.json()) as {
        data: TitleRow[];
        total: number;
        hasMore: boolean;
      };
    },
    [userId, query],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    load(0)
      .then((payload) => {
        if (cancelled) return;
        setRows(payload.data);
        setTotal(payload.total);
        setHasMore(payload.hasMore);
      })
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, attempt]);

  const loadMore = async () => {
    setLoadingMore(true);
    setError(false);
    try {
      const payload = await load(rows.length);
      setRows((current) => [...current, ...payload.data]);
      setHasMore(payload.hasMore);
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const left = total - rows.length;

  return (
    <Sheet open onClose={onClose} title={query.label} description={loading ? undefined : `${total.toLocaleString("en-GB")} ${total === 1 ? "title" : "titles"}`}>
      {loading ? (
        <ul aria-busy="true" aria-label="Loading the titles" className="-mx-2 space-y-1">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 p-2">
              <span className="h-13.5 w-9 shrink-0 rounded-xs bg-hover" />
              <span className="flex-1 space-y-1.5">
                <span className="block h-3.5 w-2/3 rounded-full bg-hover" />
                <span className="block h-3 w-1/4 rounded-full bg-hover" />
              </span>
            </li>
          ))}
        </ul>
      ) : error && rows.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          <p className="text-sm text-ink-400">These titles didn&rsquo;t load.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-secondary min-h-11">
            Try again
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="py-4 text-sm text-ink-500">No titles here.</p>
      ) : (
        <>
          <ul className="-mx-2 space-y-0.5">
            {rows.map((row) => (
              <li key={`${row.item_type}:${row.item_id}`}>
                <AppLink
                  href={titlePath(row.item_type, row.item_id, row.title)}
                  className="flex items-center gap-3 rounded-control p-2 transition-colors hover:bg-hover"
                >
                  <Image
                    src={getPosterUrl(row.image_url, "w92")}
                    alt=""
                    width={36}
                    height={54}
                    className="h-13.5 w-9 shrink-0 rounded-xs bg-hover object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-base text-ink-0">
                      {row.title ?? "Untitled"}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-500">
                      {[row.release_year, row.item_type === "tv" ? "Series" : "Film"].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-xs tabular-nums">
                    {row.your_score != null && (
                      <span className="text-right">
                        <span className="block font-mono text-ink-0">{formatStars(row.your_score)}★</span>
                        <span className="block text-ink-500">you</span>
                      </span>
                    )}
                    {row.crowd_score != null && (
                      <span className="text-right">
                        <span className="block font-mono text-ink-400">{row.crowd_score.toFixed(1)}</span>
                        <span className="block text-ink-500">TMDB</span>
                      </span>
                    )}
                  </span>
                </AppLink>
              </li>
            ))}
          </ul>

          {error && (
            <p role="alert" className="mt-3 text-sm text-danger">
              The next ones didn&rsquo;t load. Try again.
            </p>
          )}

          {hasMore && (
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              aria-busy={loadingMore || undefined}
              className="btn-secondary mt-3 min-h-11 w-full disabled:opacity-60"
            >
              {loadingMore && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
              Show more
              <span className="font-mono text-xs tabular-nums text-ink-500">· {left.toLocaleString("en-GB")} left</span>
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}
