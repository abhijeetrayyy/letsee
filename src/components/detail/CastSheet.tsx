"use client";

import { useMemo, useState, type ReactNode } from "react";
import useSWR from "swr";
import { Search, Shield } from "lucide-react";
import Sheet from "@components/ds/Sheet";
import Link from "@components/ui/AppLink";
import { swrFetcher } from "@/utils/swrFetcher";
import { personPath } from "@/utils/urls";
import { workLine } from "@components/detail/FacesYouKnow";
import { isSeen, numberWord, seenIn, type Marks } from "@/utils/title/forYou";
import type { PersonWorkResponse } from "@/app/api/person-work/route";
import type { CreditCast, CreditCrew, TitleCreditsResponse } from "@/app/api/title-credits/route";

const PAGE = 60;
/** Up to this many uncredited roles are a surprise worth keeping; more is a list of extras. */
const SURPRISES = 3;
const NOBODY: CreditCast[] = [];

const DEPARTMENTS = ["Directing", "Writing", "Production", "Camera", "Editing", "Sound", "Art", "Costume & Make-Up", "Visual Effects", "Lighting", "Crew"];
/** The person you'd name for a department leads it; TMDB lists a film's assistants before its director. */
const LEADS = ["Director", "Screenplay", "Writer", "Story", "Novel", "Producer", "Director of Photography", "Editor", "Original Music Composer", "Production Design", "Costume Design", "Visual Effects Supervisor", "Choreographer", "Stunt Coordinator"];
const jobRank = (job: string | null) => (job && LEADS.includes(job) ? LEADS.indexOf(job) : LEADS.length);
const deptName = (d: string) => (d === "Costume & Make-Up" ? "Costume and make-up" : d === "Visual Effects" ? "Visual effects" : d);

/**
 * The full cast and crew, as a sheet over the title page (CastSheet board).
 * It replaces `/app/movie/[id]/cast` and `/app/tv/[id]/cast`; those URLs now
 * open the title page with this sheet up.
 *
 * The credits arrive when the sheet opens (`/api/title-credits`, edge-cached
 * per title). The faces you know lead the cast tab, from the same person-work
 * reads the page already made; everyone else follows in billing order. On a
 * series the episode counts follow the spoiler shield.
 */
export default function CastSheet({
  open,
  onClose,
  type,
  id,
  title,
  year,
  work,
  marks,
  signedIn,
  hideCounts,
}: {
  open: boolean;
  onClose: () => void;
  type: "movie" | "tv";
  id: number;
  title: string;
  year: string | null;
  work: Map<number, PersonWorkResponse>;
  marks: Marks;
  signedIn: boolean;
  hideCounts: boolean;
}) {
  const [tab, setTab] = useState<"cast" | "crew">("cast");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [surprises, setSurprises] = useState(false);
  const { data, error, isLoading } = useSWR<TitleCreditsResponse>(open ? `/api/title-credits?type=${type}&id=${id}` : null, swrFetcher, { revalidateOnFocus: false });

  const q = query.trim().toLowerCase();
  const match = (...s: (string | null | undefined)[]) => !q || s.some((x) => x?.toLowerCase().includes(q));

  // One or two names marked uncredited are kept back until the film is in your
  // diary: they're usually the surprise. Old films list extras by the dozen
  // that way, which is a cast list, not a secret.
  const inDiary = signedIn && isSeen(marks, type, id);
  const uncredited = useMemo(() => (data?.cast ?? []).filter((c) => /\(uncredited\)/i.test(c.character ?? "")), [data]);
  const heldBack = type === "movie" && !inDiary && !surprises && uncredited.length > 0 && uncredited.length <= SURPRISES ? uncredited : NOBODY;

  const { known, rest } = useMemo(() => {
    const cast = (data?.cast ?? []).filter((c) => !heldBack.includes(c));
    const known = signedIn
      ? cast
          .map((c) => ({ c, seen: work.get(c.id) ? seenIn(work.get(c.id)!, marks, { id, type }) : [] }))
          .filter((x) => x.seen.length > 0)
      : [];
    const knownIds = new Set(known.map((k) => k.c.id));
    return { known, rest: cast.filter((c) => !knownIds.has(c.id)) };
  }, [data, work, marks, id, type, signedIn, heldBack]);

  // Of the crew the page has looked up, whose work you've seen.
  const makersKnown = useMemo(() => {
    if (!signedIn) return [];
    const byId = new Map<number, { who: CreditCrew; jobs: string[] }>();
    for (const c of data?.crew ?? []) {
      if (!work.has(c.id)) continue;
      const row = byId.get(c.id) ?? { who: c, jobs: [] };
      if (c.job && !row.jobs.includes(c.job)) row.jobs.push(c.job);
      byId.set(c.id, row);
    }
    return [...byId.values()]
      .map((m) => ({ ...m, jobs: m.jobs.sort((a, b) => jobRank(a) - jobRank(b)), seen: seenIn(work.get(m.who.id)!, marks, { id, type }, ["directed", "created"]) }))
      .filter((m) => m.seen.length > 0);
  }, [data, work, marks, id, type, signedIn]);

  const crewByDept = useMemo(() => {
    const groups = new Map<string, CreditCrew[]>();
    for (const c of data?.crew ?? []) {
      const d = c.department ?? "Crew";
      const list = groups.get(d) ?? [];
      if (!list.some((x) => x.id === c.id && x.job === c.job)) list.push(c);
      groups.set(d, list);
    }
    for (const list of groups.values()) list.sort((a, b) => jobRank(a.job) - jobRank(b.job));
    const rank = (d: string) => (DEPARTMENTS.includes(d) ? DEPARTMENTS.indexOf(d) : DEPARTMENTS.length);
    return [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
  }, [data]);

  const restShown = rest.filter((c) => match(c.name, c.character));
  const knownShown = known.filter((k) => match(k.c.name, k.c.character));
  const count = (n?: number) => (!hideCounts && n ? ` · ${n} episode${n === 1 ? "" : "s"}` : "");

  return (
    <Sheet open={open} onClose={onClose} title="Full cast and crew" description={[title, year].filter(Boolean).join(" · ")}>
      {/* The tabs and the filter stay put while the list goes under them. */}
      <div className="sticky -top-3 z-10 -mx-5 grid gap-3 border-b border-line bg-overlay px-5 pb-3 pt-3">
        <div role="tablist" aria-label="Cast or crew" className="grid grid-cols-2 gap-1.5 rounded-full bg-hover p-1">
          {(["cast", "crew"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => {
                setTab(t);
                setShown(PAGE);
              }}
              className={`h-11 rounded-full text-sm font-semibold transition-colors sm:h-10 ${tab === t ? "bg-raised text-ink-0 shadow-sm" : "text-ink-400 hover:text-ink-0"}`}
            >
              {t === "cast" ? "Cast" : "Crew"}
            </button>
          ))}
        </div>
        <label className="flex h-11 items-center gap-2 rounded-control bg-raised px-3.5 ring-1 ring-inset ring-line-input focus-within:ring-2 focus-within:ring-focus">
          <Search className="size-4 text-ink-500" aria-hidden />
          <span className="sr-only">{tab === "cast" ? "Filter by name or character" : "Filter by name or job"}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === "cast" ? "Filter by name or character" : "Filter by name or job"}
            className="min-w-0 flex-1 bg-transparent text-base text-ink-0 placeholder:text-ink-500 focus:outline-none focus-visible:outline-none"
          />
        </label>

      </div>

      <div className="pt-4.5">
        {isLoading || (!data && !error) ? (
          <div className="grid gap-2" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-card bg-hover" />
            ))}
          </div>
        ) : error || !data ? (
          <p className="text-sm text-ink-500">The credits didn&apos;t load. Close this and try again in a moment.</p>
        ) : tab === "cast" ? (
          <div className="grid gap-7">
            {knownShown.length > 0 && (
              <section aria-labelledby="cs-known">
                <h3 id="cs-known" className="font-display text-2xl leading-tight text-ink-0">
                  Faces you know
                </h3>
                <p className="mt-0.5 text-sm text-ink-400">You&apos;ve seen {known.length === 1 ? "one" : numberWord(known.length)} of them before. Here&apos;s where.</p>
                <ul className="mt-3 grid grid-cols-3 gap-x-3 gap-y-4.5">
                  {knownShown.map(({ c, seen }) => (
                    <li key={c.id} className="min-w-0">
                      <Link href={personPath(c.id, c.name)} className="group flex flex-col gap-1.5">
                        <span className={`block aspect-4/5 overflow-hidden rounded-control bg-hover ${seen[0].favourite ? "ring-2 ring-action ring-offset-2 ring-offset-overlay" : ""}`}>
                          {c.profile_path ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={`https://image.tmdb.org/t/p/w185${c.profile_path}`} alt="" loading="lazy" decoding="async" className="size-full object-cover object-[50%_20%]" />
                          ) : (
                            <span aria-hidden className="grid size-full place-items-center font-display text-2xl text-ink-500">
                              {c.name.charAt(0)}
                            </span>
                          )}
                        </span>
                        <span className="block">
                          <strong className="block text-sm font-semibold leading-tight text-ink-0 group-hover:underline group-hover:decoration-line-input">{c.name}</strong>
                          <span className="block text-xs leading-snug text-ink-500">
                            {c.character ?? ""}
                            {count(c.episodes)}
                          </span>
                        </span>
                        <span className="flex items-start gap-1.5 border-t border-line pt-1.5 text-xs leading-snug text-ink-300">
                          {seen[0].posterPath && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={`https://image.tmdb.org/t/p/w92${seen[0].posterPath}`} alt="" loading="lazy" decoding="async" className="h-6.75 w-4.5 shrink-0 rounded-xs object-cover" />
                          )}
                          <span className="line-clamp-3 min-w-0">
                            {workLine(seen)}
                            {seen[0].favourite && <span className="font-semibold text-accent"> · favourite</span>}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="cs-rest">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id="cs-rest" className="font-display text-2xl leading-tight text-ink-0">
                  {knownShown.length > 0 ? "Everyone else" : "Everyone"}
                </h3>
                <span className="font-mono text-xs uppercase text-ink-500">{restShown.length} in billing order</span>
              </div>
              {restShown.length === 0 ? (
                <p className="mt-2 text-sm text-ink-500">Nobody matches that.</p>
              ) : (
                <ul className="mt-1.5 divide-y divide-line border-b border-line">
                  {restShown.slice(0, shown).map((c) => (
                    <li key={`${c.id}-${c.character}`}>
                      <Link href={personPath(c.id, c.name)} className="flex min-h-14 items-center gap-3 py-2 hover:bg-hover">
                        <Face path={c.profile_path} name={c.name} />
                        <span className="min-w-0">
                          <strong className="block truncate text-sm font-semibold leading-snug text-ink-0">{c.name}</strong>
                          <span className="block truncate text-sm leading-snug text-ink-500">
                            {c.character ?? ""}
                            {count(c.episodes)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {restShown.length > shown && (
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn-secondary mt-3 min-h-11">
                  Show {Math.min(PAGE, restShown.length - shown)} more
                </button>
              )}
              {heldBack.length > 0 && !q && (
                <Note action="Show anyway" onAction={() => setSurprises(true)}>
                  {heldBack.length === 1 ? "One uncredited role is hidden" : `${cap(numberWord(heldBack.length))} uncredited roles are hidden`} until you&apos;ve logged the film.
                </Note>
              )}
              {type === "tv" && hideCounts && <Note>Episode counts stay hidden while the spoiler shield is on.</Note>}
            </section>
          </div>
        ) : (
          <div className="grid gap-7">
            {makersKnown.some((m) => match(m.who.name, ...m.jobs)) && (
              <section aria-labelledby="cs-makers">
                <h3 id="cs-makers" className="font-display text-2xl leading-tight text-ink-0">
                  Names you know
                </h3>
                <ul className="mt-1.5 divide-y divide-line border-b border-line">
                  {makersKnown
                    .filter((m) => match(m.who.name, ...m.jobs))
                    .map((m) => (
                      <li key={m.who.id}>
                        <Link href={personPath(m.who.id, m.who.name)} className="flex min-h-16 items-center gap-3 py-2 hover:bg-hover">
                          <Face path={m.who.profile_path} name={m.who.name} large />
                          <span className="min-w-0">
                            <strong className="block truncate text-sm font-semibold leading-snug text-ink-0">
                              {m.who.name} <span className="font-normal text-ink-500">· {m.jobs.slice(0, 2).join(", ")}</span>
                            </strong>
                            <span className="block text-sm leading-snug text-accent">
                              {m.seen.length === 1 ? `Also made ${m.seen[0].title}` : `${cap(numberWord(m.seen.length))} of their ${type === "movie" ? "films" : "titles"} are in your diary`}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </section>
            )}
            {crewByDept.map(([dept, people]) => {
              const list = people.filter((p) => match(p.name, p.job));
              if (list.length === 0) return null;
              return (
                <section key={dept} aria-label={deptName(dept)}>
                  <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">{deptName(dept)}</h3>
                  <ul className="mt-1 divide-y divide-line border-b border-line">
                    {list.map((p) => (
                      <li key={`${p.id}-${p.job}`}>
                        <Link href={personPath(p.id, p.name)} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:bg-hover">
                          <strong className="truncate font-semibold text-ink-0">{p.name}</strong>
                          <span className="shrink-0 text-right text-ink-500">{p.job}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Something held back, and the way to see it. */
function Note({ children, action, onAction }: { children: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="mt-3 flex items-start gap-2.5 rounded-card bg-page p-3.5 text-sm text-ink-300">
      <Shield className="mt-0.5 size-4 shrink-0 text-ink-0" aria-hidden />
      <p>
        {children}
        {action && (
          <button type="button" onClick={onAction} className="-my-3 ml-1.5 py-3 font-medium text-accent underline-offset-4 hover:underline">
            {action}
          </button>
        )}
      </p>
    </div>
  );
}

function Face({ path, name, large = false }: { path: string | null; name: string; large?: boolean }) {
  const size = large ? "size-12" : "size-10";
  return path ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={`https://image.tmdb.org/t/p/w92${path}`} alt="" loading="lazy" decoding="async" className={`${size} shrink-0 rounded-full bg-hover object-cover object-[50%_20%]`} />
  ) : (
    <span aria-hidden className={`grid ${size} shrink-0 place-items-center rounded-full bg-hover text-sm font-semibold text-ink-500`}>
      {name.charAt(0)}
    </span>
  );
}
