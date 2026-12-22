"use client";

import useSWR from "swr";
import Avatar from "@components/ui/Avatar";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { supabase } from "@/utils/supabase/client";
import { markedLine } from "./titleWords";

type Marked = { username: string; avatarUrl: string | null };

/**
 * Who of the people you follow has this title marked, any mark at all. Three
 * small reads in the browser, under RLS: a private profile's marks don't come
 * back. The card in the rail says what each of them did, and waits until it's
 * scrolled near; this is only their names.
 */
async function fetchMarked(me: string, itemId: string, itemType: "movie" | "tv"): Promise<Marked[]> {
  const { data: follows } = await supabase.from("user_connections").select("followed_id").eq("follower_id", me);
  const ids = (follows ?? []).map((f) => f.followed_id as string).slice(0, 300);
  if (!ids.length) return [];
  const { data: marks } = await supabase
    .from("user_media_status")
    .select("user_id, updated_at")
    .eq("item_id", itemId)
    .eq("item_type", itemType)
    .in("user_id", ids)
    .order("updated_at", { ascending: false })
    .limit(20);
  const found = [...new Set((marks ?? []).map((m) => m.user_id as string))];
  if (!found.length) return [];
  const { data: people } = await supabase.from("users").select("id, username, avatar_url").in("id", found).is("deleted_at", null);
  const by = new Map((people ?? []).filter((p) => p.username).map((p) => [p.id as string, { username: p.username as string, avatarUrl: (p.avatar_url as string | null) ?? null }]));
  return found.map((id) => by.get(id)).filter((p): p is Marked => !!p);
}

/**
 * Your people have it marked (Main and FilmPhone boards): a pill at the bottom
 * right of the still, a plain line under the buttons on a phone. It leads to
 * what they did with it. Nothing when nobody has.
 */
export default function PeopleMarked({ itemId, itemType }: { itemId: string; itemType: "movie" | "tv" }) {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const { data } = useSWR(me ? ["people-marked", me, itemType, itemId] : null, () => fetchMarked(me!, itemId, itemType), { revalidateOnFocus: false });
  if (!data?.length) return null;
  return (
    <a
      href="#your-people"
      className="inline-flex max-w-full items-center gap-2.5 rounded-full text-sm text-ink-400 transition-colors hover:text-ink-0 max-md:min-h-11 md:gap-3 md:bg-page/80 md:p-2 md:pr-4 md:text-ink-0 md:ring-1 md:ring-inset md:ring-line-strong"
    >
      <span aria-hidden className="flex shrink-0">
        {data.slice(0, 3).map((p, i) => (
          <span key={p.username} className={`rounded-full ring-2 ring-page ${i ? "-ml-2" : ""}`}>
            <Avatar src={p.avatarUrl} name={p.username} size={28} />
          </span>
        ))}
      </span>
      <span className="min-w-0 truncate">{markedLine(data.map((p) => p.username))}</span>
    </a>
  );
}
