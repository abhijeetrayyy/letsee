"use client";

import { useContext, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import toast from "react-hot-toast";
import { ArrowRight, Heart, HeartOff, Plus } from "lucide-react";
import Link from "@components/ui/AppLink";
import EditTasteInFour, { type FourEditorHandle } from "@components/profile/EditTasteInFour";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchFavouriteKeys, fetchFavourites } from "@/lib/db/favourites";
import { favKey, listWords, sharedFavourites, topGenres, type Favourite } from "@/lib/profile/favourites";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import ProfileSection, { sectionAction } from "./ProfileSection";
import { slotNumber } from "./profileLogic";
import { useTitleFacts, yearLine } from "./titleFacts";

/**
 * What someone loves, as two sections that don't run into each other.
 *
 * They were one section under one "Favourites" heading — the four, then a rail
 * of everything hearted, then the identity cards — and the owner couldn't tell
 * which was which, or where to change each: "very messy… what is favourite,
 * what is the list of favourites, what is taste of four". Now:
 *
 *   **Your four** — four titles chosen to stand for you, large, in four
 *   slots; empty slots are visible to you as "Choose", and open the editor
 *   at that slot. A visitor sees only what was chosen.
 *
 *   **Favourites** — everything hearted, as a grid (one row on a desktop, two
 *   on a phone, then *See all*), with what it leans toward and, for a visitor,
 *   the ones you love too. **Manage** lets the owner take titles out here
 *   rather than visiting each page.
 *
 * The identity cards are their own section too (IdentitySlots, "Picks").
 */
type FourItem = { position: number; item_id: string; item_type: string; image_url: string | null; item_name: string };

/** Below this, "mostly drama" is three films talking, and filters split almost nothing. */
const ENOUGH = 8;
/** A row on a desktop; on a phone the CSS shows the first six — two rows of three. */
const FIRST = 8;
const chip = (on: boolean) =>
  `inline-flex h-8 items-center rounded-full px-3 text-sm font-medium transition-colors ${on ? "bg-action text-on-action" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"}`;

/* ── The four ─────────────────────────────────────────────────────────────── */

/**
 * The favourite four, as the band shows them (board Profile): numbered 01 to
 * 04 on the poster, the title, and what it is with its year under it. The
 * posters are simply there, at full strength: no fade on arrival, because a
 * page that isn't being painted (a background tab) holds a fade at its first
 * frame and shows four dark squares instead of the four films.
 * Your empty slots say "Choose" and open the editor at that slot; a visitor
 * sees only what was chosen, and can mark any of it for themselves.
 */
export function ProfileFour({ userId, isOwner, four }: { userId: string; isOwner: boolean; four: FourItem[] }) {
  const editor = useRef<FourEditorHandle>(null);
  const refOf = (it: FourItem) => ({ type: it.item_type === "tv" ? ("tv" as const) : ("movie" as const), id: String(it.item_id) });
  const facts = useTitleFacts(four.map(refOf));
  if (!isOwner && !four.length) return null;
  const slots = [0, 1, 2, 3].map((i) => four[i] ?? null);

  return (
    <section aria-labelledby="four-title" className="flex flex-col gap-2.5 sm:gap-3.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="four-title" className="font-mono text-xs font-normal uppercase tracking-wider text-ink-400">
          Favourite four
        </h2>
        {isOwner && <span className="text-sm text-ink-500 max-sm:hidden">How people know you, before anything else</span>}
        {isOwner && (
          <span className="ml-auto">
            <EditTasteInFour
              currentItems={four}
              profileId={userId}
              handle={editor}
              triggerLabel={four.length ? "Change your four" : "Choose your four"}
              triggerClassName="inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </span>
        )}
      </div>
      <ol className="grid grid-cols-4 gap-2 sm:gap-4.5">
        {slots.map((it, i) =>
          it ? (
            <li key={`${it.item_type}:${it.item_id}`} className="relative min-w-0">
              <Link href={titlePath(it.item_type, it.item_id, it.item_name)} className="group flex flex-col gap-1.5 sm:gap-3">
                <span className="relative block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getPosterUrl(it.image_url, "w342")}
                    alt=""
                    // The largest pictures above the fold: never lazy.
                    loading="eager"
                    decoding="async"
                    className="aspect-2/3 w-full rounded-control bg-hover object-cover shadow-2xl"
                  />
                  <span aria-hidden className="absolute left-2.5 top-2.5 rounded-full bg-page/85 px-2 py-0.5 font-mono text-xs tracking-wider text-ink-0 max-sm:hidden">
                    {slotNumber(i)}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-xs leading-snug text-ink-400 sm:line-clamp-1 sm:text-base sm:font-semibold sm:text-ink-0">
                    <span className="sr-only">{`Number ${i + 1}: `}</span>
                    {it.item_name}
                  </span>
                  <span className="block text-sm text-ink-500 max-sm:hidden">{yearLine(refOf(it), facts)}</span>
                </span>
              </Link>
              {/* On someone else's four: mark it for yourself, right here. */}
              {!isOwner && (
                <QuickMarkButton
                  title={{ itemId: String(it.item_id), itemType: it.item_type === "tv" ? "tv" : "movie", itemName: it.item_name, imageUrl: it.image_url }}
                  className="absolute right-1.5 top-1.5"
                />
              )}
            </li>
          ) : isOwner ? (
            <li key={`empty-${i}`} className="min-w-0">
              <button
                type="button"
                onClick={() => editor.current?.open(i)}
                aria-label={`Number ${i + 1} is empty. Choose a film or series for it.`}
                className="relative flex aspect-2/3 w-full flex-col items-center justify-center gap-1.5 rounded-control border-2 border-dashed border-line-input text-ink-400 transition-colors hover:border-ink-400 hover:text-ink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span aria-hidden className="absolute left-1.5 top-1.5 font-mono text-xs tracking-wider sm:left-2.5 sm:top-2.5">
                  {slotNumber(i)}
                </span>
                <Plus className="size-5" aria-hidden />
                <span className="text-xs font-medium sm:text-sm">Choose</span>
              </button>
            </li>
          ) : null,
        )}
      </ol>
    </section>
  );
}

/* ── Favourites ───────────────────────────────────────────────────────────── */

export default function ProfileFavourites({
  userId,
  username,
  isOwner,
  viewerId,
  four,
  bare = false,
}: {
  userId: string;
  username: string;
  isOwner: boolean;
  viewerId: string | null;
  four: FourItem[];
  /** In the profile's "More" fold, which already says "Favourites". */
  bare?: boolean;
}) {
  const router = useRouter();
  const visitor = !!viewerId && !isOwner;
  // Keyed on the viewer too: what RLS returns depends on who is asking.
  const { data: favourites, error, mutate } = useSWR(["favourites", userId, viewerId], () => fetchFavourites(userId), { revalidateOnFocus: false });
  const { data: mine } = useSWR(visitor ? ["favourite-keys", viewerId] : null, () => fetchFavouriteKeys(viewerId!), { revalidateOnFocus: false });
  const { togglePreference } = useContext(UserPrefrenceContext);
  const { refresh } = useMediaInteraction();
  const [kind, setKind] = useState<"all" | "movie" | "tv">("all");
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);

  const all = useMemo(() => favourites ?? [], [favourites]);
  const films = all.filter((f) => f.itemType === "movie").length;
  const series = all.length - films;
  const leans = useMemo(() => (all.length >= ENOUGH ? topGenres(all) : []), [all]);
  const shared = useMemo(() => (mine ? sharedFavourites(all, mine) : []), [all, mine]);
  const sharedKeys = useMemo(() => new Set(shared.map(favKey)), [shared]);
  const inFour = useMemo(() => new Set(four.map((f) => `${f.item_type}:${f.item_id}`)), [four]);
  const filtered = all.filter((f) => kind === "all" || f.itemType === kind);
  const shown = open || managing ? filtered : filtered.slice(0, FIRST);

  if (!isOwner && (error || (favourites && !all.length))) return null;

  /** Out of favourites, from here: optimistic, with the four refreshed if it was one of them. */
  const remove = async (f: Favourite) => {
    const key = favKey(f);
    void mutate((cur) => (cur ?? []).filter((x) => favKey(x) !== key), { revalidate: false });
    const result = await togglePreference({
      funcType: "favorite",
      itemId: Number(f.itemId),
      name: f.itemName,
      mediaType: f.itemType,
      imgUrl: f.imageUrl ?? undefined,
      adult: false,
      genres: f.genres,
      currentState: true,
    }).catch(() => ({ ok: false, message: "That didn't save. Check your connection." }));
    if (!result.ok) {
      toast.error(result.message ?? "That didn't save. Check your connection.");
      void mutate();
      return;
    }
    void refresh();
    // Leaving favourites also leaves the four (the route clears it there).
    if (inFour.has(key)) router.refresh();
  };

  const counts = [films ? `${films} ${films === 1 ? "film" : "films"}` : null, series ? `${series} series` : null].filter(Boolean).join(", ");
  const description = all.length
    ? `${isOwner ? "Everything you've hearted" : `Everything ${username} has hearted`}: ${counts}${leans.length ? `, mostly ${listWords(leans)}` : ""}.`
    : isOwner
      ? "Heart a film or series on its page and it joins this list."
      : null;

  return (
    <ProfileSection
      id="favourites-list"
      bare={bare}
      title="Favourites"
      count={all.length}
      description={description}
      action={
        isOwner && all.length > 0 ? (
          <button type="button" aria-pressed={managing} onClick={() => setManaging((m) => !m)} className={sectionAction}>
            {managing ? "Done" : "Manage"}
          </button>
        ) : null
      }
    >
      {shared.length > 0 && (
        <p className="mb-4 flex items-start gap-2 text-sm leading-relaxed text-ink-300">
          <Heart className="mt-0.5 size-4 shrink-0 fill-accent text-accent" aria-hidden />
          <span>
            You both love{" "}
            {shared.slice(0, 2).map((f, i) => (
              <span key={favKey(f)}>
                {i > 0 && (shared.length > 2 ? ", " : " and ")}
                <Link href={titlePath(f.itemType, f.itemId, f.itemName)} className="font-display text-base text-ink-0 hover:underline">
                  {f.itemName}
                </Link>
              </span>
            ))}
            {shared.length > 2 && ` and ${shared.length - 2} more`}.
          </span>
        </p>
      )}

      {managing && <p className="mb-4 text-sm text-ink-400">Tap the heart on a poster to take it out of your favourites.</p>}

      {!favourites && !error ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="aspect-2/3 rounded-media bg-raised" />
          ))}
        </ul>
      ) : all.length > 0 ? (
        <>
          {films > 0 && series > 0 && all.length >= ENOUGH && (
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Show">
              {(["all", "movie", "tv"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>
                  {k === "all" ? "All" : k === "movie" ? `Films ${films}` : `Series ${series}`}
                </button>
              ))}
            </div>
          )}
          <ul
            className={`grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-8 ${open || managing ? "" : "max-sm:[&>li:nth-child(n+7)]:hidden"}`}
          >
            {shown.map((f) => (
              <Poster key={favKey(f)} favourite={f} shared={sharedKeys.has(favKey(f))} managing={managing} quick={visitor} onRemove={() => void remove(f)} />
            ))}
          </ul>
          {!managing && filtered.length > FIRST && (
            <button type="button" onClick={() => setOpen((o) => !o)} className={`${sectionAction} mt-5`}>
              {open ? "Show fewer" : `See all ${filtered.length}`}
              {!open && <ArrowRight className="size-4" aria-hidden />}
            </button>
          )}
        </>
      ) : null}
    </ProfileSection>
  );
}

function Poster({ favourite: f, shared, managing, quick, onRemove }: { favourite: Favourite; shared: boolean; managing: boolean; quick: boolean; onRemove: () => void }) {
  return (
    <li className="relative min-w-0">
      <Link href={titlePath(f.itemType, f.itemId, f.itemName)} className="group block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getPosterUrl(f.imageUrl, "w185")}
          alt=""
          loading="lazy"
          decoding="async"
          className={`aspect-2/3 w-full rounded-media bg-hover object-cover transition-opacity group-hover:opacity-90 ${shared ? "ring-2 ring-accent" : "ring-1 ring-inset ring-line-strong"} ${managing ? "opacity-80" : ""}`}
        />
        <span className="mt-1.5 block truncate text-xs text-ink-400 group-hover:text-ink-0">{f.itemName}</span>
      </Link>
      {/* A visitor marks it for themselves from here (ds/QuickMarks); the
          button already shows a heart when they love it too. */}
      {quick && !managing ? (
        <QuickMarkButton title={{ itemId: f.itemId, itemType: f.itemType, itemName: f.itemName, imageUrl: f.imageUrl }} className="absolute right-1.5 top-1.5" />
      ) : shared && !managing ? (
        <span className="pointer-events-none absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-page/85">
          <Heart className="size-3.5 fill-accent text-accent" aria-hidden />
          <span className="sr-only">You love it too</span>
        </span>
      ) : null}
      {managing && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Take ${f.itemName} out of your favourites`}
          className="absolute right-1.5 top-1.5 flex size-9 items-center justify-center rounded-full bg-page/90 text-danger shadow ring-1 ring-inset ring-line-strong transition-colors hover:bg-danger/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <HeartOff className="size-4" aria-hidden />
        </button>
      )}
    </li>
  );
}
