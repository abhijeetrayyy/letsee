"use client";

import { useContext } from "react";
import useSWR from "swr";
import { ChevronRight, ExternalLink } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import type { RoomPerson } from "@/lib/db/rooms";
import { searchLists, searchUsers, sharedLoves } from "@/lib/db/search";
import { getPosterUrl } from "@/utils/imageUrl";
import { personPath, titlePath } from "@/utils/urls";
import { Label, ListRow } from "./rows";
import { titleKey, useTitleSearch, useTmdbSearch, type Title, type TitleSearch } from "./useTitleSearch";

/**
 * Search results as rows, for the quick panel over any page
 * (search/QuickSearch) and for Find's own page: titles, people, lists. Every
 * row that can be opened carries `data-result`, which is what the arrow keys
 * walk.
 */
const rowLink = "-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-control px-2 transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus";

/* ── Titles ─────────────────────────────────────────────────────────────── */

export function TitleRow({ title: t, who, eager = false }: { title: Title; who: RoomPerson[]; eager?: boolean }) {
  const { getStatus } = useContext(UserPrefrenceContext);
  const st = getStatus(t.itemId, t.itemType);
  const standing = st === "watched" ? "Watched" : st === "watchlist" ? "Watch later" : st === "watching" ? "Watching" : null;
  return (
    <li className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
      <Link data-result href={titlePath(t.itemType, t.itemId, t.itemName)} className={`${rowLink} py-1`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(t.imageUrl, "w92")} alt="" loading={eager ? "eager" : "lazy"} className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-0">{t.itemName}</span>
          <span className="block text-sm text-ink-500">
            {[t.year, t.itemType === "tv" ? "Series" : "Film", t.meta?.genre].filter(Boolean).join(" · ")}
            {t.meta?.rating != null && <span className="tabular-nums"> · ★ {t.meta.rating.toFixed(1)}</span>}
            {/* Where you stand, as words; the button beside the row changes it. */}
            {standing && <span className="font-medium text-accent"> · {standing}</span>}
            {who.length > 0 && ` · seen by ${who[0].username}${who.length > 1 ? ` and ${who.length - 1} more of your people` : ""}`}
          </span>
          {/* What it is, in a line: the difference between two titles with one name. */}
          {t.meta?.blurb && <span className="mt-0.5 block truncate text-sm text-ink-400">{t.meta.blurb}</span>}
        </span>
      </Link>
      {who.length > 0 && <Faces people={who} size={22} />}
      {/* Mark it without opening it (ds/QuickMarks). */}
      <QuickMarkButton title={{ itemId: t.itemId, itemType: t.itemType, itemName: t.itemName, imageUrl: t.imageUrl }} className="shrink-0" />
    </li>
  );
}

/** "Showing Past Lives. Search instead for pasts lives", or "Did you mean Dune?". */
export function SpellingNote({ search, dq, onSuggest }: { search: TitleSearch; dq: string; onSuggest?: (q: string) => void }) {
  const link = "font-medium text-accent underline underline-offset-4";
  if (search.shownFor)
    return (
      <p className="text-ink-300" role="status">
        Showing <strong className="font-semibold text-ink-0">{search.shownFor}</strong>. Search instead for{" "}
        <button type="button" onClick={search.searchLiterally} className={link}>
          {dq}
        </button>
      </p>
    );
  if (search.suggestion && onSuggest)
    return (
      <p className="text-ink-300">
        Did you mean{" "}
        <button type="button" onClick={() => onSuggest(search.suggestion!)} className={link}>
          {search.suggestion}
        </button>
        ?
      </p>
    );
  return null;
}

const NONE = { all: "film or series", movie: "film", tv: "series" } as const;

/**
 * Titles as a list. The quick panel shows the top few; Find's Films and Series
 * scopes show them all, in two columns on a wide screen.
 */
export function TitleResults({
  q,
  dq,
  yourPeople,
  onSuggest,
  limit = 20,
  kind,
  wide = false,
  empty,
}: {
  q: string;
  dq: string;
  yourPeople: RoomPerson[];
  onSuggest?: (q: string) => void;
  limit?: number;
  kind?: "movie" | "tv";
  wide?: boolean;
  /** What to say when there is nothing, instead of one quiet line. */
  empty?: React.ReactNode;
}) {
  const search = useTitleSearch({ q, dq, yourPeople, limit, kind });
  const note = <SpellingNote search={search} dq={dq} onSuggest={onSuggest} />;
  if (!search.titles.length) {
    return (
      <>
        {!empty && note}
        {!search.loading && empty ? empty : <Nothing loading={search.loading}>No {NONE[kind ?? "all"]} by that name.</Nothing>}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-2 text-sm">
      {note}
      <ul className={wide ? "grid lg:grid-cols-2 lg:gap-x-10" : ""} aria-label="Titles">
        {search.titles.map((t, n) => (
          <TitleRow key={titleKey(t)} title={t} who={search.seenBy?.get(titleKey(t)) ?? []} eager={n < 6} />
        ))}
      </ul>
    </div>
  );
}

/**
 * A search with no results (States board): the likeliest meaning first, then
 * the other places the words could belong, and where a missing title comes from.
 */
export function NoTitles({ q, kind, suggestion, onSuggest, onScope }: { q: string; kind?: "movie" | "tv"; suggestion?: string | null; onSuggest: (q: string) => void; onScope: (scope: "films" | "series" | "people") => void }) {
  const ways = [
    ...(kind === "movie" ? [{ label: `Look in series for ‘${q}’`, scope: "series" as const }] : kind === "tv" ? [{ label: `Look in films for ‘${q}’`, scope: "films" as const }] : []),
    { label: `Look for a person called ‘${q}’`, scope: "people" as const },
  ];
  const row = "flex min-h-12 w-full items-center justify-between gap-3 text-left text-base text-ink-0 underline-offset-4 hover:underline";
  return (
    <div className="flex max-w-read flex-col gap-6 py-2">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl text-ink-0 md:text-3xl">
          No {NONE[kind ?? "all"]} called ‘{q}’.
        </h2>
        {suggestion && (
          <p className="text-ink-400">
            Did you mean{" "}
            <button type="button" onClick={() => onSuggest(suggestion)} className="font-medium text-accent underline underline-offset-4">
              {suggestion}
            </button>
            ?
          </p>
        )}
      </div>
      <div>
        <Label>Still not it?</Label>
        <ul className="divide-y divide-line">
          {ways.map((w) => (
            <li key={w.scope}>
              <button type="button" onClick={() => onScope(w.scope)} className={row}>
                {w.label}
                <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
              </button>
            </li>
          ))}
          <li>
            <a href="https://www.themoviedb.org/bible/new_content" target="_blank" rel="noreferrer" className={row}>
              Our titles come from TMDB. Add a missing one there
              <ExternalLink className="size-4 shrink-0 text-ink-500" aria-hidden />
            </a>
          </li>
        </ul>
      </div>
    </div>
  );
}

/* ── People ─────────────────────────────────────────────────────────────── */

type Crew = { id: number; name: string; image: string | null; known: string | null };

/** `limit` caps each group (members, cast and crew) — the quick-search panel shows a few. */
export function PeopleResults({
  q,
  me,
  limit = 10,
  only,
  quiet = false,
  wide = false,
}: {
  q: string;
  me: string | null;
  limit?: number;
  /** Only people on letsee (Find's "On letsee" scope, and after a person who leads). */
  only?: "letsee";
  /** Inside Everything: say nothing when there's no one, rather than "No one by that name". */
  quiet?: boolean;
  /** Two columns on a wide screen. */
  wide?: boolean;
}) {
  const { data: users, isLoading } = useSWR(q.length >= 2 ? ["users", q, me] : null, () => searchUsers(q, me), { revalidateOnFocus: false });
  const { data: loves } = useSWR(me && users?.length ? ["loves", me, users.map((u) => u.id).join(",")] : null, () => sharedLoves(me!, users!), {
    revalidateOnFocus: false,
  });
  const { data: page } = useTmdbSearch(only ? null : q, "person");
  const crew: Crew[] = (page?.hits ?? []).slice(0, limit).map((h) => ({ id: h.id, name: h.name ?? "", image: h.profile_path ?? null, known: h.known_for_department ?? null }));

  if (!users?.length && !crew.length) return quiet ? null : <Nothing loading={isLoading}>No one by that name.</Nothing>;

  const list = wide ? "grid lg:grid-cols-2 lg:gap-x-10" : "flex flex-col";
  return (
    <div className="flex flex-col gap-6">
      {(users?.length ?? 0) > 0 && (
        <section aria-label="People on letsee">
          <Label>People on letsee</Label>
          <ul className={list}>
            {users!.slice(0, limit).map((u) => (
              <li key={u.id} className="flex">
                <Link data-result href={`/app/profile/${encodeURIComponent(u.username)}`} className={`${rowLink} min-h-13 py-1.5`}>
                  <Avatar src={u.avatarUrl} name={u.username} size={40} />
                  <span className="min-w-0">
                    <strong className="block truncate font-semibold leading-snug text-ink-0">{u.username}</strong>
                    {loves?.get(u.id) && <span className="block truncate text-sm text-ink-400">You both loved {loves.get(u.id)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {crew.length > 0 && (
        <section aria-label="Cast and crew">
          <Label>Cast and crew</Label>
          <ul className={list}>
            {crew.map((c) => (
              <li key={c.id} className="flex">
                <Link data-result href={personPath(c.id, c.name)} className={`${rowLink} min-h-13 py-1.5`}>
                  {c.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={getPosterUrl(c.image, "w92")} alt="" loading="lazy" className="size-10 shrink-0 rounded-full bg-hover object-cover" />
                  ) : (
                    <Avatar name={c.name} size={40} />
                  )}
                  <span className="min-w-0">
                    <strong className="block truncate font-semibold leading-snug text-ink-0">{c.name}</strong>
                    {c.known && <span className="block text-sm text-ink-500">{c.known}</span>}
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

/* ── Lists ──────────────────────────────────────────────────────────────── */

export function ListResults({ q, limit, heading, quiet = false, wide = false }: { q: string; limit?: number; heading?: string; quiet?: boolean; wide?: boolean }) {
  const { data: lists, isLoading } = useSWR(q.length >= 2 ? ["lists", q] : null, () => searchLists(q), { revalidateOnFocus: false });
  if (!lists?.length) return quiet ? null : <Nothing loading={isLoading}>No lists by that name.</Nothing>;
  return (
    <section aria-label={heading ?? "Lists"}>
      {heading && <Label>{heading}</Label>}
      <ul className={wide ? "grid lg:grid-cols-2 lg:gap-x-10" : "flex flex-col"}>
        {lists.slice(0, limit ?? lists.length).map((l) => (
          <ListRow key={l.id} id={l.id} name={l.name} line={[l.owner ? `by ${l.owner}` : "A list", l.description].filter(Boolean).join(" · ")} />
        ))}
      </ul>
    </section>
  );
}

export function Nothing({ loading, children }: { loading?: boolean; children: React.ReactNode }) {
  return <p className="py-10 text-center text-sm text-ink-500">{loading ? "Looking…" : children}</p>;
}
