"use client";

import { useContext, useMemo, useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { ArrowDownUp, ChevronLeft, Clock, LoaderCircle, MessageCircle, Plus, Search, Send, Shuffle, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import MarkSheet from "@components/ds/MarkSheet";
import TitlePicker, { type PickedTitle } from "@components/ds/TitlePicker";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import LikeButton from "@components/reactions/LikeButton";
import ListPeople from "@components/profile/ListPeople";
import KeepSet from "@components/sets/KeepSet";
import SetProgress from "@components/sets/SetProgress";
import { useKeptSet } from "@components/sets/useKeptSet";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { markToast } from "@components/ds/markToast";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { listPath, titlePath } from "@/utils/urls";
import { createListLink } from "@/lib/db/shareLinks";
import { fetchFavourites } from "@/lib/db/favourites";
import { passLinkUrl } from "@/lib/people/invite";
import { offerLink } from "@components/ds/offerLink";
import { canReadMarks, filterLabels, groupsOf, markLabel, unseenLine, type FilterKey, type Keeper, type Mark } from "@components/profile/listMarks";
import { andList } from "@components/profile/v2/profileLogic";
import { refKey, useTitleFacts } from "@components/profile/v2/titleFacts";
import { formatRuntime } from "@/utils/title/logo";

/**
 * A list (board List): who keeps it, each keeper's seen marks on every title,
 * the note whoever added a title left on it, "Decide from this list", adding
 * a film, filters by who's seen what, and a sort.
 *
 * Read in the browser under the viewer's own RLS (050 decides who may see a
 * list and its items; `user_list_collaborators` is readable by anyone who can
 * see the list). Each keeper's marks come from their own library, and only
 * where their profile lets you see it (`watched_items`, `user_media_status`
 * under `profile_visible_to_viewer`); a mark you may not see says nothing
 * rather than "not yet". Adding and removing go through
 * `/api/user-lists/[id]/items`, which checks who may edit.
 */
type Item = {
  id: number;
  item_id: string;
  item_type: string;
  item_name: string;
  image_url: string | null;
  position: number;
  created_at: string;
  added_by: string | null;
  /** Why it's on the list, in a keeper's words (113). */
  note: string | null;
};

type Person = Keeper & { visibility: string };
type Sort = "list" | "recent" | "short" | "new" | "name";
/** The board's three, and A to Z. "Order added" again turns it round: the latest first. */
const SORTS: { key: Sort; label: string }[] = [
  { key: "list", label: "Order added" },
  { key: "short", label: "Shortest first" },
  { key: "new", label: "Newest first" },
  { key: "name", label: "A to Z" },
];
/** Below this a list is read, not searched. */
const SEARCH_FROM = 24;

const asPerson = (u: { id?: string | null; username?: string | null; avatar_url?: string | null; visibility?: string | null } | null | undefined): Person | null =>
  u?.id && u.username ? { id: u.id, username: u.username, avatarUrl: u.avatar_url ?? null, visibility: String(u.visibility ?? "public") } : null;

async function fetchList(listId: number, me: string | null) {
  const { data: list } = await supabase.from("user_lists").select("id, user_id, name, description, visibility, created_at, updated_at").eq("id", listId).maybeSingle();
  if (!list) return null;
  const [{ data: items }, { data: ownerRow }, { data: collabRows }] = await Promise.all([
    supabase.from("user_list_items").select("id, item_id, item_type, item_name, image_url, position, created_at, added_by, note").eq("list_id", listId).order("position", { ascending: true }).limit(1000),
    supabase.from("users").select("id, username, avatar_url, visibility").eq("id", list.user_id).maybeSingle(),
    supabase.from("user_list_collaborators").select("user_id, users:user_id(id, username, avatar_url, visibility)").eq("list_id", listId),
  ]);
  const owner = asPerson(ownerRow);
  const collaborators = (collabRows ?? []).flatMap((c) => {
    const p = asPerson((Array.isArray(c.users) ? c.users[0] : c.users) as Parameters<typeof asPerson>[0]);
    return p ? [p] : [];
  });
  const keepers = [...(owner ? [owner] : []), ...collaborators];
  const known = new Map(keepers.map((k) => [k.id, { username: k.username, avatarUrl: k.avatarUrl }]));
  const strangers = [...new Set((items ?? []).map((i) => i.added_by).filter((id): id is string => !!id && !known.has(id)))];
  if (strangers.length) {
    const { data: adders } = await supabase.from("users").select("id, username, avatar_url").in("id", strangers);
    for (const a of adders ?? []) if (a.username) known.set(a.id as string, { username: a.username as string, avatarUrl: (a.avatar_url as string | null) ?? null });
  }
  return {
    list,
    items: (items ?? []) as Item[],
    owner,
    collaborators,
    keepers,
    isOwner: me === list.user_id,
    canEdit: me === list.user_id || collaborators.some((c) => c.id === me),
    people: known,
  };
}

/**
 * The other keepers' marks, in a few reads whatever the list's length: who
 * you follow (for a followers-only keeper), then their watched titles and
 * what they're part-way through, among this list's titles.
 */
async function fetchMarks(me: string | null, others: Person[], itemIds: string[]): Promise<Map<string, Record<string, Mark>>> {
  const out = new Map<string, Record<string, Mark>>();
  if (!others.length || !itemIds.length) return out;
  const gated = others.filter((o) => String(o.visibility).toLowerCase() === "followers").map((o) => o.id);
  const follows = new Set<string>();
  if (me && gated.length) {
    const { data } = await supabase.from("user_connections").select("followed_id").eq("follower_id", me).in("followed_id", gated);
    for (const r of data ?? []) follows.add(r.followed_id as string);
  }
  const readable = others.filter((o) => canReadMarks(o, me, follows)).map((o) => o.id);
  const seen = new Set<string>();
  const watching = new Set<string>();
  const ids = [...new Set(itemIds)];
  if (readable.length) {
    for (let i = 0; i < ids.length; i += 150) {
      const chunk = ids.slice(i, i + 150);
      const [{ data: w }, { data: s }] = await Promise.all([
        supabase.from("watched_items").select("user_id, item_id, item_type").in("user_id", readable).in("item_id", chunk),
        supabase.from("user_media_status").select("user_id, item_id, item_type, status").in("user_id", readable).in("item_id", chunk).in("status", ["watched", "watching"]),
      ]);
      for (const r of w ?? []) seen.add(`${r.user_id}|${r.item_type}:${r.item_id}`);
      for (const r of s ?? []) (r.status === "watched" ? seen : watching).add(`${r.user_id}|${r.item_type}:${r.item_id}`);
    }
  }
  return new Map(
    ids.flatMap((id) =>
      ["movie", "tv"].map((type) => {
        const key = `${type}:${id}`;
        const marks: Record<string, Mark> = {};
        for (const o of others) marks[o.id] = !readable.includes(o.id) ? "unknown" : seen.has(`${o.id}|${key}`) ? "seen" : watching.has(`${o.id}|${key}`) ? "watching" : "no";
        return [key, marks] as const;
      }),
    ),
  );
}

export default function ListDetail({ listId }: { listId: number }) {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const { data, isLoading, error, mutate } = useSWR(status === "loading" ? null : ["list", listId, me], () => fetchList(listId, me), { revalidateOnFocus: false });

  if (isLoading || status === "loading") {
    return (
      <div className="w-full" aria-hidden>
        <div data-theme="dark" className="bg-page">
          <div className="mx-auto max-w-app space-y-4 px-gutter pb-12 pt-10">
            <div className="h-4 w-24 rounded bg-raised" />
            <div className="h-12 w-2/3 rounded bg-raised" />
            <div className="h-4 w-1/3 rounded bg-raised" />
          </div>
        </div>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="mx-auto w-full max-w-read px-4 py-24 text-center">
        <p className="font-display text-2xl text-ink-0">This list didn&apos;t load.</p>
        <p className="mt-2 text-sm text-ink-500">Check your connection, then try again.</p>
        <button type="button" onClick={() => void mutate()} className="btn-secondary mt-6 min-h-11">
          Try again
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto w-full max-w-read px-4 py-24 text-center">
        <p className="font-display text-2xl text-ink-0">This list is private, or it isn’t here any more.</p>
        <Link href="/app/lists" className="btn-secondary mt-6 min-h-11">
          Other lists
        </Link>
      </div>
    );
  }

  return <ListBody data={data} me={me} myName={user?.username ?? null} refresh={() => void mutate()} />;
}

export type ListData = NonNullable<Awaited<ReturnType<typeof fetchList>>>;

function shortDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = (Date.now() - d.getTime()) / 864e5;
  return d.toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", ...(days < 7 ? { weekday: "short" as const } : {}) });
}

/** The list itself, given its data. */
export function ListBody({ data, me, myName, refresh }: { data: ListData; me: string | null; myName: string | null; refresh: () => void }) {
  const { user } = useAuth();
  const { getStatus, hasFavorite, refreshPreferences } = useContext(UserPrefrenceContext);
  const [savingAll, setSavingAll] = useState(false);
  const { list, items, owner, collaborators, keepers, canEdit, isOwner, people } = data;
  const listSet = { kind: "list" as const, refId: String(list.id), role: null };
  const { kept: keptHere } = useKeptSet(listSet, list.name, items[0]?.image_url ?? null);
  const setItems = items.map((i) => ({ id: String(i.item_id), type: (i.item_type === "tv" ? "tv" : "movie") as "movie" | "tv" }));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("list");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const others = useMemo(() => keepers.filter((k) => k.id !== me), [keepers, me]);
  const iKeep = !!me && keepers.some((k) => k.id === me);
  const itemIds = useMemo(() => items.map((i) => String(i.item_id)), [items]);
  const { data: theirMarks } = useSWR(others.length && items.length ? ["list-marks", list.id, me, others.map((o) => o.id).join(","), items.length] : null, () => fetchMarks(me, others, itemIds), { revalidateOnFocus: false });

  /** Every keeper's mark on a title: yours live from your library, theirs as read. */
  const marksFor = (i: Item): Record<string, Mark> => {
    const type = i.item_type === "tv" ? "tv" : "movie";
    const out: Record<string, Mark> = { ...(theirMarks?.get(`${type}:${i.item_id}`) ?? {}) };
    if (iKeep && me) {
      const s = getStatus(i.item_id, type);
      out[me] = s === "watched" ? "seen" : s === "watching" ? "watching" : "no";
    }
    for (const o of others) if (!out[o.id]) out[o.id] = "unknown";
    return out;
  };
  const marksReady = !others.length || !!theirMarks;
  const grouped = items.map((i) => ({ item: i, marks: marksFor(i), groups: groupsOf(marksFor(i), keepers, me) }));
  const filters = filterLabels(keepers, me).map((f) => ({ ...f, count: grouped.filter((g) => g.groups.has(f.key)).length }));
  const noneCount = filters.find((f) => f.key === "none")?.count ?? 0;

  const q = query.trim().toLowerCase();
  const kept = grouped.filter((g) => (filter === "all" || g.groups.has(filter)) && (!q || g.item.item_name.toLowerCase().includes(q)));
  const facts = useTitleFacts(items.map((i) => ({ type: i.item_type === "tv" ? ("tv" as const) : ("movie" as const), id: String(i.item_id) })));
  const factsOf = (i: Item) => facts?.get(refKey({ type: i.item_type === "tv" ? "tv" : "movie", id: String(i.item_id) }));
  // A length or a year nobody knows goes last, never first.
  const shown =
    sort === "recent"
      ? [...kept].sort((a, b) => b.item.created_at.localeCompare(a.item.created_at))
      : sort === "name"
        ? [...kept].sort((a, b) => a.item.item_name.localeCompare(b.item.item_name))
        : sort === "short"
          ? [...kept].sort((a, b) => (factsOf(a.item)?.runtime ?? Infinity) - (factsOf(b.item)?.runtime ?? Infinity) || 0)
          : sort === "new"
            ? [...kept].sort((a, b) => (factsOf(b.item)?.year ?? 0) - (factsOf(a.item)?.year ?? 0))
            : kept;
  const numberOf = new Map(items.map((i, n) => [i.id, n + 1]));

  // A public list shares its own address. A private or followers-only list,
  // shared by its owner, shares a link that opens it for anyone for thirty
  // days (migration 109) — its address alone would show them nothing.
  const share = async () => {
    let url = `${window.location.origin}${listPath(list.id, list.name)}`;
    if (isOwner && list.visibility !== "public") {
      const { token, error } = await createListLink(list.id);
      if (!token) {
        toast.error(error ?? "Couldn't make the link.");
        return;
      }
      url = passLinkUrl(token);
    }
    await offerLink({ title: list.name, url }, isOwner && list.visibility !== "public" ? "Link copied. It opens the list for anyone, for 30 days." : "Link copied");
  };

  /** `note`: put back with the entry when Undo restores one (113). */
  const add = async (t: PickedTitle, note?: string | null) => {
    const res = await fetch(`/api/user-lists/${list.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ itemId: t.itemId, itemType: t.itemType, name: t.itemName, imgUrl: t.imageUrl ?? undefined, adult: false }),
    }).catch(() => null);
    if (!res?.ok) {
      toast.error(res?.status === 409 ? "That's already on the list." : "Couldn't add that.");
      return false;
    }
    if (note) {
      await supabase.from("user_list_items").update({ note }).eq("list_id", list.id).eq("item_id", t.itemId).eq("item_type", t.itemType);
    }
    toast.success(`Added ${t.itemName}`);
    refresh();
    return true;
  };

  const remove = async (item: Item) => {
    const res = await fetch(`/api/user-lists/${list.id}/items?itemId=${encodeURIComponent(item.item_id)}`, { method: "DELETE", credentials: "include" }).catch(() => null);
    if (!res?.ok) {
      toast.error("Couldn't remove that.");
      return;
    }
    refresh();
    toast(
      (t) => (
        <span className="flex items-center gap-3">
          Removed {item.item_name}
          <button
            type="button"
            className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
            onClick={() => {
              toast.dismiss(t.id);
              void add({ itemId: item.item_id, itemType: item.item_type === "tv" ? "tv" : "movie", itemName: item.item_name, imageUrl: item.image_url, year: null }, item.note);
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 6000 },
    );
  };

  /**
   * "Save all to Watch later" (docs/IDEAS_2026-10.md §3.4): someone sent a list
   * of twelve — one tap instead of twelve. Only what you haven't marked or
   * favourited, so nothing you've seen is moved; one request (the bulk route);
   * Undo takes back exactly those.
   */
  const unmarked = items
    .filter((i) => !getStatus(i.item_id, i.item_type === "tv" ? "tv" : "movie") && !hasFavorite(i.item_id, i.item_type))
    .slice(0, 200);
  const bulk = (entries: Record<string, unknown>[]) =>
    fetch("/api/quick-add/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ entries }) }).then(
      (r) => r.ok,
      () => false,
    );
  const saveAll = async () => {
    if (savingAll || !unmarked.length) return;
    const picked = unmarked.map((i) => ({ itemId: i.item_id, itemType: i.item_type === "tv" ? "tv" : "movie", name: i.item_name, imgUrl: i.image_url ? getPosterUrl(i.image_url, "w342") : null }));
    setSavingAll(true);
    const ok = await bulk(picked.map((p) => ({ ...p, status: "watchlist" })));
    await refreshPreferences();
    setSavingAll(false);
    if (!ok) {
      toast.error("That didn't save. Check your connection and try again.");
      return;
    }
    markToast({
      text: `Saved ${picked.length} to Watch later`,
      hint: "They're in Later, on your profile.",
      undo: async () => {
        if (!(await bulk(picked.map((p) => ({ ...p, remove: true }))))) toast.error("Couldn't undo that.");
        await refreshPreferences();
      },
    });
  };

  const changeVisibility = async (next: string) => {
    const before = list.visibility;
    const res = await fetch(`/api/user-lists/${list.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ visibility: next }) }).catch(() => null);
    if (!res?.ok) {
      toast.error("That didn't save. Try again.");
      return;
    }
    refresh();
    toast(
      (t) => (
        <span className="flex items-center gap-3">
          Saved
          <button
            type="button"
            className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
            onClick={async () => {
              toast.dismiss(t.id);
              await fetch(`/api/user-lists/${list.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ visibility: before }) }).catch(() => null);
              refresh();
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 6000 },
    );
  };

  const leave = async () => {
    const res = await fetch(`/api/user-lists/${list.id}/collaborators`, { method: "DELETE", credentials: "include" }).catch(() => null);
    if (!res?.ok) {
      toast.error("Couldn't take you off the list. Try again.");
      return;
    }
    setLeaving(false);
    toast(`You've left ${list.name}. ${owner?.username ?? "Its owner"} can add you back.`);
    refresh();
  };

  const saveAllButton = (where: "hero" | "end") =>
    user && unmarked.length > 0 ? (
      <button
        type="button"
        onClick={() => void saveAll()}
        disabled={savingAll}
        className={`inline-flex items-center gap-2 rounded-full font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover disabled:opacity-60 ${where === "hero" ? "h-12 bg-raised/60 px-4.5 text-base" : "h-10 px-4 text-sm"}`}
      >
        {savingAll ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Clock className="size-4" aria-hidden />}
        Save {unmarked.length === items.length ? "all" : unmarked.length} to Watch later
      </button>
    ) : null;

  const keeperNames = keepers.map((k) => (k.id === me ? "you" : k.username));
  const latest = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const lastAdd = latest[0];
  const lastBy = lastAdd?.added_by ? (lastAdd.added_by === me ? "You" : people.get(lastAdd.added_by)?.username ?? null) : null;
  const onlyOther = iKeep && others.length === 1 ? others[0] : null;
  const back = iKeep && myName ? { href: `/app/profile/${encodeURIComponent(myName)}#lists`, label: "Your lists" } : { href: "/app/lists", label: "Lists" };
  const decideNote = marksReady ? unseenLine(noneCount, items.length, keepers.length, iKeep) : null;
  const reachLine =
    list.visibility === "public"
      ? `Anyone with the link can look. ${andList(keepers.map((k) => (k.id === me ? "You" : k.username)))} can add, note and remove.`
      : list.visibility === "followers"
        ? `People who follow ${owner?.id === me ? "you" : owner?.username ?? "its owner"} can look, but not change anything. ${andList(keepers.map((k) => (k.id === me ? "You" : k.username)))} can add, note and remove.`
        : `Only ${andList(keeperNames)} can see it.`;

  return (
    <div className="flex w-full flex-col pb-16">
      <header data-theme="dark" data-film-top className="overflow-hidden bg-page text-ink-0">
        <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-gutter pb-8 pt-2 sm:pb-16 sm:pt-7 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-3.5">
            {/* On a phone, signed in, the bar above already leads back. */}
            <Link href={back.href} className={`-ml-1 inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-400 hover:text-ink-0 ${me ? "max-md:hidden" : ""}`}>
              <ChevronLeft className="size-4" aria-hidden />
              {back.label}
            </Link>
            <p className="font-mono text-xs uppercase tracking-wider text-ink-400">
              {keepers.length > 1 ? "Shared list" : "List"} · {items.length} {items.length === 1 ? "title" : "titles"}
            </p>
            <h1 className="break-words text-4xl leading-tight text-ink-0 sm:text-6xl sm:leading-none">{list.name}</h1>
            {list.description && <p className="max-w-prose text-pretty text-base leading-relaxed text-ink-400 sm:text-lg sm:leading-relaxed">{list.description}</p>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <Faces people={keepers} size={36} max={4} />
              <span className="text-sm font-medium text-ink-0">
                {isOwner && keepers.length === 1 ? (
                  "Yours"
                ) : (
                  <>
                    Made by{" "}
                    {keepers.map((k, n) => (
                      <span key={k.id}>
                        {n > 0 && (n === keepers.length - 1 ? " and " : ", ")}
                        {k.id === me ? (
                          "you"
                        ) : (
                          <Link href={`/app/profile/${encodeURIComponent(k.username)}`} className="underline decoration-line-input underline-offset-4 hover:decoration-ink-0">
                            {k.username}
                          </Link>
                        )}
                      </span>
                    ))}
                  </>
                )}
              </span>
              <span className="text-sm text-ink-500">
                Started {shortDay(list.created_at as string)}
                {lastAdd && lastBy ? ` · ${lastBy} added ${lastAdd.item_name} ${shortDay(lastAdd.created_at)}` : ""}
              </span>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-2">
              {items.length > 1 && (
                <Link href="/app/tonight" className="inline-flex h-12 items-center gap-2 rounded-full bg-action px-5 text-base font-semibold text-on-action transition-colors hover:bg-action-hover">
                  <Shuffle className="size-4" aria-hidden />
                  Decide from this list
                </Link>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setAdding((a) => !a)}
                  aria-expanded={adding}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-raised/60 px-4.5 text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover"
                >
                  <Plus className="size-4" aria-hidden />
                  Add a film
                </button>
              )}
              {/* Someone else's list: the one tap that makes it yours. A keeper has it at the end of the list. */}
              {!canEdit && saveAllButton("hero")}
              <button type="button" onClick={() => void share()} className="inline-flex h-12 items-center gap-2 rounded-full px-4.5 text-base font-medium text-ink-0 transition-colors hover:bg-hover">
                <Send className="size-4" aria-hidden />
                Pass the list
              </button>
            </div>
            {decideNote && <p className="text-sm text-ink-500">{decideNote}</p>}
          </div>
          {items.length > 0 && <PosterFan posters={items.slice(0, 5).map((i) => i.image_url)} />}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-gutter pt-6 sm:pt-8">
        {canEdit && adding && <AddPanel listName={list.name} onList={new Set(items.map((i) => `${i.item_type}:${i.item_id}`))} others={others} me={me} onAdd={(t) => add(t)} onClose={() => setAdding(false)} />}

        {items.length > 1 && (
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {marksReady && filters.length > 1 && (
              <div role="group" aria-label="Show" className="no-scrollbar -mx-gutter flex gap-2 overflow-x-auto px-gutter">
                {filters.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    onClick={() => setFilter(f.key)}
                    className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors sm:h-10 ${
                      filter === f.key ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
                    }`}
                  >
                    {f.label}
                    <span className="font-mono text-xs tabular-nums opacity-70">{f.count}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex min-w-0 items-center gap-2.5 xl:ml-auto">
              <span id="list-sort-label" className="inline-flex shrink-0 items-center gap-1.5 text-sm text-ink-400 max-sm:sr-only">
                <ArrowDownUp className="size-4" aria-hidden />
                Sort
              </span>
              <div role="group" aria-labelledby="list-sort-label" className="no-scrollbar flex min-w-0 gap-1 overflow-x-auto rounded-full bg-hover p-1">
                {SORTS.map((o) => {
                  const turned = o.key === "list" && sort === "recent";
                  const on = sort === o.key || turned;
                  return (
                    <button
                      key={o.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSort(o.key === "list" && sort === "list" ? "recent" : o.key)}
                      title={o.key === "list" && on ? "Tap again to turn it round" : undefined}
                      className={`inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-sm transition-colors sm:h-9 ${on ? "bg-raised font-semibold text-ink-0 shadow-sm" : "font-medium text-ink-400 hover:text-ink-0"}`}
                    >
                      {turned ? "Latest added" : o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {items.length > SEARCH_FROM && (
          <label className="relative block max-w-sheet">
            <span className="sr-only">Search this list</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${items.length} titles`}
              className="h-11 w-full rounded-full bg-raised pl-9 pr-3 text-sm text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
          </label>
        )}

        {items.length === 0 ? (
          <div className="rounded-card border border-dashed border-line-strong px-5 py-8 text-center">
            <p className="font-display text-xl text-ink-0">Nothing on it yet.</p>
            <p className="mt-1 text-sm text-ink-500">{canEdit ? "Add the first title, or invite someone to add with you." : "Its keepers haven't added anything yet."}</p>
            {canEdit && (
              <button type="button" onClick={() => setAdding(true)} className="btn-primary mt-5 min-h-11">
                <Plus className="size-4" aria-hidden />
                Add a film
              </button>
            )}
          </div>
        ) : shown.length === 0 ? (
          <p className="rounded-card border border-dashed border-line-strong px-5 py-8 text-center text-sm text-ink-400">Nothing here right now. Try another filter.</p>
        ) : (
          <ol className="grid gap-4 lg:grid-cols-2">
            {shown.map(({ item, marks }) => {
              const type = item.item_type === "tv" ? "tv" : "movie";
              const adder = item.added_by ? people.get(item.added_by) ?? null : null;
              const adderName = item.added_by === me ? "You" : adder?.username ?? null;
              const n = numberOf.get(item.id) ?? 0;
              return (
                <li key={item.id} className="min-w-0">
                  <article className="group relative flex h-full gap-3.5 rounded-card border border-line bg-raised p-3.5 sm:gap-4.5 sm:p-4.5">
                    <Link href={titlePath(type, item.item_id, item.item_name)} aria-label={`Open ${item.item_name}`} className="relative shrink-0 self-start">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getPosterUrl(item.image_url, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-20 rounded-lg bg-hover object-cover sm:w-26" />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex min-w-0 items-baseline gap-2.5 pr-8">
                        <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">{String(n).padStart(2, "0")}</span>
                        <h3 className="min-w-0 text-pretty font-display text-xl font-medium leading-tight text-ink-0 sm:text-2xl sm:leading-tight">
                          <Link href={titlePath(type, item.item_id, item.item_name)} className="hover:underline">
                            {item.item_name}
                          </Link>
                        </h3>
                      </div>
                      <p className="text-sm text-ink-400">{[type === "tv" ? "Series" : null, factsOf(item)?.year, type === "movie" ? formatRuntime(factsOf(item)?.runtime) : null].filter(Boolean).join(" · ") || "Film"}</p>
                      <EntryNote key={`${item.id}:${item.note ?? ""}`} item={item} canEdit={canEdit} by={adderName} face={adder} onSaved={refresh} />
                      <span className="flex-1" />
                      <div className="flex flex-wrap items-center gap-2">
                        {keepers.map((k) => {
                          const label = markLabel(marks[k.id] ?? "unknown");
                          if (!label) return null;
                          const on = marks[k.id] === "seen";
                          if (k.id === me) return <MyMark key={k.id} item={item} label={label} on={on} keeper={k} />;
                          return (
                            <span key={k.id} className={`${pill} ${on ? "bg-active text-ink-0" : "text-ink-300 ring-1 ring-inset ring-line-strong"}`}>
                              <Avatar src={k.avatarUrl} name={k.username} size={26} />
                              <span className="sr-only">{k.username}:</span>
                              {label}
                            </span>
                          );
                        })}
                        {me && !iKeep && <QuickMarkButton title={{ itemId: item.item_id, itemType: type, itemName: item.item_name, imageUrl: item.image_url }} />}
                        <span className="ml-auto text-xs text-ink-500 sm:text-sm">
                          {adderName ? `Added by ${adderName === "You" ? "you" : adderName} · ` : ""}
                          {shortDay(item.created_at)}
                        </span>
                      </div>
                    </div>
                    {canEdit && (
                      // Quiet until you point at the row; always there on a touch screen.
                      <button
                        type="button"
                        onClick={() => void remove(item)}
                        aria-label={`Remove ${item.item_name} from the list`}
                        className="absolute right-1 top-1 grid size-11 place-items-center rounded-full text-ink-500 transition-opacity hover:text-ink-0 focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        )}

        {/* What you can do with the whole of it, once you've read it: not on the board's top, so not at the top. */}
        {items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            {canEdit && saveAllButton("end")}
            {items.length > 1 && <KeepSet setRef={listSet} name={list.name} imageUrl={items[0]?.image_url ?? null} />}
            <LikeButton targetType="list" targetId={list.id} />
            {keptHere && (
              <div className="min-w-0 basis-full">
                <SetProgress setRef={listSet} name={list.name} imageUrl={items[0]?.image_url ?? null} items={setItems} />
              </div>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-col gap-4 lg:flex-row">
          {latest.length > 0 && (
            <section aria-labelledby="list-lately" className="flex min-w-0 flex-col gap-3 rounded-card border border-line bg-raised p-6 lg:flex-3">
              <h2 id="list-lately" className="text-2xl text-ink-0">
                On this list lately
              </h2>
              <ul className="flex flex-col">
                {latest.slice(0, 4).map((i) => {
                  const by = i.added_by ? people.get(i.added_by) : null;
                  const who = i.added_by === me ? "You" : by?.username ?? null;
                  return (
                    <li key={i.id} className="flex min-h-11 items-center gap-3">
                      <Avatar src={by?.avatarUrl ?? null} name={by?.username ?? who ?? "?"} size={28} />
                      <span className="min-w-0 flex-1 text-sm text-ink-300">
                        {who ? `${who} added ` : "Added "}
                        <strong className="font-semibold text-ink-0">{i.item_name}</strong>
                        {i.note ? " and left a note" : ""}
                      </span>
                      <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{shortDay(i.created_at)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <section aria-labelledby="list-who" className="flex min-w-0 flex-col gap-4 rounded-card border border-line bg-raised p-6 lg:flex-2">
            <h2 id="list-who" className="text-2xl text-ink-0">
              Who can see it
            </h2>
            <p className="text-sm leading-relaxed text-ink-400">{reachLine}</p>
            {isOwner && (
              <label className="flex flex-col gap-1.5 text-sm text-ink-300">
                Change who can see it
                <select
                  value={list.visibility}
                  onChange={(e) => void changeVisibility(e.target.value)}
                  className="h-11 rounded-control bg-page px-3 text-sm text-ink-0 ring-1 ring-inset ring-line-input focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <option value="public">Anyone with the link</option>
                  <option value="followers">People who follow you</option>
                  <option value="private">Only you and the people you invite</option>
                </select>
              </label>
            )}
            <ListPeople listId={list.id} isOwner={isOwner} collaborators={collaborators} onChanged={refresh} />
            {onlyOther && (
              <Link href={`/app/people/${encodeURIComponent(onlyOther.username)}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline">
                <MessageCircle className="size-4" aria-hidden />
                Talk about it in your room with {onlyOther.username}
              </Link>
            )}
            {iKeep && !isOwner &&
              (leaving ? (
                <div className="flex flex-wrap items-center gap-2 text-sm text-ink-300">
                  <span>Leave it? Only {owner?.username ?? "its owner"} can add you back.</span>
                  <button type="button" onClick={() => void leave()} className="btn-secondary min-h-11">
                    Leave this list
                  </button>
                  <button type="button" onClick={() => setLeaving(false)} className="btn-ghost min-h-11">
                    Stay
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setLeaving(true)} className="inline-flex min-h-11 items-center self-start text-sm text-ink-500 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                  Leave this list
                </button>
              ))}
          </section>
        </div>
      </div>
    </div>
  );
}

const pill = "inline-flex h-9 items-center gap-1.5 rounded-full pl-1 pr-3 text-xs font-medium sm:text-sm";

/** Your own mark on a title, as the button that changes it (board List): the whole mark sheet, from the pill. */
function MyMark({ item, label, on, keeper }: { item: Item; label: string; on: boolean; keeper: Keeper }) {
  const [open, setOpen] = useState(false);
  const type = item.item_type === "tv" ? "tv" : "movie";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`You: ${label}. Change your mark on ${item.item_name}`}
        className={`${pill} relative transition-colors after:absolute after:-inset-y-1 after:inset-x-0 ${on ? "bg-inverse text-ink-900 hover:bg-inverse-2" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
      >
        <Avatar src={keeper.avatarUrl} name={keeper.username} size={26} />
        {label}
      </button>
      {open && <MarkSheet title={{ itemId: item.item_id, itemType: type, itemName: item.item_name, imageUrl: item.image_url }} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The first five posters, fanned out like cards in a hand (board List). Decoration only. */
function PosterFan({ posters }: { posters: (string | null)[] }) {
  const tilt = ["-rotate-9", "-rotate-4", "rotate-0", "rotate-5", "rotate-10"];
  const shown = posters.filter((p): p is string => !!p).slice(0, 5);
  if (shown.length < 3) return null;
  const mid = Math.floor(shown.length / 2);
  const drop = ["mt-0", "mt-3", "mt-8.5"];
  return (
    <div aria-hidden className="hidden min-w-0 flex-1 justify-center lg:flex">
      {shown.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${p}-${i}`}
          src={getPosterUrl(p, "w342")}
          alt=""
          decoding="async"
          className={`aspect-2/3 w-42 self-start rounded-control object-cover shadow-2xl ${tilt[i + 2 - mid] ?? ""} ${drop[Math.abs(i - mid)]} ${i ? "-ml-23.5" : ""}`}
          style={{ zIndex: shown.length - Math.abs(i - mid) }}
        />
      ))}
    </div>
  );
}

type Suggestion = PickedTitle & { why: string };

/** Your favourites and Watch later, not on the list yet: two reads, only when the panel opens. */
async function fetchSuggestions(me: string, onList: Set<string>): Promise<Suggestion[]> {
  const [favourites, { data: later }] = await Promise.all([
    fetchFavourites(me, 30).catch(() => []),
    supabase.from("user_media_status").select("item_id, item_type, item_name, image_url").eq("user_id", me).eq("status", "watchlist").order("saved_at", { ascending: false, nullsFirst: false }).limit(30),
  ]);
  const out: Suggestion[] = [];
  const seen = new Set(onList);
  for (const f of favourites) {
    const k = `${f.itemType}:${f.itemId}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ itemId: f.itemId, itemType: f.itemType, itemName: f.itemName, imageUrl: f.imageUrl, year: null, why: "One of your favourites" });
  }
  for (const l of later ?? []) {
    const type = l.item_type === "tv" ? "tv" : "movie";
    const k = `${type}:${l.item_id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ itemId: String(l.item_id), itemType: type, itemName: l.item_name as string, imageUrl: (l.image_url as string | null) ?? null, year: null, why: "On your Watch later" });
  }
  // Alternate the two, so the panel offers both kinds.
  const fav = out.filter((s) => s.why.startsWith("One"));
  const sav = out.filter((s) => !s.why.startsWith("One"));
  const mixed: Suggestion[] = [];
  for (let i = 0; mixed.length < 3 && (i < fav.length || i < sav.length); i++) {
    if (fav[i]) mixed.push(fav[i]);
    if (sav[i] && mixed.length < 3) mixed.push(sav[i]);
  }
  return mixed;
}

function AddPanel({ listName, onList, others, me, onAdd, onClose }: { listName: string; onList: Set<string>; others: Keeper[]; me: string | null; onAdd: (t: PickedTitle) => Promise<boolean>; onClose: () => void }) {
  const [added, setAdded] = useState<Set<string>>(new Set());
  const { data: suggestions } = useSWR(me ? ["list-suggestions", me, listName] : null, () => fetchSuggestions(me!, onList), { revalidateOnFocus: false });
  const left = (suggestions ?? []).filter((s) => !added.has(`${s.itemType}:${s.itemId}`));
  return (
    <section aria-labelledby="add-title" className="flex flex-col gap-4 rounded-card border border-line-strong bg-raised p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="add-title" className="text-2xl text-ink-0">
            Add a film
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {others.length ? `${andList(others.map((o) => o.username))} ${others.length === 1 ? "sees" : "see"} it here, with your note, the next time they open the list.` : `It goes on ${listName}, at the end.`}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <TitlePicker onPick={(t) => void onAdd(t)} placeholder="Search films and series" autoFocus />
      {suggestions && suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-500">From your favourites and Watch later</p>
          {left.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {left.map((s) => (
                <li key={`${s.itemType}:${s.itemId}`} className="flex items-center gap-3 rounded-control bg-page p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(s.imageUrl, "w92")} alt="" loading="lazy" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink-0">{s.itemName}</span>
                    <span className="block text-xs text-ink-500">{s.why}</span>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      if (await onAdd(s)) setAdded((a) => new Set(a).add(`${s.itemType}:${s.itemId}`));
                    }}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-inverse px-3.5 text-sm font-medium text-ink-900 transition-colors hover:bg-inverse-2 sm:h-10"
                  >
                    <Plus className="size-4" aria-hidden />
                    Add
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-500">Those are all on the list now. Search for anything else.</p>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * The note on an entry (113), with the face of whoever added it: "priya:
 * start here". Anyone who can see the list reads it; its keepers write it in
 * place — tap it, or *Add a note* — and it saves on Enter or on leaving the
 * field, straight to the row under `user_list_items_update_editor`. Empty
 * clears it.
 */
function EntryNote({ item, canEdit, by, face, onSaved }: { item: Item; canEdit: boolean; /** "You", or their name. */ by: string | null; face: { username: string; avatarUrl: string | null } | null; onSaved: () => void }) {
  const [shown, setShown] = useState(item.note);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(item.note ?? "");

  const save = async () => {
    setEditing(false);
    const next = value.trim();
    if (next === (shown ?? "")) return;
    const before = shown;
    setShown(next || null);
    // `.select` so a refused update (RLS: no longer a keeper) is seen as one —
    // it returns no rows rather than an error.
    const { data, error } = await supabase.from("user_list_items").update({ note: next || null }).eq("id", item.id).select("id");
    if (error || !data?.length) {
      setShown(before);
      toast.error(error ? "That note didn't save." : "You can't change notes on this list any more.");
      return;
    }
    onSaved();
  };
  const start = () => {
    setValue(shown ?? "");
    setEditing(true);
  };

  if (editing) {
    return (
      <input
        autoFocus
        value={value}
        maxLength={280}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setValue(shown ?? "");
            setEditing(false);
          }
        }}
        aria-label={`Note on ${item.item_name}`}
        placeholder="Why it's here"
        className="h-11 w-full rounded-control bg-page px-3 font-display text-base italic text-ink-0 ring-1 ring-inset ring-line-input placeholder:not-italic placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      />
    );
  }
  if (!shown) {
    return canEdit ? (
      <button type="button" onClick={start} className="inline-flex min-h-11 items-center self-start text-sm text-ink-500 underline decoration-line-input underline-offset-4 transition-opacity hover:text-ink-0 focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100">
        Add a note
      </button>
    ) : null;
  }
  const body = (
    <>
      {by && <Avatar src={face?.avatarUrl ?? null} name={face?.username ?? by} size={24} />}
      <span className="min-w-0 text-pretty font-display text-base leading-snug text-ink-0 sm:text-lg sm:leading-snug">
        {by && <span className="mr-1 font-sans text-sm font-semibold">{by}:</span>}
        {shown}
      </span>
    </>
  );
  return canEdit ? (
    <button type="button" onClick={start} aria-label={`Edit the note on ${item.item_name}: ${shown}`} className="flex items-start gap-2.5 rounded-control bg-page px-3 py-2.5 text-left hover:bg-hover">
      {body}
    </button>
  ) : (
    <p className="flex items-start gap-2.5 rounded-control bg-page px-3 py-2.5">{body}</p>
  );
}
