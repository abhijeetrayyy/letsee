"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Search } from "lucide-react";
import Sheet from "@components/ds/Sheet";
import Link from "@components/ui/AppLink";
import { swrFetcher } from "@/utils/swrFetcher";
import { personPath } from "@/utils/urls";
import { seenIn, type Marks } from "@/utils/title/forYou";
import type { PersonWorkResponse } from "@/app/api/person-work/route";
import type { CreditCrew, TitleCreditsResponse } from "@/app/api/title-credits/route";

const PAGE = 60;

const DEPARTMENTS = ["Directing", "Writing", "Production", "Camera", "Editing", "Sound", "Art", "Costume & Make-Up", "Visual Effects", "Lighting", "Crew"];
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
  const { data, error, isLoading } = useSWR<TitleCreditsResponse>(open ? `/api/title-credits?type=${type}&id=${id}` : null, swrFetcher, { revalidateOnFocus: false });

  const q = query.trim().toLowerCase();
  const match = (...s: (string | null | undefined)[]) => !q || s.some((x) => x?.toLowerCase().includes(q));

  const { known, rest } = useMemo(() => {
    const cast = data?.cast ?? [];
    const known = signedIn
      ? cast
          .map((c) => ({ c, seen: work.get(c.id) ? seenIn(work.get(c.id)!, marks, { id, type }) : [] }))
          .filter((x) => x.seen.length > 0)
      : [];
    const knownIds = new Set(known.map((k) => k.c.id));
    return { known, rest: cast.filter((c) => !knownIds.has(c.id)) };
  }, [data, work, marks, id, type, signedIn]);

  const crewByDept = useMemo(() => {
    const groups = new Map<string, CreditCrew[]>();
    for (const c of data?.crew ?? []) {
      const d = c.department ?? "Crew";
      const list = groups.get(d) ?? [];
      if (!list.some((x) => x.id === c.id && x.job === c.job)) list.push(c);
      groups.set(d, list);
    }
    const rank = (d: string) => (DEPARTMENTS.includes(d) ? DEPARTMENTS.indexOf(d) : DEPARTMENTS.length);
    return [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
  }, [data]);

  const restShown = rest.filter((c) => match(c.name, c.character));
  const knownShown = known.filter((k) => match(k.c.name, k.c.character));
  const count = (n?: number) => (!hideCounts && n ? ` · ${n} episode${n === 1 ? "" : "s"}` : "");

  return (
    <Sheet open={open} onClose={onClose} title="Full cast and crew" description={[title, year].filter(Boolean).join(" · ")}>
      <div className="grid gap-4">
        <div role="tablist" aria-label="Cast or crew" className="grid grid-cols-2 gap-1 rounded-full bg-raised-2 p-1">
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
              className={`h-11 rounded-full text-sm font-medium transition-colors ${tab === t ? "bg-raised text-ink-0 shadow-sm" : "text-ink-400 hover:text-ink-0"}`}
            >
              {t === "cast" ? "Cast" : "Crew"}
              {data ? <span className="ml-1.5 font-mono text-xs tabular-nums text-ink-500">{t === "cast" ? data.cast.length : data.crew.length}</span> : null}
            </button>
          ))}
        </div>
        <label className="flex h-11 items-center gap-2 rounded-full bg-page px-4 ring-1 ring-inset ring-line-input focus-within:ring-2 focus-within:ring-focus">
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

        {isLoading || (!data && !error) ? (
          <div className="grid gap-2" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-card bg-hover" />
            ))}
          </div>
        ) : error || !data ? (
          <p className="text-sm text-ink-500">The credits didn&apos;t load. Close this and try again in a moment.</p>
        ) : tab === "cast" ? (
          <div className="grid gap-6">
            {knownShown.length > 0 && (
              <section aria-labelledby="cs-known">
                <h3 id="cs-known" className="text-base font-medium text-ink-0">
                  Faces you know
                </h3>
                <ul className="mt-2 grid gap-1">
                  {knownShown.map(({ c, seen }) => (
                    <li key={c.id}>
                      <Link href={personPath(c.id, c.name)} className="flex min-h-14 items-center gap-3 rounded-card px-2 py-2 hover:bg-hover">
                        <Face path={c.profile_path} name={c.name} ring={seen.some((s) => s.favourite)} />
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm font-medium text-ink-0">{c.name}</strong>
                          <span className="block truncate text-xs text-ink-500">
                            {c.character ?? ""}
                            {count(c.episodes)}
                          </span>
                        </span>
                        <span className="max-w-40 shrink-0 truncate text-right text-xs text-ink-300">
                          {seen[0].title}
                          {seen[0].favourite && <span className="text-accent"> · favourite</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="cs-rest">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id="cs-rest" className="text-base font-medium text-ink-0">
                  {knownShown.length > 0 ? "Everyone else" : "Everyone"}
                </h3>
                <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{restShown.length} in billing order</span>
              </div>
              {restShown.length === 0 ? (
                <p className="mt-2 text-sm text-ink-500">Nobody matches that.</p>
              ) : (
                <ul className="mt-2 grid gap-1">
                  {restShown.slice(0, shown).map((c) => (
                    <li key={`${c.id}-${c.character}`}>
                      <Link href={personPath(c.id, c.name)} className="flex min-h-12 items-center gap-3 rounded-card px-2 py-1.5 hover:bg-hover">
                        <Face path={c.profile_path} name={c.name} />
                        <span className="min-w-0">
                          <strong className="block truncate text-sm font-medium text-ink-0">{c.name}</strong>
                          <span className="block truncate text-xs text-ink-500">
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
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn-secondary mt-3">
                  Show {Math.min(PAGE, restShown.length - shown)} more
                </button>
              )}
              {type === "tv" && hideCounts && <p className="mt-3 text-xs text-ink-500">Episode counts stay hidden while the spoiler shield is on.</p>}
            </section>
          </div>
        ) : (
          <div className="grid gap-5">
            {crewByDept.map(([dept, people]) => {
              const list = people.filter((p) => match(p.name, p.job));
              if (list.length === 0) return null;
              return (
                <section key={dept} aria-label={deptName(dept)}>
                  <h3 className="font-mono text-xs uppercase tracking-wide text-ink-500">{deptName(dept)}</h3>
                  <ul className="mt-1.5 grid gap-0.5">
                    {list.map((p) => (
                      <li key={`${p.id}-${p.job}`}>
                        <Link href={personPath(p.id, p.name)} className="flex min-h-11 items-center justify-between gap-3 rounded-control px-2 hover:bg-hover">
                          <strong className="truncate text-sm font-medium text-ink-0">{p.name}</strong>
                          <span className="shrink-0 text-xs text-ink-500">{p.job}</span>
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

function Face({ path, name, ring = false }: { path: string | null; name: string; ring?: boolean }) {
  return path ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={`https://image.tmdb.org/t/p/w92${path}`} alt="" loading="lazy" className={`size-10 shrink-0 rounded-full bg-raised-2 object-cover ${ring ? "ring-2 ring-accent" : ""}`} />
  ) : (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised-2 text-sm text-ink-500">
      {name.charAt(0)}
    </span>
  );
}
