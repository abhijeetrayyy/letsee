"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowRight, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { useSearchIndex } from "@components/header/useSearchIndex";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import StepFoot, { footButton } from "@components/signup/StepFoot";
import { EMPTY_FOUR, fourButton, fourHint, inOrder, slotOf, tapPoster, tapSlot, type FourTitle, type Slots } from "./fourSlots";

type TmdbResult = { id: number; media_type?: string; title?: string; name?: string; poster_path?: string | null; release_date?: string; first_air_date?: string };

/** A stored poster is a full address or a TMDB path; both draw through getPosterUrl. */
const poster = (p: string | null, size: "w92" | "w185" | "w342" = "w185") => getPosterUrl(p, size);

/**
 * Your favourite four, the first-run step (board PickFour): four numbered
 * slots at the top, a search over everything, and posters to start from.
 * Tapping a poster fills the next slot and shows its number on the poster;
 * tapping a filled slot empties it. Starts from the four you already have.
 *
 * The heading (`top`) and the slots stay put while the posters scroll under
 * them, so you always see your four filling; on a window too short for that
 * they scroll away with the rest.
 *
 * Saving writes the four in slot order (`/api/profile/favorite-display`) and
 * makes each new one a favourite, seen but not dated — a film you love isn't
 * one you watched today (`/api/favoriteButton`, `add` and `dated`).
 */
export default function FourPicker({ userId, onDone, top }: { userId: string | null; onDone: () => void; /** The step's bar and heading, which stay with the slots. */ top?: React.ReactNode }) {
  const [slots, setSlots] = useState<Slots>(EMPTY_FOUR);
  const [had, setHad] = useState<Set<string>>(new Set());
  const [full, setFull] = useState(false);
  const [said, setSaid] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TmdbResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  // The four already on your profile, if you're coming back to this step.
  useEffect(() => {
    if (!userId) return;
    let stale = false;
    void supabase
      .from("user_favorite_display")
      .select("position, item_id, item_type, item_name, image_url")
      .eq("user_id", userId)
      .order("position", { ascending: true })
      .then(({ data }) => {
        if (stale || !data?.length) return;
        const four = data.slice(0, 4).map((r) => ({ itemId: String(r.item_id), itemType: (r.item_type === "tv" ? "tv" : "movie") as "movie" | "tv", name: String(r.item_name ?? ""), posterPath: (r.image_url as string | null) ?? null }));
        setSlots([0, 1, 2, 3].map((i) => four[i] ?? null));
        setHad(new Set(four.map((f) => `${f.itemType}:${f.itemId}`)));
      });
    return () => {
      stale = true;
    };
  }, [userId]);

  // Posters to start from before anything's typed: your own titles first,
  // then what's popular — both from the search index, no request of its own.
  const index = useSearchIndex(true);
  const { getStatus } = useContext(UserPrefrenceContext);
  const suggestions = useMemo<FourTitle[]>(() => {
    const rows = (index?.rows ?? []).filter((r) => (r.t === "movie" || r.t === "tv") && r.p);
    const seen = rows.filter((r) => r.lib && getStatus(r.k.split(":")[1], r.t) === "watched");
    return [...seen, ...rows.filter((r) => !r.lib)].slice(0, 18).map((r) => ({ itemId: r.k.split(":")[1], itemType: r.t === "tv" ? "tv" : "movie", name: r.n, posterPath: r.p ?? null, year: r.y }));
  }, [index, getStatus]);
  const fromLibrary = (index?.rows ?? []).some((r) => r.lib && getStatus(r.k.split(":")[1], r.t) === "watched");

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?query=${encodeURIComponent(q)}&media_type=multi`, { signal: controller.signal });
        const data = await res.json();
        setResults((data?.results ?? []).filter((r: TmdbResult) => (r.media_type === "movie" || r.media_type === "tv") && (r.title || r.name)).slice(0, 8));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query]);

  const pick = (t: FourTitle) => {
    const at = slotOf(slots, t);
    const next = tapPoster(slots, t);
    setSlots(next.slots);
    setFull(next.full);
    if (at >= 0) setSaid(`${t.name} is out of your four.`);
    else if (!next.full) setSaid(`${t.name} is number ${slotOf(next.slots, t) + 1}.`);
  };
  const empty = (i: number) => {
    const t = slots[i];
    setSlots(tapSlot(slots, i));
    setFull(false);
    if (t) setSaid(`Slot ${i + 1} is empty again.`);
  };

  const save = async () => {
    const four = inOrder(slots);
    if (!four.length || saving) return;
    setSaving(true);
    let failed = false;
    try {
      const fresh = four.filter((f) => !had.has(`${f.itemType}:${f.itemId}`));
      const results = await Promise.all([
        ...fresh.map((p) =>
          fetch("/api/favoriteButton", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemId: p.itemId, name: p.name, mediaType: p.itemType, imgUrl: p.posterPath ? poster(p.posterPath, "w342") : null, add: true, dated: false }),
          }),
        ),
      ]);
      // The display after the favourites: it shows only what you've hearted.
      const display = await fetch("/api/profile/favorite-display", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: four.map((f) => ({ item_id: f.itemId, item_type: f.itemType, item_name: f.name, image_url: f.posterPath ? poster(f.posterPath, "w342") : undefined })) }),
      });
      failed = !display.ok || results.some((r) => !r.ok);
    } catch {
      failed = true;
    } finally {
      setSaving(false);
    }
    if (failed) toast.error("Some of those didn't save. You can change your four from your profile.");
    onDone();
  };

  const button = fourButton(slots);
  const count = inOrder(slots).length;
  const nextFree = slots.findIndex((s) => !s);

  return (
    <div className="flex flex-1 flex-col">
      <div className="z-10 -mx-4 border-b border-line bg-page px-4 pb-3.5 [@media(min-height:44rem)]:sticky [@media(min-height:44rem)]:top-0 md:[@media(min-height:44rem)]:top-shell-bar">
        {top}
        <p className={`mt-1 min-h-10 text-pretty text-sm leading-snug ${full ? "text-accent" : "text-ink-400"}`} aria-live="polite">
          {fourHint(slots, full)}
        </p>
        <ol className="mt-3 grid grid-cols-4 gap-2.5 md:w-100" aria-label="Your four, in order">
          {slots.map((s, i) => {
            const isNext = !s && i === nextFree;
            return (
              <li key={s ? `${s.itemType}:${s.itemId}` : `empty-${i}`} className="flex min-w-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => (s ? empty(i) : setFull(false))}
                  aria-label={s ? `Slot ${i + 1}: ${s.name}. Tap to empty it.` : `Slot ${i + 1}, empty.${isNext ? " The next poster you tap goes here." : ""}`}
                  className={`relative block aspect-2/3 w-full overflow-hidden rounded-media transition-transform active:scale-97 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-page ${
                    s ? "bg-inverse" : isNext ? "border-2 border-dashed border-accent bg-raised" : "border-2 border-dashed border-line-input"
                  }`}
                >
                  {s ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={poster(s.posterPath, "w185")} alt="" decoding="async" className="h-full w-full object-cover" />
                      <span aria-hidden data-theme="dark" className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-page font-mono text-xs font-medium text-ink-0 ring-2 ring-ink-0">
                        {i + 1}
                      </span>
                      <span aria-hidden data-theme="dark" className="absolute right-1.5 top-1.5 grid size-5.5 place-items-center rounded-full bg-page/80 text-ink-0">
                        <X className="size-3.5" />
                      </span>
                    </>
                  ) : (
                    <span className={`flex h-full flex-col items-center justify-center gap-0.5 font-mono ${isNext ? "text-accent" : "text-ink-500"}`}>
                      <span className="text-2xl font-medium leading-none">{i + 1}</span>
                      <span className="text-xs uppercase tracking-wider">{isNext ? "Next" : "Empty"}</span>
                    </span>
                  )}
                </button>
                <span className={`truncate text-xs leading-snug ${s ? "font-medium text-ink-0" : isNext ? "text-accent" : "text-ink-500"}`}>{s ? s.name : isNext ? "Tap a poster" : "Empty"}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="sr-only" aria-live="assertive">
        {said}
      </p>

      <div className="flex flex-col gap-3.5 pb-7 pt-3.5">
        <label className="relative block">
          <span className="sr-only">Search films and series</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search films and series"
            className="h-12 w-full rounded-full bg-raised pl-11 pr-10 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
          {searching && <Loader2 className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-ink-500" aria-hidden />}
        </label>

        {results.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-card bg-raised ring-1 ring-inset ring-line-strong">
            {results.map((r) => {
              const t: FourTitle = { itemId: String(r.id), itemType: r.media_type === "tv" ? "tv" : "movie", name: r.title || r.name || "", posterPath: r.poster_path ?? null };
              const at = slotOf(slots, t);
              const year = (r.release_date || r.first_air_date || "").slice(0, 4);
              return (
                <li key={`${r.media_type}-${r.id}`}>
                  <button type="button" onClick={() => pick(t)} aria-pressed={at >= 0} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-hover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src={poster(t.posterPath, "w92")} alt="" className={`aspect-2/3 w-9 rounded-media bg-hover object-cover ${at >= 0 ? "ring-2 ring-action" : ""}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-base ${at >= 0 ? "font-semibold text-ink-0" : "text-ink-200"}`}>{t.name}</span>
                      <span className={`block text-sm ${at >= 0 ? "font-semibold text-accent" : "text-ink-500"}`}>{at >= 0 ? `In slot ${at + 1}` : [t.itemType === "tv" ? "Series" : "Film", year].filter(Boolean).join(" · ")}</span>
                    </span>
                    {at >= 0 && (
                      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-action font-mono text-base font-medium text-on-action">
                        {at + 1}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {!query.trim() && (
          <section aria-labelledby="four-start" className="flex flex-col gap-3.5">
            <h2 id="four-start" className="mt-1 font-mono text-xs font-medium uppercase tracking-wider text-ink-500">
              {fromLibrary ? "Or start from what you've seen" : "Or start from these"}
            </h2>
            {!index ? (
              <ul className="grid grid-cols-3 gap-x-3 gap-y-4.5 sm:grid-cols-4" aria-hidden>
                {Array.from({ length: 8 }, (_, i) => (
                  <li key={i} className="aspect-2/3 rounded-media bg-raised" />
                ))}
              </ul>
            ) : (
              <ul className="grid grid-cols-3 gap-x-3 gap-y-4.5 sm:grid-cols-4">
                {suggestions.map((t) => {
                  const at = slotOf(slots, t);
                  return (
                    <li key={`${t.itemType}:${t.itemId}`} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => pick(t)}
                        aria-pressed={at >= 0}
                        aria-label={at >= 0 ? `${t.name}, in slot ${at + 1}. Tap to take it out.` : `${t.name}. Tap to put it in your four.`}
                        className="group flex w-full flex-col gap-1.5 text-left transition-transform active:scale-97 focus:outline-none"
                      >
                        <span
                          className={`relative block overflow-hidden rounded-media ring-offset-2 ring-offset-page group-focus-visible:ring-2 group-focus-visible:ring-focus ${at >= 0 ? "ring-3 ring-action" : ""}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={poster(t.posterPath, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full bg-hover object-cover" />
                          {at >= 0 && (
                            <span aria-hidden data-theme="dark" className="absolute inset-0 bg-page/25">
                              <span className="absolute left-1.5 top-1.5 grid size-8.5 place-items-center rounded-full bg-action font-mono text-lg font-medium text-on-action shadow-lg">{at + 1}</span>
                            </span>
                          )}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-semibold leading-snug text-ink-0">{t.name}</span>
                          <span className={`text-xs ${at >= 0 ? "font-semibold text-accent" : "text-ink-500"}`}>{at >= 0 ? `In slot ${at + 1}` : [t.itemType === "tv" ? "Series" : "Film", t.year].filter(Boolean).join(" · ")}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-1.5 text-pretty text-sm leading-relaxed text-ink-500">Can&apos;t see yours here? Search above. Any film or series can be one of your four, and you can change them any time from your profile.</p>
          </section>
        )}
      </div>

      <StepFoot>
        <p className="flex min-h-6 flex-wrap items-center justify-center gap-x-1.5 text-sm text-ink-400">
          <span aria-live="polite">{button.status}</span>
          {count > 0 && count < 4 && (
            <button type="button" onClick={() => void save()} disabled={saving} className="-my-3 inline-flex min-h-11 items-center font-medium text-ink-0 underline decoration-line-input underline-offset-4 hover:decoration-ink-0">
              Keep {count === 1 ? "it" : `these ${count}`} and go on
            </button>
          )}
        </p>
        <button type="button" onClick={() => void save()} disabled={!button.ready || saving} aria-busy={saving || undefined} className={footButton}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {button.label}
          {button.ready && !saving && <ArrowRight className="size-4.5" aria-hidden />}
        </button>
      </StepFoot>
    </div>
  );
}
