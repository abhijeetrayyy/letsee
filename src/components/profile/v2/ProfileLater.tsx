"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowRight, Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import ProfileSection, { sectionAction } from "./ProfileSection";
import { keepLater, laterFilters, laterLine, type LaterKey } from "./profileLogic";

type Saved = {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl: string | null;
  /** Who it came from, when it was passed to you or saved with someone (097's "who"). */
  from: string | null;
  fromAvatar: string | null;
};

/**
 * Your Watch later list, newest first, with who it came from. Your own rows
 * under your own RLS, and the names of the people on them in one more read.
 */
async function fetchLater(me: string): Promise<Saved[]> {
  const { data, error } = await supabase
    .from("user_media_status")
    .select("item_id, item_type, item_name, image_url, saved_at, updated_at, save_with_user_id, save_with_name")
    .eq("user_id", me)
    .eq("status", "watchlist")
    .order("saved_at", { ascending: false, nullsFirst: false })
    .limit(500);
  if (error) throw error;
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.save_with_user_id).filter((x): x is string => !!x))];
  const { data: people } = ids.length ? await supabase.from("users").select("id, username, avatar_url").in("id", ids) : { data: [] };
  const byId = new Map((people ?? []).filter((u) => u.username).map((u) => [u.id as string, u]));
  return rows.map((r) => {
    const p = r.save_with_user_id ? byId.get(r.save_with_user_id) : null;
    return {
      itemId: String(r.item_id),
      itemType: r.item_type === "tv" ? "tv" : "movie",
      itemName: r.item_name as string,
      imageUrl: (r.image_url as string | null) ?? null,
      from: (p?.username as string | undefined) ?? ((r.save_with_name as string | null) || null),
      fromAvatar: (p?.avatar_url as string | null | undefined) ?? null,
    };
  });
}

const FIRST = 12;

/**
 * Later (board Profile): Watch later, on your own profile only — it took the
 * place of the old Up next page, and Home's "See all" opens it here at
 * `#later`. Filters by what's in it; "Decide from Later" opens Tonight.
 * Nothing in it expires.
 */
export default function ProfileLater({ me }: { me: string }) {
  const { data, error, isLoading, mutate } = useSWR(["profile-later", me], () => fetchLater(me), { revalidateOnFocus: false });
  const [key, setKey] = useState<LaterKey>("all");
  const [all, setAll] = useState(false);
  const items = useMemo(() => data ?? [], [data]);
  const filters = laterFilters(items);
  const shown = items.filter((i) => keepLater(i, key));

  return (
    <ProfileSection
      id="later"
      title="Later"
      description={data ? laterLine(items.length) : "Your Watch later list"}
      action={
        items.length > 1 ? (
          <Link href="/app/tonight" className={sectionAction}>
            <Shuffle className="size-4" aria-hidden />
            Decide from Later
          </Link>
        ) : null
      }
    >
      {isLoading && !items.length ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="aspect-2/3 rounded-media bg-raised" />
          ))}
        </ul>
      ) : error && !items.length ? (
        <p className="text-sm text-ink-400">
          Later didn&apos;t load.{" "}
          <button type="button" onClick={() => void mutate()} className="min-h-11 font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      ) : !items.length ? (
        <p className="rounded-card border border-dashed border-line-strong px-5 py-5 text-sm leading-relaxed text-ink-400">
          Nothing saved for later yet. Tap Watch later on any film or series, or save one someone passed you, and it waits here.{" "}
          <Link href="/app/search" className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Find something
          </Link>
        </p>
      ) : (
        <>
          {filters.length > 1 && (
            <div role="group" aria-label="Show" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {filters.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={key === f.key}
                  onClick={() => setKey(f.key)}
                  className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${
                    key === f.key ? "bg-inverse text-ink-900" : "text-ink-300 ring-1 ring-inset ring-line-strong hover:bg-hover hover:text-ink-0"
                  }`}
                >
                  {f.label}
                  <span className="font-mono text-xs tabular-nums opacity-70">{f.count}</span>
                </button>
              ))}
            </div>
          )}
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
            {(all ? shown : shown.slice(0, FIRST)).map((s) => (
              <li key={`${s.itemType}:${s.itemId}`} className="min-w-0">
                <Link href={titlePath(s.itemType, s.itemId, s.itemName)} className="group flex flex-col gap-2">
                  <span className="relative block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(s.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover transition-opacity group-hover:opacity-90" />
                    {s.from && (
                      <span className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1.5 truncate rounded-full bg-page/90 py-0.5 pl-0.5 pr-2 text-xs text-ink-0">
                        <Avatar src={s.fromAvatar} name={s.from} size={20} />
                        <span className="truncate">from {s.from}</span>
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink-0">{s.itemName}</span>
                    <span className="block text-xs text-ink-500">{s.itemType === "tv" ? "Series" : "Film"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {shown.length > FIRST && (
            <button type="button" onClick={() => setAll((a) => !a)} className={`${sectionAction} self-start`}>
              {all ? "Show fewer" : `See all ${shown.length}`}
              {!all && <ArrowRight className="size-4" aria-hidden />}
            </button>
          )}
        </>
      )}
    </ProfileSection>
  );
}
