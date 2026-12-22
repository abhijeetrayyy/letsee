"use client";

import { useContext, useMemo } from "react";
import useSWR from "swr";
import { ArrowRight, Check } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { swrFetcher } from "@/utils/swrFetcher";
import { getPosterUrl } from "@/utils/imageUrl";
import { personPath, titlePath } from "@/utils/urls";
import { peopleOnTitles } from "@/lib/db/search";
import { listsWithTitles } from "@/lib/search/find";
import type { RoomPerson } from "@/lib/db/rooms";
import type { PersonWorkResponse, WorkItem } from "@/app/api/person-work/route";
import { Label, ListRow } from "./rows";
import type { TmdbHit } from "./useTitleSearch";

/** A TMDB multi-search hit for a person, as Find receives it. */
export type PersonHit = Pick<TmdbHit, "id" | "name" | "profile_path" | "known_for_department" | "known_for">;

/** Below this many TMDB votes a credit is a short or early work, not one of their films. */
const MIN_VOTES = 20;

const DEPARTMENT: Record<string, string> = { Acting: "Actor", Directing: "Director", Writing: "Writer", Production: "Producer", Sound: "Composer", Camera: "Cinematographer", Editing: "Editor" };
const roleOf = (h: PersonHit) => (h.known_for_department ? DEPARTMENT[h.known_for_department] ?? h.known_for_department : null);

type Mark = "Favourite" | "Watched" | "Watching" | "Watch later" | null;
type Marked = WorkItem & { mark: Mark };

/**
 * When the query is a person (Find board, "bardem"): them first — who they
 * are, what of theirs is in your favourites — then the others with that name
 * and their films with yours first; beside those, lists that have their films
 * and your people who've seen them. Their work is the edge-cached
 * `/api/person-work` (the same entry their page and every title page use);
 * the rest are small reads under your own RLS.
 */
export function usePersonResult(hit: PersonHit | null, yourPeople: RoomPerson[]) {
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const { data: work } = useSWR<PersonWorkResponse>(hit ? `/api/person-work?id=${hit.id}` : null, swrFetcher, { revalidateOnFocus: false });

  const films = useMemo<Marked[]>(() => {
    if (!work) return [];
    const seen = new Set<string>();
    const all: WorkItem[] = [];
    for (const w of [...work.directed, ...work.created, ...(work.scored ?? []), ...work.acted]) {
      const k = `${w.type}:${w.id}`;
      if (seen.has(k) || (w.votes ?? MIN_VOTES) < MIN_VOTES) continue;
      seen.add(k);
      all.push(w);
    }
    const markOf = (w: WorkItem): Mark => {
      if (hasFavorite(w.id, w.type)) return "Favourite";
      const s = getStatus(w.id, w.type);
      return s === "watched" ? "Watched" : s === "watching" ? "Watching" : s === "watchlist" ? "Watch later" : null;
    };
    const order = ["Favourite", "Watched", "Watching", "Watch later"];
    return all
      .map((w) => ({ ...w, mark: markOf(w) }))
      .sort((a, b) => (a.mark ? order.indexOf(a.mark) : 9) - (b.mark ? order.indexOf(b.mark) : 9) || (b.votes ?? 0) - (a.votes ?? 0));
  }, [work, getStatus, hasFavorite]);

  const top = films.slice(0, 12).map((f) => ({ id: f.id, type: f.type, title: f.title }));
  const keys = top.map((t) => `${t.type}:${t.id}`);
  const { data: lists } = useSWR(top.length ? ["lists-with", keys.join(",")] : null, () => listsWithTitles(top, 3), { revalidateOnFocus: false });
  const { data: seenBy } = useSWR(yourPeople.length && keys.length ? ["seen-by", keys.join(","), yourPeople.length] : null, () => peopleOnTitles(yourPeople, keys), { revalidateOnFocus: false });
  const onThem = [...new Map([...(seenBy?.values() ?? [])].flat().map((p) => [p.id, p])).values()]
    .slice(0, 4)
    .map((person) => ({ person, seen: top.find((t) => seenBy?.get(`${t.type}:${t.id}`)?.some((x) => x.id === person.id))?.title ?? null }));
  return { films, lists: lists ?? [], onThem };
}

export type PersonData = ReturnType<typeof usePersonResult>;

/** The part of a name the query matched, underlined in green. */
function Matched({ name, q }: { name: string; q: string }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    <>
      {name.split(" ").map((part, i) => {
        const hit = words.some((w) => part.toLowerCase().startsWith(w));
        return (
          <span key={i}>
            {i > 0 && " "}
            <span className={hit ? "underline decoration-action decoration-3 underline-offset-4" : ""}>{part}</span>
          </span>
        );
      })}
    </>
  );
}

export default function PersonResult({ hit, others, q, data, signedIn }: { hit: PersonHit; others: PersonHit[]; q: string; data: PersonData; signedIn: boolean }) {
  const { films } = data;
  const name = hit.name ?? "";
  const href = personPath(hit.id, name);
  const favourites = films.filter((f) => f.mark === "Favourite");
  const yours = films.filter((f) => f.mark);
  const knownFor = (hit.known_for ?? []).map((k) => k.title ?? k.name).filter(Boolean).slice(0, 2) as string[];
  const faces = (yours.length ? yours : films).filter((f) => f.posterPath).slice(0, 3);
  // "Also called Bardem" only when it is true: the word they typed is a name they all share.
  const word = name.split(" ").find((n) => q.toLowerCase().split(/\s+/).some((w) => w && n.toLowerCase().startsWith(w)));
  const shown = others.slice(0, 3);
  const shared = word && shown.every((o) => (o.name ?? "").toLowerCase().split(" ").includes(word.toLowerCase()));

  return (
    <div className="flex min-w-0 flex-col gap-5.5 max-md:w-full">
      <section aria-label="Person">
        <Label>Person</Label>
        <Link
          data-result
          href={href}
          className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card border-2 border-ink-0 bg-raised p-3.5 transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:bg-page md:p-4"
        >
          {hit.profile_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={getPosterUrl(hit.profile_path, "w185")} alt="" className="size-16 shrink-0 rounded-full bg-hover object-cover object-[50%_20%] md:size-21" />
          ) : (
            <Avatar name={name} size={64} />
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-1 md:basis-65 md:gap-1.5">
            <strong className="text-xl font-semibold leading-tight tracking-tight text-ink-0 md:text-2xl md:leading-tight">
              <Matched name={name} q={q} />
            </strong>
            <span className="text-sm text-ink-400">{[roleOf(hit), knownFor.length ? `known for ${knownFor.join(" and ")}` : null].filter(Boolean).join(" · ")}</span>
            {signedIn && favourites.length > 0 && (
              <span className="flex items-center gap-1.5 text-sm font-semibold text-accent">
                <Check className="size-4" aria-hidden />
                In {favourites.length === 1 ? "one" : favourites.length} of your favourites
              </span>
            )}
          </span>
          <span className="hidden shrink-0 gap-2.5 md:flex" aria-hidden>
            {faces.map((f) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${f.type}:${f.id}`}
                src={getPosterUrl(f.posterPath, "w92")}
                alt=""
                className={`aspect-2/3 w-11.5 rounded-media object-cover ${f.mark === "Favourite" ? "outline-2 outline-offset-2 outline-action" : ""}`}
              />
            ))}
          </span>
          <span aria-hidden className="flex shrink-0 items-center gap-2 font-mono text-xs uppercase tracking-wide text-ink-500">
            <span className="max-md:hidden">Enter</span>
            <ArrowRight className="size-5 text-ink-0" />
          </span>
        </Link>

        {others.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <span className="text-sm text-ink-500">{shared ? `Also called ${word}` : "Others with that name"}</span>
            {shown.map((o) => (
              <Link
                key={o.id}
                data-result
                href={personPath(o.id, o.name)}
                className="inline-flex h-11 max-w-full items-center gap-2.5 rounded-full border border-line bg-raised pl-1 pr-3.5 text-sm text-ink-500 transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {o.profile_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={getPosterUrl(o.profile_path, "w92")} alt="" loading="lazy" className="size-9 shrink-0 rounded-full bg-hover object-cover" />
                ) : (
                  <Avatar name={o.name ?? ""} size={36} />
                )}
                <span className="truncate">
                  <strong className="font-semibold text-ink-0">{o.name}</strong>
                  {roleOf(o) && ` · ${roleOf(o)!.toLowerCase()}`}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {films.length > 0 && (
        <section aria-label={`${name}'s films`}>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <Label flush>Their films{signedIn && yours.length > 0 ? ", yours first" : ""}</Label>
            <Link href={href} className="shrink-0 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
              All on their page
            </Link>
          </div>
          <PosterGrid films={films.slice(0, 7)} />
        </section>
      )}
    </div>
  );
}

const TAG: Record<NonNullable<Mark>, string> = {
  Favourite: "bg-action text-on-action",
  Watched: "bg-raised text-ink-0",
  Watching: "bg-inverse text-ink-900",
  "Watch later": "bg-raised text-ink-0",
};

/** Seven posters across, each tagged with where you stand with it. */
export function PosterGrid({ films }: { films: Marked[] }) {
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:gap-4 lg:grid-cols-7">
      {films.map((f, i) => (
        <li key={`${f.type}:${f.id}`} className={`min-w-0 ${i >= 6 ? "max-sm:hidden" : ""}`}>
          <Link data-result href={titlePath(f.type, f.id, f.title)} className="group flex flex-col gap-2 rounded-media focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            <span className="relative block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(f.posterPath, "w342")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover transition-opacity group-hover:opacity-90" />
              {f.mark && <span className={`absolute bottom-1.5 left-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${TAG[f.mark]}`}>{f.mark}</span>}
            </span>
            <span className="flex min-w-0 flex-col">
              <strong className="line-clamp-2 text-sm font-semibold leading-snug text-ink-0">{f.title}</strong>
              {f.year && <span className="text-xs text-ink-500">{f.year}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Beside a person: lists with their films, and your people who've seen them. */
export function PersonSide({ hit, data }: { hit: PersonHit; data: PersonData }) {
  const first = (hit.name ?? "").split(" ")[0];
  return (
    <>
      {data.lists.length > 0 && (
        <section aria-label="Lists with their films">
          <Label>Lists with their films</Label>
          <ul className="flex flex-col">
            {data.lists.map((l) => (
              <ListRow key={l.id} id={l.id} name={l.name} posters={l.posters} line={`${l.owner ? `${l.owner} · ` : ""}has ${l.has.slice(0, 2).join(" and ")}`} />
            ))}
          </ul>
        </section>
      )}
      {data.onThem.length > 0 && (
        <section aria-label="Your people and them">
          <Label>Your people and {first}</Label>
          <ul className="flex flex-col">
            {data.onThem.map(({ person, seen }) => (
              <li key={person.id}>
                <Link href={`/app/people/${encodeURIComponent(person.username)}`} className="-mx-2.5 flex min-h-11 items-center gap-3 rounded-control px-2.5 py-1.5 transition-colors hover:bg-hover">
                  <Avatar src={person.avatarUrl} name={person.username} size={40} />
                  <span className="min-w-0">
                    <strong className="block font-semibold leading-snug text-ink-0">{person.username}</strong>
                    {seen && <span className="line-clamp-2 text-sm text-ink-400">Has seen {seen}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
