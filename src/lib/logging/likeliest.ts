/**
 * What you're most likely logging right now (board LogSearch, "Likeliest
 * right now"): tonight's pick, the next episode of a show you're on,
 * something part-way through, something passed to you — before you type.
 *
 * Three small reads in the browser, under your own RLS, only while the Log it
 * sheet is open: the Tonight session you decided today, the films you've
 * marked as watching, and the passes still open for you. The next episodes and
 * your saves come from the reads Up next already makes
 * (`/api/continue-watching`, `["saves", me, region]`), on the same SWR keys.
 * The ordering is a plain function, tested in tests/unit/log-it.test.ts.
 */
import { supabase } from "@/utils/supabase/client";

export type LikelyPerson = { userId: string; username: string; avatarUrl: string | null };

export type LikelyTitle = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };

/** A Tonight session that settled on something in the last day, and who was in it. */
export type TonightPick = LikelyTitle & { with: LikelyPerson[] };

/** A pass to you that's still open. */
export type OpenPass = LikelyTitle & { id: number; note: string | null; from: LikelyPerson };

/** A film you've marked as watching: part-way through. */
export type PartWay = LikelyTitle & { since: string };

/** The few fields of an Up next episode row this needs. */
export type LikelyEpisode = {
  show_id: string;
  show_name: string;
  poster_path: string | null;
  can_mark_next: boolean;
  is_caught_up: boolean;
  up_next: { s: number; e: number }[];
};

/** A save that's for tonight (lib/people/lanes `laneOf`), with whoever it's with. */
export type TonightSave = LikelyTitle & { with: LikelyPerson | null; withName: string | null };

export type LikelyRow<E extends LikelyEpisode = LikelyEpisode> =
  | {
      kind: "title";
      key: string;
      kicker: string;
      sub: string;
      title: LikelyTitle;
      /** Who to put on the log already: the people in tonight's session, the person it's saved with. */
      with: LikelyPerson[];
      withName: string | null;
    }
  | { kind: "episode"; key: string; episode: E }
  /** A series you're on with no next episode to tick: its page, to pick one. */
  | { kind: "series"; key: string; kicker: string; sub: string; title: LikelyTitle };

const MAX_ROWS = 6;
/** A decided session counts as tonight's for this long. */
const TONIGHT_HOURS = 18;

const kindWord = (t: "movie" | "tv") => (t === "tv" ? "Series" : "Film");

const keyOf = (t: { itemType: string; itemId: string }) => `${t.itemType}:${t.itemId}`;

function names(people: LikelyPerson[]): string {
  const n = people.map((p) => p.username);
  if (n.length <= 1) return n.join("");
  return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

/** "7 Dec": the day something was started. */
export function shortDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * The rows, likeliest first, each title once: tonight's pick; the next
 * episode of up to two shows; up to two films part-way through; up to two
 * passes; saves for tonight; then a series you're on that has no episode to
 * tick. At most six.
 */
export function likeliestRows<E extends LikelyEpisode>({
  tonight,
  episodes,
  partWay,
  passes,
  tonightSaves,
}: {
  tonight: TonightPick | null;
  episodes: E[];
  partWay: PartWay[];
  passes: OpenPass[];
  tonightSaves: TonightSave[];
}): LikelyRow<E>[] {
  const rows: LikelyRow<E>[] = [];
  const seen = new Set<string>();
  const add = (row: LikelyRow<E>) => {
    if (seen.has(row.key) || rows.length >= MAX_ROWS) return;
    seen.add(row.key);
    rows.push(row);
  };

  if (tonight) {
    add({
      kind: "title",
      key: keyOf(tonight),
      kicker: "Tonight's pick",
      sub: [tonight.with.length ? `With ${names(tonight.with)}` : null, kindWord(tonight.itemType)].filter(Boolean).join(" · "),
      title: pick(tonight),
      with: tonight.with,
      withName: null,
    });
  }
  const markable = episodes.filter((e) => e.can_mark_next && !e.is_caught_up && e.up_next.length > 0);
  for (const e of markable.slice(0, 2)) add({ kind: "episode", key: `tv:${e.show_id}`, episode: e });
  for (const f of partWay.slice(0, 2)) {
    add({
      kind: "title",
      key: keyOf(f),
      kicker: "Part-way through",
      sub: [f.since ? `Started ${shortDay(f.since)}` : null, kindWord(f.itemType)].filter(Boolean).join(" · "),
      title: pick(f),
      with: [],
      withName: null,
    });
  }
  for (const p of passes.slice(0, 2)) {
    add({
      kind: "title",
      key: keyOf(p),
      kicker: `Passed by ${p.from.username}`,
      sub: p.note?.trim() ? `“${p.note.trim()}”` : kindWord(p.itemType),
      title: pick(p),
      with: [],
      withName: null,
    });
  }
  for (const s of tonightSaves) {
    add({
      kind: "title",
      key: keyOf(s),
      kicker: "Saved for tonight",
      sub: [s.with ? `With ${s.with.username}` : s.withName ? `With ${s.withName}` : null, kindWord(s.itemType)].filter(Boolean).join(" · "),
      title: pick(s),
      with: s.with ? [s.with] : [],
      withName: s.with ? null : s.withName,
    });
  }
  const waiting = episodes.find((e) => !markable.includes(e) && !e.is_caught_up);
  if (waiting) {
    add({
      kind: "series",
      key: `tv:${waiting.show_id}`,
      kicker: "Watching",
      sub: "Series · pick the episode",
      title: { itemId: waiting.show_id, itemType: "tv", itemName: waiting.show_name, imageUrl: waiting.poster_path },
    });
  }
  return rows;
}

function pick(t: LikelyTitle): LikelyTitle {
  return { itemId: t.itemId, itemType: t.itemType, itemName: t.itemName, imageUrl: t.imageUrl };
}

type UserRow = { id: string; username: string | null; avatar_url: string | null };
const person = (u: UserRow | undefined): LikelyPerson | null => (u?.username ? { userId: u.id, username: u.username, avatarUrl: u.avatar_url } : null);

/**
 * The Tonight session you were in that settled on something in the last
 * eighteen hours, newest first. RLS (`watch_sessions_participant_read`) only
 * returns sessions you were part of. The name and poster come from your own
 * library row, then the title cache; without a name there's nothing to show.
 */
export async function fetchTonightPick(me: string): Promise<TonightPick | null> {
  const since = new Date(Date.now() - TONIGHT_HOURS * 3600e3).toISOString();
  const { data: session } = await supabase
    .from("watch_sessions")
    .select("id, decided_item_id, decided_item_type")
    .not("decided_item_id", "is", null)
    .gte("decided_at", since)
    .order("decided_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!session?.decided_item_id) return null;
  const itemId = String(session.decided_item_id);
  const itemType: "movie" | "tv" = session.decided_item_type === "tv" ? "tv" : "movie";

  const [{ data: participants }, { data: mine }, { data: meta }] = await Promise.all([
    supabase.from("watch_session_participants").select("user_id").eq("session_id", session.id),
    supabase.from("user_media_status").select("item_name, image_url").eq("user_id", me).eq("item_id", itemId).eq("item_type", itemType).maybeSingle(),
    supabase.from("title_metadata").select("title").eq("item_id", itemId).eq("item_type", itemType).maybeSingle(),
  ]);
  const itemName = (mine?.item_name as string | null) || (meta?.title as string | null) || "";
  if (!itemName) return null;

  const others = (participants ?? []).map((p) => p.user_id as string).filter((id) => id !== me);
  const { data: users } = others.length ? await supabase.from("users").select("id, username, avatar_url").in("id", others) : { data: [] as UserRow[] };
  const byId = new Map(((users ?? []) as UserRow[]).map((u) => [u.id, u]));
  return {
    itemId,
    itemType,
    itemName,
    imageUrl: (mine?.image_url as string | null) ?? null,
    with: others.map((id) => person(byId.get(id))).filter((p): p is LikelyPerson => !!p),
  };
}

/** Films you've marked as watching, latest first. */
export async function fetchPartWay(me: string, limit = 2): Promise<PartWay[]> {
  const { data } = await supabase
    .from("user_media_status")
    .select("item_id, item_type, item_name, image_url, updated_at")
    .eq("user_id", me)
    .eq("item_type", "movie")
    .eq("status", "watching")
    .order("updated_at", { ascending: false })
    .limit(limit);
  return (data ?? [])
    .filter((r) => r.item_name)
    .map((r) => ({ itemId: String(r.item_id), itemType: "movie" as const, itemName: r.item_name as string, imageUrl: (r.image_url as string | null) ?? null, since: r.updated_at as string }));
}

/**
 * Passes to you that are still open, newest first, each with who sent it —
 * and, for one title, the newest from anyone (the mark sheet's "From priya").
 */
export async function fetchOpenPasses(me: string, { limit = 3, title }: { limit?: number; title?: { itemId: string; itemType: "movie" | "tv" } } = {}): Promise<OpenPass[]> {
  let q = supabase
    .from("title_recommendations")
    .select("id, from_user_id, item_id, item_type, item_name, image_url, note")
    .eq("to_user_id", me)
    .is("watched_at", null)
    .is("dismissed_at", null);
  if (title) q = q.eq("item_id", title.itemId).eq("item_type", title.itemType);
  const { data: rows } = await q.order("created_at", { ascending: false }).limit(limit);
  const list = rows ?? [];
  if (!list.length) return [];
  const { data: users } = await supabase.from("users").select("id, username, avatar_url").in("id", [...new Set(list.map((r) => r.from_user_id as string))]);
  const byId = new Map(((users ?? []) as UserRow[]).map((u) => [u.id, u]));
  return list
    .map((r): OpenPass | null => {
      const from = person(byId.get(r.from_user_id as string));
      if (!from) return null;
      return {
        id: Number(r.id),
        itemId: String(r.item_id),
        itemType: r.item_type === "tv" ? "tv" : "movie",
        itemName: (r.item_name as string) || "a title",
        imageUrl: (r.image_url as string | null) ?? null,
        note: (r.note as string | null) ?? null,
        from,
      };
    })
    .filter((p): p is OpenPass => !!p);
}

/** The sheet's own reads, together; any one failing leaves the others standing. */
export async function fetchLikeliest(me: string): Promise<{ tonight: TonightPick | null; partWay: PartWay[]; passes: OpenPass[] }> {
  const [tonight, partWay, passes] = await Promise.all([
    fetchTonightPick(me).catch(() => null),
    fetchPartWay(me).catch(() => []),
    fetchOpenPasses(me).catch(() => []),
  ]);
  return { tonight, partWay, passes };
}
