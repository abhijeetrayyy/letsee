"use client";

import { useContext, useMemo } from "react";
import useSWR from "swr";
import { ArrowRight, Heart } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath, personPath, titlePath } from "@/utils/urls";
import { peopleOnTitles } from "@/lib/db/search";
import { listsWithTitles } from "@/lib/search/find";
import type { RoomPerson } from "@/lib/db/rooms";
import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";

/** A TMDB multi-search hit for a person, as Find receives it. */
export type PersonHit = {
  id: number;
  name?: string;
  profile_path?: string | null;
  known_for_department?: string;
  known_for?: { id?: number; media_type?: string; title?: string; name?: string }[];
};

/** Below this many TMDB votes a credit is a short or early work, not one of their films. */
const MIN_VOTES = 20;

const DEPARTMENT: Record<string, string> = { Acting: "Actor", Directing: "Director", Writing: "Writer", Production: "Producer", Sound: "Composer", Camera: "Cinematographer", Editing: "Editor" };

type Marked = WorkItem & { mark: "Favourite" | "Watched" | "Watching" | "Watch later" | null };

/**
 * When the query is a person (Find board, "bardem"): them first — who they
 * are, what of theirs is in your favourites — then the others with that
 * name, their films with yours first, lists that have their films, and your
 * people who've seen them. Their work is the edge-cached `/api/person-work`
 * (the same entry their page and every title page use); the rest are small
 * reads under your own RLS.
 */
export default function PersonResult({ hit, others, yourPeople, signedIn }: { hit: PersonHit; others: PersonHit[]; yourPeople: RoomPerson[]; signedIn: boolean }) {
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const name = hit.name ?? "";
  const { data: work } = useSWR<PersonWorkResponse>(`/api/person-work?id=${hit.id}`, swrFetcher, { revalidateOnFocus: false });

  const films = useMemo<Marked[]>(() => {
    if (!work) return [];
    const seen = new Set<string>();
    const all: WorkItem[] = [];
    for (const w of [...work.directed, ...work.created, ...work.acted]) {
      const k = `${w.type}:${w.id}`;
      if (seen.has(k) || (w.votes ?? MIN_VOTES) < MIN_VOTES) continue;
      seen.add(k);
      all.push(w);
    }
    const markOf = (w: WorkItem): Marked["mark"] => {
      if (hasFavorite(w.id, w.type)) return "Favourite";
      const s = getStatus(w.id, w.type);
      return s === "watched" ? "Watched" : s === "watching" ? "Watching" : s === "watchlist" ? "Watch later" : null;
    };
    const order = ["Favourite", "Watched", "Watching", "Watch later"];
    return all
      .map((w) => ({ ...w, mark: markOf(w) }))
      .sort((a, b) => (a.mark ? order.indexOf(a.mark) : 9) - (b.mark ? order.indexOf(b.mark) : 9) || (b.votes ?? 0) - (a.votes ?? 0));
  }, [work, getStatus, hasFavorite]);

  const favourites = films.filter((f) => f.mark === "Favourite");
  const top = films.slice(0, 12).map((f) => ({ id: f.id, type: f.type, title: f.title }));
  const keys = top.map((t) => `${t.type}:${t.id}`);
  const { data: lists } = useSWR(top.length ? ["lists-with", keys.join(",")] : null, () => listsWithTitles(top, 3), { revalidateOnFocus: false });
  const { data: seenBy } = useSWR(yourPeople.length && keys.length ? ["seen-by", keys.join(","), yourPeople.length] : null, () => peopleOnTitles(yourPeople, keys), { revalidateOnFocus: false });
  const yourPeopleOnThem = [...new Map([...(seenBy?.values() ?? [])].flat().map((p) => [p.id, p])).values()].slice(0, 4);
  const firstSeenBy = (p: RoomPerson) => top.find((t) => seenBy?.get(`${t.type}:${t.id}`)?.some((x) => x.id === p.id))?.title;

  const role = hit.known_for_department ? DEPARTMENT[hit.known_for_department] ?? hit.known_for_department : null;
  const knownFor = (hit.known_for ?? []).map((k) => k.title ?? k.name).filter(Boolean).slice(0, 2) as string[];
  const href = personPath(hit.id, name);
  const shownFilms = films.slice(0, 7);

  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Person">
        <p className="mb-2 font-mono text-xs uppercase tracking-wide text-ink-500">Person</p>
        <Link
          data-result
          href={href}
          className="flex items-center gap-4 rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {hit.profile_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={getPosterUrl(hit.profile_path, "w185")} alt="" className="aspect-2/3 w-16 shrink-0 rounded-media bg-hover object-cover sm:w-20" />
          ) : (
            <Avatar name={name} size={64} />
          )}
          <span className="min-w-0 flex-1">
            <strong className="block font-display text-2xl font-normal text-ink-0">{name}</strong>
            <span className="mt-0.5 block text-sm text-ink-400">{[role, knownFor.length ? `known for ${knownFor.join(" and ")}` : null].filter(Boolean).join(" · ")}</span>
            {signedIn && favourites.length > 0 && (
              <span className="mt-1.5 flex items-center gap-1.5 text-sm text-accent">
                <Heart className="size-3.5 fill-current" aria-hidden />
                In {favourites.length === 1 ? "one" : favourites.length} of your favourites
              </span>
            )}
          </span>
          <span className="hidden shrink-0 gap-1.5 sm:flex" aria-hidden>
            {films
              .filter((f) => f.mark && f.posterPath)
              .slice(0, 3)
              .map((f) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${f.type}:${f.id}`} src={getPosterUrl(f.posterPath, "w92")} alt="" className="aspect-2/3 w-11 rounded-media object-cover" />
              ))}
          </span>
          <ArrowRight className="size-4 shrink-0 text-ink-500" aria-hidden />
        </Link>
      </section>

      {others.length > 0 && (
        <section aria-label="Others with that name">
          <p className="mb-2 font-mono text-xs uppercase tracking-wide text-ink-500">Others with that name</p>
          <ul className="divide-y divide-line">
            {others.slice(0, 3).map((o) => (
              <li key={o.id}>
                <Link data-result href={personPath(o.id, o.name)} className="-mx-2 flex min-h-11 items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  {o.profile_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={getPosterUrl(o.profile_path, "w92")} alt="" loading="lazy" className="size-9 shrink-0 rounded-full bg-hover object-cover" />
                  ) : (
                    <Avatar name={o.name ?? ""} size={36} />
                  )}
                  <span className="min-w-0 truncate text-sm text-ink-400">
                    <strong className="font-medium text-ink-0">{o.name}</strong>
                    {o.known_for_department && ` · ${(DEPARTMENT[o.known_for_department] ?? o.known_for_department).toLowerCase()}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shownFilms.length > 0 && (
        <section aria-label={`${name}'s films`}>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <p className="font-mono text-xs uppercase tracking-wide text-ink-500">Their films{signedIn ? ", yours first" : ""}</p>
            <Link href={href} className="inline-flex min-h-11 items-center text-sm font-medium text-ink-400 hover:text-ink-0">
              All on their page
            </Link>
          </div>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {shownFilms.map((f) => (
              <li key={`${f.type}:${f.id}`} className="min-w-0">
                <Link data-result href={titlePath(f.type, f.id, f.title)} className="group block rounded-media focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <span className="relative block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(f.posterPath, "w185")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover transition-opacity group-hover:opacity-90" />
                    {signedIn && f.mark && (
                      <span className={`absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${f.mark === "Favourite" ? "bg-action text-on-action" : "bg-page/90 text-ink-0"}`}>{f.mark}</span>
                    )}
                  </span>
                  <strong className="mt-1.5 block truncate text-sm font-medium text-ink-0">{f.title}</strong>
                  {f.year && <span className="block text-xs text-ink-500">{f.year}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lists && lists.length > 0 && (
        <section aria-label="Lists with their films">
          <p className="mb-2 font-mono text-xs uppercase tracking-wide text-ink-500">Lists with their films</p>
          <ul className="grid gap-2">
            {lists.map((l) => (
              <li key={l.id}>
                <Link data-result href={listPath(l.id, l.name)} className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <span className="flex shrink-0 gap-1" aria-hidden>
                    {l.posters.map((p, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={getPosterUrl(p, "w92")} alt="" loading="lazy" className="aspect-2/3 w-8 rounded-media bg-hover object-cover" />
                    ))}
                  </span>
                  <span className="min-w-0 text-sm text-ink-400">
                    <strong className="block truncate font-medium text-ink-0">{l.name}</strong>
                    <span className="block truncate">
                      {l.owner ? `${l.owner} · ` : ""}has {l.has.slice(0, 2).join(" and ")}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {yourPeopleOnThem.length > 0 && (
        <section aria-label="Your people and them">
          <p className="mb-2 font-mono text-xs uppercase tracking-wide text-ink-500">Your people and {name.split(" ")[0]}</p>
          <ul className="grid gap-2">
            {yourPeopleOnThem.map((p) => (
              <li key={p.id}>
                <Link href={`/app/people/${encodeURIComponent(p.username)}`} className="-mx-2 flex min-h-11 items-center gap-3 rounded-control px-2 py-1.5 text-sm text-ink-400 transition-colors hover:bg-raised">
                  <Faces people={[p]} size={28} />
                  <span className="min-w-0 truncate">
                    <strong className="font-medium text-ink-0">{p.username}</strong> has seen {firstSeenBy(p)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
