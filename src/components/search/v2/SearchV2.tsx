"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { ArrowLeft, Clock, Search as SearchIcon, X } from "lucide-react";
import NaturalSearch from "@components/search/NaturalSearch";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchRoomList, type RoomList, type RoomPerson } from "@/lib/db/rooms";
import { personLeads } from "@/lib/search/rank";
import { parseBrowseParams } from "@/utils/browseUrl";
import Browse from "./Browse";
import FindBrowse from "./FindBrowse";
import PersonResult, { PersonSide, usePersonResult, type PersonHit } from "./PersonResult";
import TopMatch, { ListsOn, MoreFrom, PeopleOnIt } from "./TopMatch";
import { ListResults, NoTitles, Nothing, PeopleResults, SpellingNote, TitleResults, TitleRow } from "./results";
import { addRecent, readRecent, useDebounced, writeRecent } from "./recent";
import { Label } from "./rows";
import { titleKey, useTitleSearch, useTmdbSearch } from "./useTitleSearch";

/**
 * Find (BUILD_PLAN.md phase 4; the Find and FindPhone boards). The Search tab,
 * renamed: one place for films, series, people, lists and the people who make
 * them.
 *
 * On a computer the field is a wide white panel and the results open inside
 * it: the likeliest answer large at the left — a person, or a film with its
 * still and your four marks — and what your people and lists have to do with
 * it at the right. The rest of Find (`./FindBrowse`) stays below. On a phone
 * the field is a pill at the top of the page and the results take the page.
 *
 * The query lives in the URL (`?q=`, `?scope=`, `?mode=describe`), written
 * with the History API so typing never asks the server for anything. The full
 * catalogue opens in place (`?browse=1`, `./Browse`). Enter opens the
 * highlighted answer, the arrow keys move through the rest.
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

/** Update the URL without a navigation: typing must not cost a request. */
function writeParams(next: URLSearchParams) {
  const s = next.toString();
  window.history.replaceState(null, "", `/app/search${s ? `?${s}` : ""}`);
}

const isWide = () => window.matchMedia("(min-width: 48rem)").matches;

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
  const term = q.trim();
  const dq = useDebounced(term, 300);
  // Empty on the server and in the first render, then read from this browser:
  // read during render, the page hydrated with recent searches the server never
  // drew, and React threw the whole page away and rebuilt it.
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage only exists after mount
    setRecent(readRecent());
  }, []);
  /** The query whose every result was asked for ("See everything for…"). */
  const [fullFor, setFullFor] = useState<string | null>(null);
  const full = fullFor !== null && fullFor === dq;

  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);

  // On a desktop the field is ready for typing on arrival ("/" from anywhere
  // lands here). Not on a phone, where focusing would throw up the keyboard
  // over what you came to browse.
  useEffect(() => {
    if (isWide()) input.current?.focus();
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
  const setScope = (s: Scope) => setParam("scope", s === "everything" ? null : s);

  const remember = useCallback(() => {
    if (term.length >= 2) setRecent(addRecent(term));
  }, [term]);

  const clear = () => {
    setQ("");
    input.current?.focus();
  };

  /** Every result, or back to the best ones. Either way the list starts again, so read it from the top. */
  const showFull = () => {
    setFullFor(full ? null : dq);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const firstResult = () => results.current?.querySelector<HTMLElement>("[data-result]");

  const onFieldKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      firstResult()?.focus();
    } else if (e.key === "Enter") {
      remember();
      // On a phone "search" puts the keyboard away. On a computer it opens the
      // highlighted answer, unless the answers are still for the last letters.
      if (!isWide()) input.current?.blur();
      else if (dq === term) firstResult()?.click();
    } else if (e.key === "Escape" && q) setQ("");
  };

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
    `inline-flex h-11 shrink-0 items-center rounded-full px-3.5 text-sm transition-colors md:h-9 ${on ? "bg-inverse font-medium text-ink-900" : "border border-line-strong bg-raised text-ink-0 hover:bg-hover"}`;
  const describeLink = (
    <button type="button" onClick={() => setParam("mode", "describe")} className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium text-ink-400 underline-offset-4 hover:text-ink-0 hover:underline md:min-h-9">
      Describe it instead
    </button>
  );

  const recents =
    recent.length > 0 ? (
      <section aria-labelledby="recent-h" className={`flex flex-col gap-2 md:flex-row md:items-center md:gap-3 md:border-t md:border-line md:px-6 md:py-3 ${term ? "md:hidden" : ""}`}>
        <div className="flex items-center justify-between md:contents">
          <h2 id="recent-h" className="shrink-0 font-mono text-xs font-normal uppercase tracking-wider text-ink-500">
            Recent searches
          </h2>
          <button
            type="button"
            onClick={() => {
              writeRecent([]);
              setRecent([]);
            }}
            className="inline-flex min-h-11 items-center text-sm text-ink-500 underline-offset-4 hover:text-ink-0 hover:underline max-md:-my-3 md:order-last md:ml-auto md:min-h-9"
          >
            Clear
          </button>
        </div>
        <ul className="no-scrollbar -mx-gutter flex min-w-0 gap-2 overflow-x-auto px-gutter md:mx-0 md:px-0">
          {recent.map((t) => (
            <li key={t} className="shrink-0">
              <button type="button" onClick={() => setQ(t)} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-raised px-3.5 text-sm font-medium text-ink-0 transition-colors hover:bg-hover md:h-9">
                <Clock className="size-4 text-ink-500" aria-hidden />
                {t}
              </button>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <div className="flex w-full flex-col pb-16 pt-3 md:pt-10">
      <div className="mx-auto flex w-full max-w-app flex-col gap-3.5 px-gutter md:gap-5">
        <div className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 ${term && !describe ? "max-md:sr-only" : ""}`}>
          <h1 className="text-4xl leading-tight text-ink-0 md:text-5xl md:leading-tight">Find</h1>
          <p className="text-sm text-ink-500">Films, series, people, lists and the people who make them.</p>
        </div>

        {describe ? (
          <div className="rounded-sheet md:border md:border-line-strong md:bg-raised md:p-6 md:shadow-xl">
            <button type="button" onClick={() => setParam("mode", null)} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-400 hover:text-ink-0">
              <ArrowLeft className="size-4" aria-hidden />
              Back to search
            </button>
            <NaturalSearch />
          </div>
        ) : (
          // A panel on a computer; on a phone its parts sit straight on the page.
          <div className="flex flex-col gap-3.5 md:gap-0 md:overflow-hidden md:rounded-sheet md:border md:border-line-strong md:bg-raised md:shadow-xl">
            <div role="search" className="flex items-center gap-3 md:h-19 md:gap-4 md:pl-6 md:pr-4">
              <div className="flex min-w-0 flex-1 items-center gap-2 max-md:h-12 max-md:rounded-full max-md:border-2 max-md:border-ink-0 max-md:bg-raised max-md:pl-3.5 max-md:pr-1 md:gap-4">
                <SearchIcon className="size-4.5 shrink-0 text-ink-0 md:size-6" aria-hidden />
                <label htmlFor="find-q" className="sr-only">
                  Search films, series, people and lists
                </label>
                <input
                  id="find-q"
                  ref={input}
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={onFieldKey}
                  placeholder="Films, series, people, lists"
                  className="h-full min-w-0 flex-1 bg-transparent text-base text-ink-0 placeholder:font-normal placeholder:text-ink-600 focus:outline-none focus-visible:outline-none md:text-2xl md:font-medium md:tracking-tight [&::-webkit-search-cancel-button]:hidden"
                />
                {term && scope !== "lists" && scope !== "letsee" && <Matches dq={dq} />}
                {q && (
                  <button type="button" onClick={clear} aria-label="Clear search" className="grid size-9 shrink-0 place-items-center rounded-full bg-hover text-ink-0 transition-colors hover:bg-active md:size-11">
                    <X className="size-3.5 md:size-4.5" aria-hidden />
                  </button>
                )}
              </div>
              {term ? (
                <button type="button" onClick={() => setQ("")} className="flex min-h-11 items-center font-medium text-ink-0 md:hidden">
                  Cancel
                </button>
              ) : (
                <span className="max-md:hidden">{describeLink}</span>
              )}
            </div>

            {recents}

            {term ? (
              <div role="group" aria-label="Show" className="no-scrollbar -mx-gutter flex items-center gap-2 overflow-x-auto px-gutter md:mx-0 md:flex-wrap md:border-y md:border-line md:px-6 md:py-3">
                {SCOPES.map((x) => (
                  <button key={x.key} type="button" aria-pressed={scope === x.key} onClick={() => setScope(x.key)} className={chip(scope === x.key)}>
                    {x.label}
                  </button>
                ))}
                <span className="shrink-0 md:ml-auto">{describeLink}</span>
              </div>
            ) : (
              <span className="-ml-3 -mt-2 md:hidden">{describeLink}</span>
            )}

            {term && (
              <div ref={results} onKeyDown={onResultsKey} onClickCapture={(e) => (e.target as HTMLElement).closest("[data-result]") && remember()} className="pt-1 md:p-6">
                {dq.length < 2 ? (
                  <Nothing loading={dq !== term}>Type another letter or two.</Nothing>
                ) : scope === "people" ? (
                  <PeopleResults q={dq} me={me} wide />
                ) : scope === "letsee" ? (
                  <PeopleResults q={dq} me={me} only="letsee" wide />
                ) : scope === "lists" ? (
                  <ListResults q={dq} wide />
                ) : scope === "films" || scope === "series" ? (
                  <Kind q={term} dq={dq} kind={scope === "films" ? "movie" : "tv"} yourPeople={yourPeople} onSuggest={setQ} onScope={setScope} />
                ) : full ? (
                  <div className="flex flex-col gap-8">
                    <TitleResults q={term} dq={dq} yourPeople={yourPeople} onSuggest={setQ} wide />
                    <PeopleResults q={dq} me={me} quiet wide />
                    <ListResults q={dq} heading="Lists" quiet wide />
                  </div>
                ) : (
                  <Everything q={term} dq={dq} me={me} rooms={list} yourPeople={yourPeople} onSuggest={setQ} onScope={setScope} />
                )}
              </div>
            )}

            {term && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 md:border-t md:border-line md:bg-raised-2 md:px-6 md:py-3.5">
                <p className="font-mono text-xs text-ink-500 max-md:hidden">Up and down to move · Enter to open · Esc to close</p>
                {scope === "everything" && dq.length >= 2 && (
                  <button type="button" onClick={showFull} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline md:min-h-0">
                    {full ? "Back to the best matches" : `See everything for “${dq}”`}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {!describe && (
        // With a search open the rest of Find stays below it on a computer; a phone shows only the answers.
        <div className={`pt-10 md:pt-20 ${term ? "max-md:hidden" : ""}`}>
          {browsing && !term ? (
            <div className="mx-auto w-full max-w-app px-gutter">
              <Browse params={browseParams} yourPeople={yourPeople} />
            </div>
          ) : (
            <FindBrowse me={me} yourPeople={yourPeople} onOpenBrowse={() => setQ("")} />
          )}
        </div>
      )}
    </div>
  );
}

/** "17 matches on TMDB, plus lists and people here" (Find board): TMDB's own count for the words as typed. */
function Matches({ dq }: { dq: string }) {
  const { data } = useTmdbSearch(dq);
  if (!data?.total) return null;
  return (
    <span className="shrink-0 font-mono text-xs text-ink-500 max-lg:hidden">
      {data.total === 1 ? "1 match" : `${data.total.toLocaleString("en-GB")} matches`} on TMDB, plus lists and people here
    </span>
  );
}

/** Films, or series: the likeliest one large, then the rest. */
function Kind({ q, dq, kind, yourPeople, onSuggest, onScope }: { q: string; dq: string; kind: "movie" | "tv"; yourPeople: RoomPerson[]; onSuggest: (q: string) => void; onScope: (s: Scope) => void }) {
  return <TitleResults q={q} dq={dq} yourPeople={yourPeople} onSuggest={onSuggest} kind={kind} wide empty={<NoTitles q={q} kind={kind} onSuggest={onSuggest} onScope={onScope} />} />;
}

const NOBODY: RoomPerson[] = [];

/* ── Everything ─────────────────────────────────────────────────────────── */

/**
 * Everything at once. When the query names a person (`personLeads`) they
 * lead, with their films; otherwise the likeliest title does, with the others
 * under "Also matching". Beside either, what lists and people here have to do
 * with it, and anyone or any list by that name.
 */
function Everything({
  q,
  dq,
  me,
  rooms,
  yourPeople,
  onSuggest,
  onScope,
}: {
  q: string;
  dq: string;
  me: string | null;
  rooms: RoomList | undefined;
  yourPeople: RoomPerson[];
  onSuggest: (q: string) => void;
  onScope: (s: Scope) => void;
}) {
  // The same request and cache entry as the titles' own.
  const { data: page } = useTmdbSearch(dq);
  const hits = page?.hits;
  const at = hits ? personLeads(dq, hits) : -1;
  const person = at >= 0 && hits ? (hits[at] as PersonHit) : null;
  const words = dq.toLowerCase().split(/\s+/).filter(Boolean);
  const others = person && hits ? (hits.filter((h, i) => i !== at && h.media_type === "person" && h.name && words.some((w) => h.name!.toLowerCase().includes(w))) as PersonHit[]) : [];
  const personData = usePersonResult(person, yourPeople);
  const search = useTitleSearch({ q, dq, yourPeople: person ? NOBODY : yourPeople, limit: 8 });
  const [top, ...rest] = search.titles;
  const pass = top ? rooms?.passesToMe.find((p) => p.itemId === top.itemId && p.itemType === top.itemType) ?? null : null;

  if (!person && !top) {
    if (search.loading || !hits) return <Nothing loading>Nothing by that name.</Nothing>;
    return (
      <div className="flex flex-col gap-8">
        <NoTitles q={q} suggestion={search.suggestion} onSuggest={onSuggest} onScope={onScope} />
        <PeopleResults q={dq} me={me} limit={3} quiet wide />
        <ListResults q={dq} limit={3} heading="Lists" quiet wide />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-x-10 gap-y-8">
      {/* On a phone the two columns are one, in the board's order: the answer, your people and lists, then the rest. */}
      <div className="contents md:flex md:min-w-0 md:grow-999 md:basis-140 md:flex-col md:gap-5.5">
        {person ? (
          <PersonResult hit={person} others={others} q={dq} data={personData} signedIn={!!me} />
        ) : (
          <>
            <SpellingNote search={search} dq={dq} onSuggest={onSuggest} />
            <TopMatch key={titleKey(top)} title={top} pass={pass} />
            {rest.length > 0 && (
              <section aria-label="Also matching" className="max-md:order-3 max-md:w-full">
                <Label>Also matching</Label>
                <ul className="lg:grid lg:grid-cols-2 lg:gap-x-8">
                  {rest.slice(0, 6).map((t) => (
                    <TitleRow key={titleKey(t)} title={t} who={search.seenBy?.get(titleKey(t)) ?? []} />
                  ))}
                </ul>
              </section>
            )}
            <MoreFrom title={top} />
          </>
        )}
      </div>
      <Beside>
        {person ? (
          <PersonSide hit={person} data={personData} />
        ) : (
          <>
            <PeopleOnIt title={top} who={search.seenBy?.get(titleKey(top)) ?? []} />
            <ListsOn title={top} />
          </>
        )}
        <PeopleResults q={dq} me={me} limit={3} only={person ? "letsee" : undefined} quiet />
        <ListResults q={dq} limit={3} heading="Lists by that name" quiet />
      </Beside>
    </div>
  );
}

/** The right column. Every part may turn out to have nothing: then it isn't there, and the answer has the width. */
function Beside({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-0 grow basis-80 flex-col gap-6 empty:hidden max-md:order-1 max-md:basis-full">{children}</div>;
}
