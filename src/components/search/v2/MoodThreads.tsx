"use client";

import { useContext } from "react";
import useSWR from "swr";
import { Check } from "lucide-react";
import Link from "@components/ui/AppLink";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { buildBrowseUrl } from "@/utils/browseUrl";
import { THREADS, orderThreads, threadLine, type Mark, type Thread, type ThreadResponse } from "@/lib/search/threads";

/**
 * What are you in the mood for? (Find board.) Threads pulled from TMDB
 * keywords, each starting from something already in your diary: the films on
 * a thread are one edge-cached answer per thread (`/api/threads`), and which
 * you've seen comes from your own marks, already loaded. A thread opens
 * Browse on its keyword, in place.
 */
export default function MoodThreads({ onOpen }: { onOpen: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const markOf = (id: number): Mark => (hasFavorite(id, "movie") ? "favourite" : getStatus(id, "movie") === "watched" ? "watched" : getStatus(id, "movie") === "watchlist" ? "later" : null);
  // Eight requests, each its own CDN entry shared by everyone; one cache entry here.
  const { data } = useSWR(["threads", THREADS.map((t) => t.key).join(",")], () => Promise.all(THREADS.map(fetchThread)), { revalidateOnFocus: false });
  const loaded = (data ?? []).filter((t): t is { thread: Thread; films: ThreadResponse["films"] } => !!t && t.films.length >= 3);
  const ordered = orderThreads(loaded, markOf);

  return (
    <section aria-labelledby="mood-h">
      <h2 id="mood-h" className="font-display text-3xl text-ink-0">
        What are you in the mood for?
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">Threads pulled from TMDB keywords. Each one starts from something already in your diary.</p>
      {ordered.length === 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
          {THREADS.slice(0, 4).map((t) => (
            <li key={t.key} className="h-56 rounded-card bg-hover" />
          ))}
        </ul>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ordered.map(({ thread, films }) => {
            const posters = [...films.filter((f) => markOf(f.id) === "favourite" || markOf(f.id) === "watched").slice(0, 2), ...films.filter((f) => markOf(f.id) !== "favourite" && markOf(f.id) !== "watched")].slice(0, 3);
            return (
              <li key={thread.key}>
                <Link href={buildBrowseUrl({ keyword: String(thread.keyword) })} onClick={onOpen} className="flex h-full flex-col gap-3 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
                  <span className="grid grid-cols-3 gap-1.5" aria-hidden>
                    {posters.map((f) => (
                      <span key={f.id} className="relative block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                        {(markOf(f.id) === "watched" || markOf(f.id) === "favourite") && (
                          <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-action text-on-action">
                            <Check className="size-3" />
                          </span>
                        )}
                      </span>
                    ))}
                  </span>
                  <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{thread.label}</span>
                  <strong className="-mt-2 font-display text-xl font-normal text-ink-0">{thread.name}</strong>
                  <span className="text-sm text-ink-400">{threadLine(films, markOf)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** One thread's films, or nothing if it didn't come: the others still show. */
async function fetchThread(thread: Thread): Promise<{ thread: Thread; films: ThreadResponse["films"] } | null> {
  try {
    const body = await swrFetcher<ThreadResponse>(`/api/threads?key=${thread.key}`);
    return { thread, films: body.films };
  } catch {
    return null;
  }
}
