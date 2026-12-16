"use client";

import { useState, useEffect, useImperativeHandle, useRef } from "react";
import toast from "react-hot-toast";
import { LoaderCircle, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import Sheet from "@components/ds/Sheet";
import { getPosterUrl } from "@/utils/imageUrl";
import { fetchFavoritesPage, fetchWatchedPage } from "@/lib/db/profileGrid";

type DisplayItem = {
  position: number;
  item_id: string;
  item_type: string;
  image_url: string | null;
  item_name: string;
};

type PickableItem = {
  item_id: string;
  item_name: string;
  item_type: string;
  image_url?: string | null;
};

/** Lets the profile's empty slots open the editor at that slot. */
export type FourEditorHandle = { open: (slot?: number) => void };

export default function EditTasteInFour({
  currentItems,
  profileId,
  handle,
  triggerLabel,
  triggerClassName,
}: {
  currentItems: DisplayItem[];
  profileId: string;
  handle?: React.Ref<FourEditorHandle>;
  /** The button's words; "Edit your four" / "Choose your four" by default. */
  triggerLabel?: string;
  /** Where the button sits on a dark band it reads as a link (the profile's "Change your four"). */
  triggerClassName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** Why the last save didn't go through, said beside the button. */
  const [saveError, setSaveError] = useState<string | null>(null);

  // The dialog itself is ds/Sheet: Escape, the scrim and the close button shut
  // it, focus goes in when it opens and back to whatever opened it (this
  // button, or the empty slot on the profile), and the page behind holds still.
  const [slots, setSlots] = useState<(PickableItem | null)[]>(() => {
    const arr: (PickableItem | null)[] = [null, null, null, null];
    currentItems.forEach((it, i) => {
      if (i < 4) arr[i] = { item_id: it.item_id, item_name: it.item_name, item_type: it.item_type, image_url: it.image_url };
    });
    return arr;
  });
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  // Favourites first: the four are usually chosen from what you've hearted.
  const [pickerTab, setPickerTab] = useState<"watched" | "favorites">("favorites");
  const [saving, setSaving] = useState(false);
  const [watched, setWatched] = useState<PickableItem[]>([]);
  const [favorites, setFavorites] = useState<PickableItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  /** `loaded` flips when the read starts (so it runs once); this is whether it has come back. */
  const [fetching, setFetching] = useState(false);
  const [query, setQuery] = useState("");
  const [remote, setRemote] = useState<PickableItem[]>([]);
  const [searching, setSearching] = useState(false);
  /**
   * Alternate posters for the selected slot. Letterboxd charges its Patron
   * tier for this; the images are public TMDB data and the choice is the
   * identity act, so here it is a button. Stored as the resolved URL, the
   * shape `image_url` already holds.
   */
  const [posters, setPosters] = useState<{ path: string; language: string | null }[] | null>(null);
  const [postersFor, setPostersFor] = useState<number | null>(null);
  const [postersLoading, setPostersLoading] = useState(false);

  const loadPosters = async (slotIndex: number) => {
    const it = slots[slotIndex];
    if (!it) return;
    setPostersFor(slotIndex);
    setPostersLoading(true);
    try {
      const res = await fetch(`/api/title-images?type=${it.item_type === "tv" ? "tv" : "movie"}&id=${encodeURIComponent(it.item_id)}`);
      const body = res.ok ? await res.json() : null;
      setPosters((body?.posters ?? body?.data?.posters ?? []) as { path: string; language: string | null }[]);
    } catch {
      setPosters([]);
    } finally {
      setPostersLoading(false);
    }
  };

  const choosePoster = (slotIndex: number, path: string) => {
    setSlots((prev) => prev.map((it, i) => (i === slotIndex && it ? { ...it, image_url: getPosterUrl(path, "w342") } : it)));
    setPosters(null);
    setPostersFor(null);
  };

  /** Which list couldn't be read, so it can say so and offer to try again. */
  const [failed, setFailed] = useState<{ watched: boolean; favorites: boolean }>({ watched: false, favorites: false });

  const loadPickable = async (again = false) => {
    if (loaded && !again) return;
    setLoaded(true);
    setFetching(true);
    // This picker only ever opens on your own profile, so the viewer and the
    // owner are the same person — but it is passed explicitly rather than
    // assumed, because `fetchWatchedPage` decides whether to include the
    // private diary column on exactly that comparison. Each list stands on
    // its own: one that fails doesn't hide the other.
    const toPickable = (rows: any[] | null | undefined): PickableItem[] =>
      (rows ?? []).map((d: any) => ({ item_id: String(d.item_id), item_name: d.item_name ?? "", item_type: d.item_type ?? "movie", image_url: d.image_url }));
    const [w, f] = await Promise.allSettled([fetchWatchedPage(profileId, profileId, 1), fetchFavoritesPage(profileId, profileId, 1, 100)]);
    if (w.status === "fulfilled") setWatched(toPickable(w.value.data));
    if (f.status === "fulfilled") setFavorites(toPickable(f.value.data));
    setFailed({ watched: w.status === "rejected", favorites: f.status === "rejected" });
    setFetching(false);
  };

  const openModal = () => {
    const arr: (PickableItem | null)[] = [null, null, null, null];
    currentItems.forEach((it, i) => {
      if (i < 4) arr[i] = { item_id: it.item_id, item_name: it.item_name, item_type: it.item_type, image_url: it.image_url };
    });
    setSlots(arr);
    setSelectedSlot(null);
    setPlaced(null);
    setSaid("");
    setPosters(null);
    setPostersFor(null);
    setPickerTab("favorites");
    setSaveError(null);
    setOpen(true);
    void loadPickable();
  };

  useImperativeHandle(handle, () => ({
    open: (slot?: number) => {
      openModal();
      if (typeof slot === "number") setSelectedSlot(slot);
    },
  }));

  /** A slot that just took a film, lit for a moment so you see where it went. */
  const [placed, setPlaced] = useState<number | null>(null);
  /** Said to screen readers: where a pick went, or that it came out. */
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (placed === null) return;
    const t = setTimeout(() => setPlaced(null), 1600);
    return () => clearTimeout(t);
  }, [placed]);

  const same = (a: PickableItem | null, b: PickableItem) => !!a && a.item_id === b.item_id && a.item_type === b.item_type;
  const slotOf = (item: PickableItem) => slots.findIndex((s) => same(s, item));
  // Where the next tap goes: the slot you chose, else the first empty one. Null when all four are full.
  const firstEmpty = slots.findIndex((s) => !s);
  const target = selectedSlot ?? (firstEmpty >= 0 ? firstEmpty : null);

  /**
   * A tap on a film. In your four already: out it comes — or, with another
   * slot chosen, the two swap places. Otherwise it goes where `target` says,
   * and that slot lights up. All four full and none chosen: say how to change one.
   */
  const handlePickItem = (item: PickableItem): boolean => {
    const at = slotOf(item);
    if (at >= 0 && (selectedSlot === null || selectedSlot === at)) {
      setSlots((prev) => prev.map((it, i) => (i === at ? null : it)));
      setSelectedSlot(null);
      setSaid(`${item.item_name} is out of your four.`);
      return false;
    }
    if (target === null) {
      toast("Your four are full. Tap one of them to swap it, or take one out first.", { id: "four-full" });
      return false;
    }
    setSlots((prev) => prev.map((it, i) => (i === target ? item : i === at ? prev[target] : it)));
    setSelectedSlot(null);
    setPlaced(target);
    setSaid(`${item.item_name} is number ${target + 1} of your four.`);
    return true;
  };

  const clearSlot = (idx: number) => {
    const it = slots[idx];
    setSlots((prev) => prev.map((x, i) => (i === idx ? null : x)));
    if (selectedSlot === idx) setSelectedSlot(null);
    if (postersFor === idx) {
      setPosters(null);
      setPostersFor(null);
    }
    if (it) setSaid(`${it.item_name} is out of your four.`);
  };

  const save = async () => {
    if (saving) return;
    const toSave = slots.filter((s): s is PickableItem => !!s);
    setSaving(true);
    setSaveError(null);
    try {
      // Anything picked from search is a favourite before it's displayed.
      await Promise.all(favouriting.current);
      favouriting.current = [];
      const res = await fetch("/api/profile/favorite-display", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: toSave.map((it) => ({
            item_id: it.item_id,
            item_type: it.item_type,
            item_name: it.item_name,
            image_url: it.image_url ?? null,
          })),
        }),
      });
      if (!res.ok) {
        setSaveError(res.status === 401 ? "You're signed out. Sign in again, then save your four." : "Your four didn't save. Try again.");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setSaveError("That didn't reach us. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const q = query.trim().toLowerCase();
  const source = pickerTab === "watched" ? watched : favorites;
  const pickerList = q ? source.filter((it) => it.item_name.toLowerCase().includes(q)) : source;

  /**
   * Search reaches past the lists, not just within them.
   *
   * There was no search here at all — you could only scroll whatever the first
   * page of your watched and favourites happened to contain, so changing a pick
   * to something further down the list, or to something not in it yet, was
   * impossible. Onboarding asks the same question with a search box over all of
   * TMDB; this is the screen where you change that answer and it offered less.
   *
   * A title picked from TMDB goes through /api/favoriteButton, which makes it a
   * favourite and therefore watched — so the invariant this display depends on
   * (taste-of-four is a subset of favourites, which is a subset of watched)
   * holds by construction rather than by hoping the picker only offered legal
   * options.
   */
  useEffect(() => {
    if (q.length < 2) {
      setRemote([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(() => {
      fetch(`/api/search?query=${encodeURIComponent(q)}&media_type=multi`)
        .then((r) => (r.ok ? r.json() : null))
        .then((body) => {
          if (cancelled) return;
          const rows = (body?.results ?? body?.data?.results ?? []) as any[];
          setRemote(
            rows
              .filter((r) => (r.media_type === "movie" || r.media_type === "tv") && (r.title || r.name))
              .slice(0, 12)
              .map((r) => ({
                item_id: String(r.id),
                item_name: r.title ?? r.name ?? "",
                item_type: r.media_type as "movie" | "tv",
                // Store the resolved URL, matching what favorite_items and
                // watched_items hold — one shape in the database beats every
                // reader having to guess which it got.
                image_url: r.poster_path ? getPosterUrl(r.poster_path, "w342") : null,
              })),
          );
        })
        .catch(() => !cancelled && setRemote([]))
        .finally(() => !cancelled && setSearching(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  /**
   * A title from search has to become a favourite before it can be displayed.
   * It goes into your four at once — the tap answers straight away — and the
   * favourite is saved behind it; Save waits for that before it writes.
   */
  const favouriting = useRef<Promise<unknown>[]>([]);
  const pickRemote = (it: PickableItem) => {
    if (!handlePickItem(it)) return;
    setFavorites((cur) => (cur.some((f) => f.item_id === it.item_id && f.item_type === it.item_type) ? cur : [it, ...cur]));
    favouriting.current.push(
      fetch("/api/favoriteButton", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: it.item_id,
          name: it.item_name,
          mediaType: it.item_type,
          imgUrl: it.image_url ? getPosterUrl(it.image_url) : null,
          genres: [],
          // Favourite it, never un-favourite: the route toggles. And seen, but
          // not today — a film you love isn't one you watched this evening.
          add: true,
          dated: false,
        }),
      }).catch(() => {}),
    );
  };

  const chosen = selectedSlot !== null ? slots[selectedSlot] : null;
  const eyebrow = "font-mono text-xs uppercase tracking-wider text-ink-500";

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className={
          triggerClassName ??
          "inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        }
      >
        {triggerLabel ?? (currentItems.length ? "Edit your four" : "Choose your four")}
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Your four"
        description="The four films that say the most about you. They're the first thing people see on your profile."
      >
        {/* The four stay pinned at the top of the sheet as it scrolls, so every pick lands where you can see it. */}
        <div className="sticky -top-3 z-10 -mx-5 border-b border-line bg-overlay px-5 pb-4 pt-3">
          <ol className="mx-auto grid max-w-80 grid-cols-4 gap-3" aria-label="Your four, in order">
            {[0, 1, 2, 3].map((idx) => {
              const it = slots[idx];
              const isTarget = target === idx;
              const lit = isTarget || placed === idx;
              return (
                <li key={idx} className="relative min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(selectedSlot === idx ? null : idx)}
                    aria-pressed={selectedSlot === idx}
                    aria-label={it ? `Number ${idx + 1}: ${it.item_name}. ${selectedSlot === idx ? "Chosen — the next film you tap goes here." : "Choose this slot to change it."}` : `Number ${idx + 1}: empty.${isTarget ? " The next film you tap goes here." : ""}`}
                    className={`relative block aspect-2/3 w-full overflow-hidden rounded-media transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      lit ? "ring-2 ring-action ring-offset-2 ring-offset-overlay" : it ? "ring-1 ring-inset ring-line-strong" : ""
                    } ${it ? "bg-hover" : isTarget ? "border-2 border-dashed border-accent bg-raised" : "border border-dashed border-line-input"}`}
                  >
                    {it ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={getPosterUrl(it.image_url)} alt="" className={`h-full w-full object-cover transition-opacity ${selectedSlot !== null && selectedSlot !== idx ? "opacity-60" : ""}`} />
                    ) : (
                      <span className={`flex h-full items-center justify-center text-xs font-medium ${isTarget ? "text-accent" : "text-ink-500"}`}>{isTarget ? "Next" : "Empty"}</span>
                    )}
                    <span
                      aria-hidden
                      className={`absolute left-1.5 top-1.5 flex size-6 items-center justify-center rounded-full font-mono text-xs font-semibold ${lit ? "bg-action text-on-action" : "bg-page text-ink-0"}`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                  {it && (
                    <button
                      type="button"
                      onClick={() => clearSlot(idx)}
                      aria-label={`Take ${it.item_name} out of your four`}
                      className="absolute -right-1.5 -top-1.5 grid size-7 place-items-center rounded-full bg-page text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                  <p className="mt-1.5 truncate text-center text-xs text-ink-400">{it ? it.item_name : "\u00a0"}</p>
                </li>
              );
            })}
          </ol>

          {/* Where the next tap goes, always in words. */}
          <div className="mt-3 flex min-h-9 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-sm text-ink-300" aria-live="polite">
            {selectedSlot !== null && chosen ? (
              <>
                <span className="min-w-0">
                  Tap a film to put it at <span className="font-mono font-semibold text-ink-0">{selectedSlot + 1}</span> instead of {chosen.item_name}.
                </span>
                <button
                  type="button"
                  onClick={() => void loadPosters(selectedSlot)}
                  className="inline-flex min-h-9 items-center rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0"
                >
                  Choose its poster
                </button>
              </>
            ) : target !== null ? (
              <span>
                Tap a film to put it at <span className="font-mono font-semibold text-ink-0">{target + 1}</span>.{selectedSlot === null && slots.some(Boolean) ? " Tap one of your four to change it." : ""}
              </span>
            ) : (
              <span>All four chosen. Tap one to change it or choose its poster, or take one out.</span>
            )}
          </div>
          <p className="sr-only" aria-live="assertive">
            {said}
          </p>
        </div>

        {postersFor !== null && (
          <section aria-labelledby="four-posters" className="-mx-5 border-b border-line px-5 py-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 id="four-posters" className={`${eyebrow} min-w-0 truncate`}>
                Posters for {slots[postersFor]?.item_name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPosters(null);
                  setPostersFor(null);
                }}
                className="btn-ghost min-h-9 shrink-0"
              >
                Done
              </button>
            </div>
            {postersLoading ? (
              <ul aria-busy="true" aria-label="Loading the posters" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {Array.from({ length: 6 }, (_, i) => (
                  <li key={i} className="aspect-2/3 rounded-media bg-hover" />
                ))}
              </ul>
            ) : posters && posters.length > 0 ? (
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {posters.map((p) => {
                  const on = slots[postersFor]?.image_url === getPosterUrl(p.path, "w342");
                  return (
                    <li key={p.path}>
                      <button
                        type="button"
                        onClick={() => choosePoster(postersFor, p.path)}
                        aria-pressed={on}
                        aria-label={p.language ? `Poster, ${p.language}` : "Poster without text"}
                        className={`relative block aspect-2/3 w-full overflow-hidden rounded-media bg-hover transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                          on ? "ring-2 ring-action ring-offset-2 ring-offset-overlay" : "ring-1 ring-inset ring-line-strong hover:ring-line-input"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={getPosterUrl(p.path, "w185")} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-ink-500">This one has only the one poster.</p>
            )}
          </section>
        )}

        {/* Choose from: your favourites or what you've watched, or anything at all by name. */}
        <div className="flex flex-col gap-4 pt-5">
          <div role="tablist" aria-label="Choose from" className="grid grid-cols-2 gap-1 rounded-full bg-hover p-1">
            {(["favorites", "watched"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={pickerTab === tab}
                onClick={() => setPickerTab(tab)}
                className={`min-h-9 rounded-full text-sm font-medium transition-colors ${
                  pickerTab === tab ? "bg-overlay text-ink-0 shadow-sm" : "text-ink-400 hover:text-ink-0"
                }`}
              >
                {tab === "favorites" ? "Favourites" : "Watched"}
              </button>
            ))}
          </div>

          {/* The search that was missing entirely. Without it you could
              only scroll the first page of your lists, so swapping a pick
              for anything further down — or for something not in your
              lists yet — was impossible. */}
          <label className="relative block">
            <span className="sr-only">Search your list, or any film or series</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your list, or any film or series"
              className="h-11 w-full rounded-control bg-raised pl-10 pr-10 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            {searching && <LoaderCircle className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-ink-500 motion-reduce:animate-none" aria-hidden />}
          </label>

          <div role="tabpanel" aria-label={pickerTab === "favorites" ? "Favourites" : "Watched"}>
            {!loaded || fetching ? (
              <ul aria-busy="true" aria-label="Loading your films" className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                  <li key={i} className="min-w-0">
                    <div className="aspect-2/3 rounded-media bg-hover" />
                    <div className="mt-2 h-3 w-4/5 rounded-full bg-hover" />
                  </li>
                ))}
              </ul>
            ) : failed[pickerTab] ? (
              <div className="flex flex-col items-start gap-3 py-2">
                <p className="text-sm text-ink-400">
                  Your {pickerTab === "watched" ? "watched films" : "favourites"} didn&apos;t load. You can still search for any film above.
                </p>
                <button type="button" onClick={() => void loadPickable(true)} className="btn-secondary min-h-11">
                  Try again
                </button>
              </div>
            ) : pickerList.length === 0 ? (
              <p className="py-2 text-sm text-ink-500">
                {q
                  ? `Nothing in your ${pickerTab === "watched" ? "watched films" : "favourites"} by that name.`
                  : pickerTab === "watched"
                    ? "Nothing watched yet. Search for any film above."
                    : "No favourites yet. Search for any film above, or heart one on its page."}
              </p>
            ) : (
              <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
                {pickerList.map((it) => (
                  <li key={`${it.item_type}-${it.item_id}`} className="min-w-0">
                    <Tile item={it} slot={slotOf(it)} onPick={() => handlePickItem(it)} />
                  </li>
                ))}
              </ul>
            )}

            {/* Anything not in your lists yet. Picking one favourites it,
                which marks it watched — so it is legal to display before
                it ever appears above. */}
            {q.length >= 2 && remote.length > 0 && (
              <section aria-labelledby="four-remote" className="mt-6 border-t border-line pt-4">
                <h3 id="four-remote" className={`${eyebrow} mb-3`}>
                  Not in your lists yet
                </h3>
                <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
                  {remote.map((it) => (
                    <li key={`r-${it.item_type}-${it.item_id}`} className="min-w-0">
                      <Tile item={it} slot={slotOf(it)} onPick={() => pickRemote(it)} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>

        {/* The way out, pinned to the bottom of the sheet. */}
        <div className="sticky -bottom-6 z-10 -mx-5 mt-6 flex flex-col gap-2 border-t border-line bg-overlay px-5 pb-6 pt-3 sm:flex-row sm:items-center sm:justify-end">
          {saveError && (
            <p role="alert" className="text-sm text-danger sm:mr-auto">
              {saveError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost min-h-11">
              Cancel
            </button>
            <button type="button" onClick={() => void save()} disabled={saving} aria-busy={saving || undefined} className="btn-primary h-12 sm:min-w-32 disabled:opacity-60">
              {saving && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
              Save your four
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

/**
 * A film to choose: its poster and its name, as a title card shows them. In
 * your four, it says so where you look — its number on the poster, ringed —
 * and a second tap takes it out.
 */
function Tile({ item, slot, onPick }: { item: PickableItem; slot: number; onPick: () => void }) {
  const chosen = slot >= 0;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={chosen}
      aria-label={chosen ? `${item.item_name} — number ${slot + 1} of your four. Tap to take it out.` : item.item_name}
      className="group flex w-full flex-col gap-1.5 text-left focus:outline-none"
    >
      <span
        className={`relative block overflow-hidden rounded-media bg-hover group-focus-visible:ring-2 group-focus-visible:ring-focus ${
          chosen ? "ring-2 ring-action ring-offset-2 ring-offset-overlay" : "ring-1 ring-inset ring-line-strong"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading="lazy" decoding="async" src={getPosterUrl(item.image_url ?? null)} alt="" className={`aspect-2/3 w-full object-cover transition-opacity ${chosen ? "opacity-70" : "group-hover:opacity-90"}`} />
        {chosen && (
          <span aria-hidden className="absolute left-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-action font-mono text-sm font-semibold text-on-action">
            {slot + 1}
          </span>
        )}
      </span>
      <span className={`truncate text-sm ${chosen ? "font-medium text-ink-0" : "text-ink-300"}`} title={item.item_name}>
        {item.item_name}
      </span>
      {chosen && <span className="-mt-1 text-xs font-medium text-accent">In your four · {slot + 1}</span>}
    </button>
  );
}
