"use client";

import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Search as SearchIcon, ArrowLeft } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { buildVocabulary, correctQuery } from "@/lib/search/correct";
import { searchMeta, type SearchMeta } from "@/lib/search/meta";
import NaturalSearch from "@components/search/NaturalSearch";
import { useSearchIndex } from "@components/header/useSearchIndex";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchRoomList, type RoomPerson } from "@/lib/db/rooms";
import { peopleOnTitles, searchLists, searchUsers, sharedLoves } from "@/lib/db/search";
import { queryIndex } from "@/utils/searchIndex";
import { personLeads, rankByName } from "@/lib/search/rank";
import { parseBrowseParams } from "@/utils/browseUrl";
import Browse from "./Browse";
import FindBrowse from "./FindBrowse";
import PersonResult, { type PersonHit } from "./PersonResult";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath, personPath, titlePath } from "@/utils/urls";
/**
 * Find (BUILD_PLAN.md phase 4; the Find and FindPhone boards). The Search tab,
 * renamed: one place for films, series, people, lists and the people who make
 * them.
 *
 * The query lives in the URL (`?q=`, `?scope=`, `?mode=describe`), written
 * with the History API so typing never asks the server for anything. Before
 * typing: recent searches, mood threads, what's in cinemas where you are, the
 * series you follow that are back this week, people to find and lists from
 * your people (`./FindBrowse`); the full catalogue opens in place
 * (`?browse=1`, `./Browse`). While typing, grouped: a person first when the
 * query is a person, then their films, lists with them, your people on them;
 * otherwise titles — with "did you mean" (lib/search/correct) — people and
 * lists. Scopes narrow it to one kind. Arrow keys move through the results.
 */
type Scope = "everything" | "people" | "films" | "series" | "lists" | "letsee";
const SCOPES: { key: Scope; label: string }[] = [
  { key: "everything", label: "Everything" },
  { key: "people", label: "People" },
  { key: "films", label: "Films" },
  { key: "series", label: "Series" },
  { key: "lists", label: "Lists" },
  { key: "letsee", label: "On letsee" },
];
type Title = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; year: number | null; meta?: SearchMeta };
type Crew = { id: number; name: string; image: string | null; known: string | null };
type TmdbHit = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  poster_path?: string | null;
  profile_path?: string | null;
  known_for_department?: string;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  original_language?: string | null;
  vote_average?: number | null;
  vote_count?: number | null;
  overview?: string | null;
  known_for?: { id?: number; media_type?: string; title?: string; name?: string }[];
};

const RECENT_KEY = "recent_searches";
export const MAX_RECENT = 8;

export function readRecent(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function writeRecent(terms: string[]) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(terms.slice(0, MAX_RECENT)));
  } catch {
    // Not remembered this time.
  }
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Update the URL without a navigation: typing must not cost a request. */
function writeParams(next: URLSearchParams) {
  const s = next.toString();
  window.history.replaceState(null, "", `/app/search${s ? `?${s}` : ""}`);
}

const tmdbFetcher = async (url: string): Promise<TmdbHit[]> => {
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
};

export default function SearchV2() {
  return (
    <Suspense fallback={null}>
      <SearchPage />
    </Suspense>
  );
}

function SearchPage() {
  const params = useSearchParams();
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;

  const [q, setQ] = useState(() => params.get("q") ?? "");
  const asked = params.get("scope");
  const scope: Scope = SCOPES.some((x) => x.key === asked) ? (asked as Scope) : "everything";
  const describe = params.get("mode") === "describe";
  const browsing = params.get("browse") === "1";
  const browseParams = useMemo(() => parseBrowseParams(Object.fromEntries(params.entries())), [params]);
  const dq = useDebounced(q.trim(), 300);
  // Empty on the server and in the first render, then read from this browser:
  // read during render, the page hydrated with recent searches the server never
  // drew, and React threw the whole page away and rebuilt it.
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage only exists after mount
    setRecent(readRecent());
  }, []);

  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);

  // On a desktop the field is ready for typing on arrival ("/" from anywhere
  // lands here). Not on a phone, where focusing would throw up the keyboard
  // over what you came to browse.
  useEffect(() => {
    if (window.matchMedia("(min-width: 48rem)").matches) input.current?.focus();
  }, []);

  // Keep `?q=` in step with the field, quietly.
  useEffect(() => {
    const next = new URLSearchParams(window.location.search);
    if (dq) next.set("q", dq);
    else next.delete("q");
    if (next.toString() !== new URLSearchParams(window.location.search).toString()) writeParams(next);
  }, [dq]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    writeParams(next);
  };

  const remember = useCallback(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const next = [term, ...readRecent().filter((t) => t.toLowerCase() !== term.toLowerCase())].slice(0, MAX_RECENT);
    writeRecent(next);
    setRecent(next);
  }, [q]);

  /** Arrow keys walk the results; Escape returns to the field. */
  const onResultsKey = (e: React.KeyboardEvent) => {
    const items = [...(results.current?.querySelectorAll<HTMLElement>("[data-result]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" && at < items.length - 1) {
      e.preventDefault();
      items[at + 1]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (at <= 0) input.current?.focus();
      else items[at - 1]?.focus();
    } else if (e.key === "Escape") {
      input.current?.focus();
    }
  };

  const { data: list } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const yourPeople = useMemo(() => (list?.people ?? []).slice(0, 24).map((p) => p.person), [list]);

  const chip = (on: boolean) =>
    `inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors ${on ? "bg-action text-on-action" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"}`;

  const term = q.trim();
  return (
    <div className="flex w-full flex-col gap-10 pb-16 pt-6 sm:pt-10">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 sm:px-6 lg:px-8">
        <div>
          <h1 className="font-display text-4xl text-ink-0 sm:text-5xl">Find</h1>
          <p className="mt-1 text-base text-ink-400">Films, series, people, lists and the people who make them.</p>
        </div>

        <div role="search" className="flex w-full max-w-read flex-col gap-3">
          {!describe && (
            <label className="relative block">
              <span className="sr-only">Search films, series, people and lists</span>
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-500" aria-hidden />
              <input
                ref={input}
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    results.current?.querySelector<HTMLElement>("[data-result]")?.focus();
                  }
                  if (e.key === "Enter") remember();
                  if (e.key === "Escape" && q) setQ("");
                }}
                placeholder="Films, series, people, lists"
                className="h-12 w-full rounded-card bg-raised pl-12 pr-11 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {!describe && term && (
              <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                {SCOPES.map((x) => (
                  <button key={x.key} type="button" aria-pressed={scope === x.key} onClick={() => setParam("scope", x.key === "everything" ? null : x.key)} className={chip(scope === x.key)}>
                    {x.label}
                  </button>
                ))}
              </div>
            )}
            {/* A way between two modes, not an on/off chip: its label already says where it goes. */}
            <button type="button" onClick={() => setParam("mode", describe ? null : "describe")} className={`${chip(false)} ml-auto`}>
              {describe && <ArrowLeft className="size-4" aria-hidden />}
              {describe ? "Back to search" : "Describe it instead"}
            </button>
          </div>
        </div>
      </div>

      {describe ? (
        <div className="mx-auto w-full max-w-app px-4 sm:px-6 lg:px-8">
          <NaturalSearch />
        </div>
      ) : (
        <div ref={results} onKeyDown={onResultsKey} onClickCapture={(e) => (e.target as HTMLElement).closest("[data-result]") && remember()}>
          {!term && browsing ? (
            <div className="mx-auto w-full max-w-app px-4 sm:px-6 lg:px-8">
              <Browse params={browseParams} yourPeople={yourPeople} />
            </div>
          ) : !term ? (
            <FindBrowse
              me={me}
              recent={recent}
              pick={(t) => setQ(t)}
              clear={() => {
                writeRecent([]);
                setRecent([]);
              }}
              yourPeople={yourPeople}
            />
          ) : (
            <div className="mx-auto w-full max-w-app px-4 sm:px-6 lg:px-8">
              <div className="max-w-read">
                {scope === "people" ? (
                  <PeopleResults q={dq} me={me} />
                ) : scope === "letsee" ? (
                  <PeopleResults q={dq} me={me} only="letsee" />
                ) : scope === "lists" ? (
                  <ListResults q={dq} />
                ) : scope === "films" || scope === "series" ? (
                  <TitleResults q={term} dq={dq} yourPeople={yourPeople} onSuggest={setQ} kind={scope === "films" ? "movie" : "tv"} />
                ) : (
                  <Everything q={term} dq={dq} me={me} yourPeople={yourPeople} onSuggest={setQ} />
                )}
                <p className="mt-8 hidden text-xs text-ink-500 md:block">Up and down to move · Enter to open · Esc to go back to the field</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Everything ─────────────────────────────────────────────────────────── */

/**
 * Everything at once, grouped. When the query names a person (`personLeads`),
 * they lead — their films, lists with them, your people on them — and the
 * others with that name follow; otherwise titles first. People on letsee and
 * lists by name come after either way.
 */
function Everything({ q, dq, me, yourPeople, onSuggest }: { q: string; dq: string; me: string | null; yourPeople: RoomPerson[]; onSuggest: (q: string) => void }) {
  // The same request and cache entry as the title results below.
  const { data: hits } = useSWR(dq.length >= 2 ? `/api/search?query=${encodeURIComponent(dq)}` : null, tmdbFetcher, { revalidateOnFocus: false });
  const at = hits ? personLeads(dq, hits) : -1;
  const lead = at >= 0 && hits ? (hits[at] as PersonHit) : null;
  const words = dq.toLowerCase().split(/\s+/).filter(Boolean);
  const others = lead && hits ? (hits.filter((h, i) => i !== at && h.media_type === "person" && h.name && words.some((w) => h.name!.toLowerCase().includes(w))) as PersonHit[]) : [];

  return (
    <div className="flex flex-col gap-10">
      {lead ? (
        <PersonResult hit={lead} others={others} yourPeople={yourPeople} signedIn={!!me} />
      ) : (
        <section aria-label="Titles">
          <TitleResults q={q} dq={dq} yourPeople={yourPeople} onSuggest={onSuggest} limit={12} />
        </section>
      )}
      {dq.length >= 2 && (
        <section aria-label="People">
          <PeopleResults q={dq} me={me} limit={3} only={lead ? "letsee" : undefined} quiet />
        </section>
      )}
      {dq.length >= 2 && (
        <section aria-label="Lists">
          <ListResults q={dq} limit={3} heading="Lists" quiet />
        </section>
      )}
    </div>
  );
}

/* ── Titles ─────────────────────────────────────────────────────────────── */

/**
 * Titles for a query — and, when the query is misspelt, for what it was meant
 * to be. `correctQuery` replaces unknown words with the nearest words of real
 * titles in the index; when what was typed finds fewer than three titles and a
 * correction exists, the correction's results are shown under "Showing
 * results for…" with a way back to the literal search, and when what was typed
 * does fine, the correction is only offered ("Did you mean…?").
 */
export function TitleResults({
  q,
  dq,
  yourPeople,
  onSuggest,
  limit = 20,
  kind,
}: {
  q: string;
  dq: string;
  yourPeople: RoomPerson[];
  onSuggest?: (q: string) => void;
  /** How many to show — the quick-search panel shows the top few. */
  limit?: number;
  /** Only films, or only series (Find's scopes). The same request; the rest are set aside. */
  kind?: "movie" | "tv";
}) {
  const isKind = (t: string | undefined) => (kind ? t === kind : t === "movie" || t === "tv");
  const index = useSearchIndex(true);
  const vocab = useMemo(() => buildVocabulary((index?.rows ?? []).map((r) => r.n)), [index]);
  const corrected = useMemo(() => (dq.length >= 3 ? correctQuery(dq, vocab) : null), [dq, vocab]);
  /** The query someone asked to see literally, after "Search instead for…". */
  const [literal, setLiteral] = useState<string | null>(null);
  const { data: hits, isLoading } = useSWR(dq.length >= 2 ? `/api/search?query=${encodeURIComponent(dq)}` : null, tmdbFetcher, { revalidateOnFocus: false });
  const { data: fixedHits } = useSWR(corrected && literal !== dq ? `/api/search?query=${encodeURIComponent(corrected)}` : null, tmdbFetcher, {
    revalidateOnFocus: false,
  });
  const titleHits = (h: TmdbHit[] | undefined) => (h ?? []).filter((x) => isKind(x.media_type));
  const weak = !!hits && titleHits(hits).length < 3;
  const showFixed = !!corrected && literal !== dq && weak && titleHits(fixedHits).length > titleHits(hits).length;
  const shownQuery = showFixed ? corrected! : q;
  const local = useMemo<Title[]>(
    () =>
      queryIndex(index, shownQuery, 30)
        .filter((r) => (kind ? r.t === kind : r.t === "movie" || r.t === "tv"))
        .slice(0, 10)
        .map((r) => ({ itemId: r.k.split(":")[1], itemType: r.t as "movie" | "tv", itemName: r.n, imageUrl: r.p ?? null, year: r.y })),
    [index, shownQuery, kind],
  );

  const titles = useMemo(() => {
    const all: Title[] = ((showFixed ? fixedHits : hits) ?? [])
      .filter((h) => (kind ? h.media_type === kind : h.media_type === "movie" || h.media_type === "tv"))
      .map((h) => ({
        itemId: String(h.id),
        itemType: h.media_type as "movie" | "tv",
        itemName: h.title ?? h.name ?? "",
        imageUrl: h.poster_path ?? null,
        year: Number((h.release_date ?? h.first_air_date ?? "").slice(0, 4)) || null,
        meta: searchMeta(h),
      }))
      .filter((t) => t.itemName);
    const byKey = new Map(all.map((t) => [`${t.itemType}:${t.itemId}`, t]));
    // Your library has no years; TMDB's row for the same title does, so "Dune"
    // from your library isn't left undated beside "Dune · 1984".
    const mine = local.map((t) => {
      const twin = byKey.get(`${t.itemType}:${t.itemId}`);
      return twin ? { ...t, year: t.year ?? twin.year, imageUrl: t.imageUrl ?? twin.imageUrl, meta: twin.meta } : t;
    });
    const seen = new Set(mine.map((t) => `${t.itemType}:${t.itemId}`));
    const remote = all.filter((t) => !seen.has(`${t.itemType}:${t.itemId}`));
    return rankByName([...mine, ...remote], shownQuery).slice(0, limit);
  }, [local, hits, fixedHits, showFixed, shownQuery, limit, kind]);
  const { getStatus } = useContext(UserPrefrenceContext);

  const keys = titles.map((t) => `${t.itemType}:${t.itemId}`);
  const { data: seenBy } = useSWR(yourPeople.length && keys.length ? ["seen-by", keys.join(","), yourPeople.length] : null, () => peopleOnTitles(yourPeople, keys), {
    revalidateOnFocus: false,
  });

  const notice = showFixed ? (
    <p className="mb-2 text-sm text-ink-400" role="status">
      Showing results for <span className="font-medium text-ink-0">{corrected}</span>.{" "}
      <button type="button" onClick={() => setLiteral(dq)} className="underline decoration-line-input underline-offset-4 hover:text-ink-0">
        Search instead for {dq}
      </button>
    </p>
  ) : corrected && literal !== dq && hits && onSuggest ? (
    <p className="mb-2 text-sm text-ink-400">
      Did you mean{" "}
      <button type="button" onClick={() => onSuggest(corrected)} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
        {corrected}
      </button>
      ?
    </p>
  ) : null;

  if (!titles.length)
    return (
      <>
        {notice}
        <Nothing loading={isLoading || dq !== q}>{kind === "movie" ? "No films by that name." : kind === "tv" ? "No series by that name." : "No films or series by that name."}</Nothing>
      </>
    );

  return (
    <>
    {notice}
    <ul className="divide-y divide-line" aria-label="Titles">
      {titles.map((t, n) => {
        const k = `${t.itemType}:${t.itemId}`;
        const who = seenBy?.get(k) ?? [];
        return (
          <li key={k} className="flex items-center gap-3 py-2">
            <Link
              data-result
              href={titlePath(t.itemType, t.itemId, t.itemName)}
              className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-1 transition-colors hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <img src={getPosterUrl(t.imageUrl, "w92")} alt="" loading={n < 6 ? "eager" : "lazy"} className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
              <span className="min-w-0">
                <span className="block truncate font-display text-base text-ink-0">{t.itemName}</span>
                <span className="block text-xs text-ink-500">
                  {[t.year, t.itemType === "tv" ? "Series" : "Film", t.meta?.genre].filter(Boolean).join(" · ")}
                  {t.meta?.rating != null && <span className="tabular-nums"> · ★ {t.meta.rating.toFixed(1)}</span>}
                  {/* Where you stand, as words; the button beside the row changes it. */}
                  {(() => {
                    const st = getStatus(t.itemId, t.itemType);
                    const word = st === "watched" ? "Watched" : st === "watchlist" ? "Watch later" : st === "watching" ? "Watching" : null;
                    return word ? <span className="text-accent"> · {word}</span> : null;
                  })()}
                  {who.length > 0 && ` · seen by ${who[0].username}${who.length > 1 ? ` and ${who.length - 1} more of your people` : ""}`}
                </span>
                {/* What it is, in a line: the difference between two titles with one name. */}
                {t.meta?.blurb && <span className="mt-0.5 block truncate text-xs text-ink-400">{t.meta.blurb}</span>}
              </span>
            </Link>
            {who.length > 0 && <Faces people={who} size={22} />}
            {/* Mark it without opening it (ds/QuickMarks). */}
            <QuickMarkButton title={{ itemId: t.itemId, itemType: t.itemType, itemName: t.itemName, imageUrl: t.imageUrl }} className="shrink-0" />
          </li>
        );
      })}
    </ul>
    </>
  );
}

/* ── People ─────────────────────────────────────────────────────────────── */

/** `limit` caps each group (members, cast and crew) — the quick-search panel shows a few. */
export function PeopleResults({
  q,
  me,
  limit = 10,
  only,
  quiet = false,
}: {
  q: string;
  me: string | null;
  limit?: number;
  /** Only people on letsee (Find's "On letsee" scope, and after a person who leads). */
  only?: "letsee";
  /** Inside Everything: say nothing when there's no one, rather than "No one by that name". */
  quiet?: boolean;
}) {
  const { data: users, isLoading } = useSWR(q.length >= 2 ? ["users", q, me] : null, () => searchUsers(q, me), { revalidateOnFocus: false });
  const { data: loves } = useSWR(me && users?.length ? ["loves", me, users.map((u) => u.id).join(",")] : null, () => sharedLoves(me!, users!), {
    revalidateOnFocus: false,
  });
  const { data: hits } = useSWR(q.length >= 2 && !only ? `/api/search?query=${encodeURIComponent(q)}&media_type=person` : null, tmdbFetcher, { revalidateOnFocus: false });
  const crew: Crew[] = (hits ?? []).slice(0, limit).map((h) => ({ id: h.id, name: h.name ?? "", image: h.profile_path ?? null, known: h.known_for_department ?? null }));

  if (!users?.length && !crew.length) return quiet ? null : <Nothing loading={isLoading}>No one by that name.</Nothing>;

  return (
    <div className="flex flex-col gap-8">
      {(users?.length ?? 0) > 0 && (
        <section aria-label="People on letsee">
          <h2 className="mb-2 font-mono text-xs font-medium uppercase tracking-wide text-ink-500">People on letsee</h2>
          <ul className="divide-y divide-line">
            {users!.slice(0, limit).map((u) => (
              <li key={u.id}>
                <Link
                  data-result
                  href={`/app/profile/${encodeURIComponent(u.username)}`}
                  className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <Avatar src={u.avatarUrl} name={u.username} size={40} />
                  <span className="min-w-0">
                    <span className="block truncate text-base font-medium text-ink-0">{u.username}</span>
                    {loves?.get(u.id) && (
                      <span className="block truncate text-sm text-ink-400">
                        You both loved <span className="font-display text-ink-200">{loves.get(u.id)}</span>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {crew.length > 0 && (
        <section aria-label="Cast and crew">
          <h2 className="mb-2 font-mono text-xs font-medium uppercase tracking-wide text-ink-500">Cast and crew</h2>
          <ul className="divide-y divide-line">
            {crew.map((c) => (
              <li key={c.id}>
                <Link
                  data-result
                  href={personPath(c.id, c.name)}
                  className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {c.image ? (
                    <img src={getPosterUrl(c.image, "w92")} alt="" loading="lazy" className="size-10 shrink-0 rounded-full bg-hover object-cover" />
                  ) : (
                    <Avatar name={c.name} size={40} />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-base text-ink-0">{c.name}</span>
                    {c.known && <span className="block text-xs text-ink-500">{c.known}</span>}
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

function ListResults({ q, limit, heading, quiet = false }: { q: string; limit?: number; heading?: string; quiet?: boolean }) {
  const { data: lists, isLoading } = useSWR(q.length >= 2 ? ["lists", q] : null, () => searchLists(q), { revalidateOnFocus: false });
  if (!lists?.length) return quiet ? null : <Nothing loading={isLoading}>No lists by that name.</Nothing>;
  return (
    <>
    {heading && <h2 id="everything-lists" className="mb-2 font-mono text-xs font-medium uppercase tracking-wide text-ink-500">{heading}</h2>}
    <ul className="divide-y divide-line" aria-label="Lists">
      {lists.slice(0, limit ?? lists.length).map((l) => (
        <li key={l.id}>
          <Link
            data-result
            href={listPath(l.id, l.name)}
            className="-mx-2 block rounded-control px-2 py-3 transition-colors hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <span className="block truncate font-display text-lg text-ink-0">{l.name}</span>
            <span className="block truncate text-sm text-ink-500">
              {l.owner ? `by ${l.owner}` : "A list"}
              {l.description ? ` · ${l.description}` : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
    </>
  );
}

function Nothing({ loading, children }: { loading?: boolean; children: React.ReactNode }) {
  return <p className="py-10 text-center text-sm text-ink-500">{loading ? "Looking…" : children}</p>;
}

