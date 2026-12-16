"use client";

import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import { LoaderCircle, Mountain, Search, Sofa, Users, X } from "lucide-react";
import Sheet from "@components/ds/Sheet";
import TitlePicker, { type PickedTitle } from "@components/ds/TitlePicker";
import { getPosterUrl } from "@/utils/imageUrl";
import { personPath, titlePath } from "@/utils/urls";
import { fetchIdentitySlots, saveIdentitySlots, type IdentitySlot, type SlotKind } from "@/lib/db/identitySlots";
import ProfileSection from "@components/profile/v2/ProfileSection";

/**
 * Four people, a comfort watch, a hill to die on.
 *
 * Small, finite, editable identity surfaces are the cheapest durable reason
 * to keep a profile current, and taste is the strongest predictor of liking
 * a stranger (Launay & Dunbar 2015). Letterboxd's most-upvoted 2025 wish was
 * to extend the four favourites to people. So: three more slots, each with a
 * shape that forces a choice — four, one, one — beside the four films.
 */

type Pick = { itemId: string; itemType: "movie" | "tv" | "person"; itemName: string; imageUrl: string | null };

/**
 * `image_url` is stored as a full URL for every slot kind (the picker
 * resolves TMDB paths before saving), so this is `getPosterUrl` — which
 * passes absolute URLs through and still resolves a bare path from an
 * older row — with the person placeholder swapped in.
 */
function imageFor(it: { itemType: string; imageUrl: string | null }): string {
  if (!it.imageUrl) return it.itemType === "person" ? "/no-photo.svg" : getPosterUrl(null);
  return getPosterUrl(it.imageUrl, "w185");
}

function hrefFor(it: IdentitySlot | Pick): string {
  return it.itemType === "person" ? personPath(it.itemId, it.itemName) : titlePath(it.itemType, it.itemId, it.itemName);
}

const KIND_TITLE: Record<SlotKind, string> = { person: "Four people", comfort: "Comfort watch", hill: "Hill to die on" };

/**
 * Its own section, "Picks", under its own head (ProfileSection) — it used to
 * sit inside Favourites with no heading of its own, three more boxes nobody
 * could place. A visitor sees only the picks that were made.
 */
export default function IdentitySlots({ userId, isOwner, username, bare = false }: { userId: string; isOwner: boolean; username: string; /** In the profile's "More" fold, which already says "Picks". */ bare?: boolean }) {
  const { data, mutate } = useSWR(["identity-slots", userId], () => fetchIdentitySlots(userId));
  const [editing, setEditing] = useState<SlotKind | null>(null);

  if (!data) {
    // The three blocks' own shape while they load (the fold opened on them).
    return (
      <div aria-busy="true" aria-label="Loading picks" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} aria-hidden className="flex flex-col gap-3 rounded-card border border-line-strong bg-raised p-4 sm:p-5">
            <div className="h-4 w-28 rounded-full bg-hover" />
            <div className="flex gap-2">
              {Array.from({ length: i === 0 ? 4 : 1 }, (_, j) => (
                <div key={j} className={i === 0 ? "aspect-square w-1/4 rounded-full bg-hover" : "aspect-2/3 w-14 rounded-media bg-hover"} />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
  const empty = data.people.length === 0 && !data.comfort && !data.hill;
  if (empty && !isOwner) return bare ? <p className="text-sm text-ink-500">{username} hasn&apos;t made any picks yet.</p> : null;

  return (
    <ProfileSection
      id="picks-list"
      bare={bare}
      title={isOwner ? "Your picks" : `${username}'s picks`}
      description={
        isOwner
          ? "Four people you'd follow anywhere, the one you put on when you can't decide, and a hill you'll die on."
          : `Who ${username} would follow anywhere, what they put on when they can't decide, and a hill they'll die on.`
      }
    >
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* People */}
      <Block
        icon={<Users className="size-3.5" />}
        title="Four people"
        empty={data.people.length === 0}
        emptyText={isOwner ? "The actors and directors you would follow anywhere." : ""}
        isOwner={isOwner}
        onEdit={() => setEditing("person")}
      >
        <div className="flex gap-2">
          {data.people.map((p) => (
            <Link key={p.itemId} href={hrefFor(p)} className="w-1/4 min-w-0" title={p.itemName}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageFor(p)} alt="" loading="lazy" decoding="async" className="aspect-square w-full rounded-full bg-hover object-cover" />
              <p className="mt-1.5 truncate text-center text-xs text-ink-300">{p.itemName}</p>
            </Link>
          ))}
        </div>
      </Block>

      {/* Comfort watch */}
      <Block
        icon={<Sofa className="size-3.5" />}
        title="Comfort watch"
        empty={!data.comfort}
        emptyText={isOwner ? "The one you put on when you cannot decide." : ""}
        isOwner={isOwner}
        onEdit={() => setEditing("comfort")}
      >
        {data.comfort && (
          <Link href={hrefFor(data.comfort)} className="group flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageFor(data.comfort)} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-14 shrink-0 rounded-media bg-hover object-cover" />
            <span className="font-display text-lg leading-snug text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4">{data.comfort.itemName}</span>
          </Link>
        )}
      </Block>

      {/* Hill */}
      <Block
        icon={<Mountain className="size-3.5" />}
        title="Hill to die on"
        empty={!data.hill}
        emptyText={isOwner ? "One title, one sentence you will defend." : ""}
        isOwner={isOwner}
        onEdit={() => setEditing("hill")}
      >
        {data.hill && (
          <div className="flex items-start gap-3">
            <Link href={hrefFor(data.hill)} aria-hidden tabIndex={-1} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageFor(data.hill)} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-14 rounded-media bg-hover object-cover" />
            </Link>
            <div className="min-w-0">
              <Link href={hrefFor(data.hill)} className="font-display text-lg leading-snug text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
                {data.hill.itemName}
              </Link>
              {data.hill.line && <p className="mt-1 font-display text-base italic leading-snug text-ink-300">“{data.hill.line}”</p>}
            </div>
          </div>
        )}
      </Block>

      {editing && (
        <SlotEditor
          kind={editing}
          userId={userId}
          current={editing === "person" ? data.people : editing === "comfort" ? (data.comfort ? [data.comfort] : []) : data.hill ? [data.hill] : []}
          currentLine={data.hill?.line ?? ""}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await mutate();
          }}
        />
      )}
    </div>
    </ProfileSection>
  );
}

function Block({
  icon,
  title,
  empty,
  emptyText,
  isOwner,
  onEdit,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  empty: boolean;
  emptyText: string;
  isOwner: boolean;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  if (empty && !isOwner) return null;
  return (
    <div className="flex flex-col rounded-card border border-line-strong bg-raised p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-0">
          <span className="text-ink-500">{icon}</span> {title}
        </h3>
        {isOwner && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`${empty ? "Add" : "Edit"} ${title.toLowerCase()}`}
            className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0"
          >
            {empty ? "Add" : "Edit"}
          </button>
        )}
      </div>
      {empty ? <p className="text-sm leading-relaxed text-ink-500">{emptyText}</p> : children}
    </div>
  );
}

/**
 * One editor for the three kinds, in a sheet (ds/Sheet). A comfort watch and
 * a hill are a film or series, picked with ds/TitlePicker (your own library
 * first, then TMDB); the four people go through /api/search (multi), which
 * returns people alongside titles, keeping only the people.
 */
function SlotEditor({
  kind,
  userId,
  current,
  currentLine,
  onClose,
  onSaved,
}: {
  kind: SlotKind;
  userId: string;
  current: IdentitySlot[];
  currentLine: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const max = kind === "person" ? 4 : 1;
  const [picked, setPicked] = useState<Pick[]>(current.map((c) => ({ itemId: c.itemId, itemType: c.itemType, itemName: c.itemName, imageUrl: c.imageUrl })));
  const [line, setLine] = useState(currentLine);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const body = useRef<HTMLDivElement>(null);

  // Into the search, a frame late: the sheet notes what opened it first, so
  // focus goes back to that Add or Edit button when it closes.
  useEffect(() => {
    const frame = requestAnimationFrame(() => body.current?.querySelector<HTMLInputElement>("input")?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const add = (p: Pick) => {
    setPicked((prev) => {
      if (prev.some((x) => x.itemId === p.itemId && x.itemType === p.itemType)) return prev;
      return max === 1 ? [p] : [...prev, p].slice(0, max);
    });
  };

  const pickTitle = (t: PickedTitle) =>
    add({
      itemId: t.itemId,
      itemType: t.itemType,
      itemName: t.itemName,
      // Stored as a loadable URL whatever the kind, so readers never have to
      // know whether a path is a poster or a headshot.
      imageUrl: t.imageUrl ? getPosterUrl(t.imageUrl, "w342") : null,
    });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const message = await saveIdentitySlots(userId, kind, picked.map((p) => ({ ...p, line: kind === "hill" ? line : null })));
      if (message) {
        setFailed(true);
        return;
      }
      await onSaved();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const description =
    kind === "person"
      ? "The actors and directors you'd follow anywhere."
      : kind === "comfort"
        ? "The one you put on when you can't decide."
        : "One title, and the sentence you'll defend.";

  return (
    <Sheet open onClose={onClose} title={KIND_TITLE[kind]} description={description}>
      <div ref={body} className="grid gap-5">
        {picked.length > 0 && (
          <div className="grid gap-1.5">
            {kind === "person" && (
              <p className="font-mono text-xs uppercase tracking-wider text-ink-500">
                {picked.length} of {max}
              </p>
            )}
            <ul className="grid gap-1">
              {picked.map((p) => (
                <li key={`${p.itemType}:${p.itemId}`} className="flex min-h-12 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageFor(p)}
                    alt=""
                    className={p.itemType === "person" ? "size-10 shrink-0 rounded-full bg-hover object-cover" : "aspect-2/3 w-9 shrink-0 rounded-xs bg-hover object-cover"}
                  />
                  <span className={`min-w-0 flex-1 truncate text-ink-0 ${p.itemType === "person" ? "text-base" : "font-display text-lg"}`}>{p.itemName}</span>
                  <button
                    type="button"
                    onClick={() => setPicked((prev) => prev.filter((x) => x !== p))}
                    aria-label={`Take ${p.itemName} out`}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-ink-400 transition-colors hover:bg-hover hover:text-ink-0"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {picked.length < max &&
          (kind === "person" ? (
            <PersonPicker onPick={add} />
          ) : (
            <TitlePicker onPick={pickTitle} placeholder="A film or a series" autoFocus={false} />
          ))}

        {kind === "hill" && (
          <div className="grid gap-1.5">
            <label htmlFor="hill-line" className="text-sm font-medium text-ink-0">
              The sentence you&apos;ll defend
            </label>
            <input
              id="hill-line"
              value={line}
              onChange={(e) => setLine(e.target.value)}
              maxLength={140}
              placeholder="It's better than the book"
              className="min-h-11 w-full rounded-control bg-page px-3.5 py-2.5 font-display text-base italic text-ink-0 ring-1 ring-inset ring-line-input placeholder:not-italic placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            <p className="text-right font-mono text-xs tabular-nums text-ink-500">{line.length}/140</p>
          </div>
        )}

        {failed && (
          <p role="alert" className="text-sm text-danger">
            That didn&apos;t save. Try again.
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost min-h-11">
            Cancel
          </button>
          <button type="button" onClick={() => void save()} disabled={saving} aria-busy={saving || undefined} className="btn-primary h-12 disabled:opacity-60">
            {saving && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            Save
          </button>
        </div>
      </div>
    </Sheet>
  );
}

type PersonHit = { id: number; media_type?: string; name?: string; profile_path?: string | null; known_for_department?: string };

/** Pick an actor or a director by name: TMDB's multi search, people only. Drawn as ds/TitlePicker is. */
function PersonPicker({ onPick }: { onPick: (p: Pick) => void }) {
  const [query, setQuery] = useState("");
  /** The last answer, with the words it answered: shown only while they're still the words in the box. */
  const [found, setFound] = useState<{ query: string; hits: (Pick & { known?: string })[] } | null>(null);
  const q = query.trim();
  const searching = q.length >= 2 && found?.query !== q;
  const results = found?.query === q ? found.hits : [];

  useEffect(() => {
    if (q.length < 2) return;
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(`/api/search?query=${encodeURIComponent(q)}&media_type=multi`)
        .then((r) => (r.ok ? r.json() : null))
        .then((body) => {
          if (cancelled) return;
          const rows = (body?.results ?? body?.data?.results ?? []) as PersonHit[];
          setFound({
            query: q,
            hits: rows
              .filter((r) => r.media_type === "person")
              .slice(0, 10)
              .map((r) => ({
                itemId: String(r.id),
                itemType: "person" as const,
                itemName: r.name ?? "",
                // Stored as a loadable URL, as every slot's image is.
                imageUrl: r.profile_path ? getPosterUrl(r.profile_path, "w185") : null,
                known: r.known_for_department,
              })),
          });
        })
        .catch(() => !cancelled && setFound({ query: q, hits: [] }));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <div className="grid gap-3">
      <label className="relative block">
        <span className="sr-only">An actor or a director</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="An actor or a director"
          className="h-11 w-full rounded-control bg-raised pl-10 pr-10 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        {searching && <LoaderCircle className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-ink-500 motion-reduce:animate-none" aria-hidden />}
      </label>
      {q.length >= 2 && (
        <ul className="-mx-2 grid gap-0.5" aria-label="Matches">
          {results.map((r) => (
            <li key={r.itemId}>
              <button
                type="button"
                onClick={() => {
                  onPick(r);
                  setQuery("");
                }}
                className="flex w-full items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageFor(r)} alt="" loading="lazy" decoding="async" className="size-9 shrink-0 rounded-full bg-hover object-cover" />
                <span className="min-w-0">
                  <span className="block truncate text-base text-ink-0">{r.itemName}</span>
                  {r.known && <span className="block text-xs text-ink-500">{r.known}</span>}
                </span>
              </button>
            </li>
          ))}
          {!searching && results.length === 0 && <li className="px-2 py-3 text-sm text-ink-500">Nobody by that name.</li>}
        </ul>
      )}
    </div>
  );
}
