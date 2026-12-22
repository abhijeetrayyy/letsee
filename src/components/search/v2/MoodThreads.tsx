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
import { SectionHead, scroller } from "./sections";

/** Three posters across the tray: one at each edge and one between, overlapping where it's narrow. */
const AT = ["left-0", "left-1/2 -translate-x-1/2", "right-0"];

/**
 * What are you in the mood for? (Find board.) Threads pulled from TMDB
 * keywords, each starting from something already in your diary: the films on
 * a thread are one edge-cached answer per thread (`/api/threads`), and which
 * you've seen comes from your own marks, already loaded. A thread opens
 * Browse on its keyword, in place. On a phone the cards are one row.
 */
export default function MoodThreads({ signedIn, onOpen }: { signedIn: boolean; onOpen: (e: React.MouseEvent<HTMLAnchorElement>) => void }) {
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const markOf = (id: number): Mark => (hasFavorite(id, "movie") ? "favourite" : getStatus(id, "movie") === "watched" ? "watched" : getStatus(id, "movie") === "watchlist" ? "later" : null);
  const seen = (id: number) => markOf(id) === "favourite" || markOf(id) === "watched";
  // Eight requests, each its own CDN entry shared by everyone; one cache entry here.
  const { data } = useSWR(["threads", THREADS.map((t) => t.key).join(",")], () => Promise.all(THREADS.map(fetchThread)), { revalidateOnFocus: false });
  const loaded = (data ?? []).filter((t): t is { thread: Thread; films: ThreadResponse["films"] } => !!t && t.films.length >= 3);
  const ordered = orderThreads(loaded, markOf);
  if (data && !ordered.length) return null;

  return (
    <section aria-labelledby="mood-h">
      <SectionHead id="mood-h" title="What are you in the mood for?">
        Threads pulled from TMDB keywords.{signedIn ? " Each one starts from something already in your diary." : " Pick one and see where it goes."}
      </SectionHead>
      <ul className={`${scroller} sm:grid-cols-2 lg:grid-cols-4`} aria-hidden={!data || undefined}>
        {!data
          ? THREADS.map((t) => <li key={t.key} className="h-76 w-70 shrink-0 rounded-card bg-hover sm:w-auto" />)
          : ordered.map(({ thread, films }) => {
              const posters = [...films.filter((f) => seen(f.id)).slice(0, 2), ...films.filter((f) => !seen(f.id))].slice(0, 3);
              return (
                <li key={thread.key} className="w-70 shrink-0 snap-start sm:w-auto">
                  <Link href={buildBrowseUrl({ keyword: String(thread.keyword) })} onClick={onOpen} className="flex h-full flex-col gap-3.5 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
                    <span className="relative block h-42 overflow-hidden rounded-media bg-hover" aria-hidden>
                      {posters.map((f, i) => (
                        <span key={f.id} className={`absolute top-3.5 block w-24 ${AT[i]}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-active object-cover shadow-lg" />
                          {seen(f.id) && (
                            <span className={`absolute -top-1.5 grid size-5.5 place-items-center rounded-full border-2 border-raised bg-action text-on-action ${i === 2 ? "right-1" : "-right-1.5"}`}>
                              <Check className="size-3" strokeWidth={3.2} />
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{thread.label}</span>
                      <strong className="font-display text-2xl font-medium leading-tight text-ink-0">{thread.name}</strong>
                      <span className="text-sm text-ink-400">{threadLine(films, markOf)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
      </ul>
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
