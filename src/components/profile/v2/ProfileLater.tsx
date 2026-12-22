"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowRight, Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { fetchSavePlans, savePlanKey } from "@/lib/db/savePlans";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import ProfileSection, { sectionAction } from "./ProfileSection";
import { keepLater, laterFilters, laterLine, type LaterKey } from "./profileLogic";
import { lengthLine, refKey, useTitleFacts } from "./titleFacts";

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
  const [{ data, error }, plans] = await Promise.all([
    supabase
      .from("user_media_status")
      .select("item_id, item_type, item_name, image_url, saved_at, updated_at")
      .eq("user_id", me)
      .eq("status", "watchlist")
      .order("saved_at", { ascending: false, nullsFirst: false })
      .limit(500),
    fetchSavePlans(),
  ]);
  if (error) throw error;
  const rows = (data ?? []).map((r) => ({ ...r, plan: plans.get(savePlanKey(r)) ?? null }));
  const ids = [...new Set(rows.map((r) => r.plan?.save_with_user_id).filter((x): x is string => !!x))];
  const { data: people } = ids.length ? await supabase.from("users").select("id, username, avatar_url").in("id", ids) : { data: [] };
  const byId = new Map((people ?? []).filter((u) => u.username).map((u) => [u.id as string, u]));
  return rows.map((r) => {
    const p = r.plan?.save_with_user_id ? byId.get(r.plan.save_with_user_id) : null;
    return {
      itemId: String(r.item_id),
      itemType: r.item_type === "tv" ? "tv" : "movie",
      itemName: r.item_name as string,
      imageUrl: (r.image_url as string | null) ?? null,
      from: (p?.username as string | undefined) ?? (r.plan?.save_with_name || null),
      fromAvatar: (p?.avatar_url as string | null | undefined) ?? null,
    };
  });
}

/** One row on a wide screen (board Profile), and a row to swipe on a phone; the rest behind "See all". */
const FIRST = 8;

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
  const facts = useTitleFacts((data ?? []).map((s) => ({ type: s.itemType, id: s.itemId })));
  const items = useMemo(() => (data ?? []).map((s) => ({ ...s, runtime: facts?.get(refKey({ type: s.itemType, id: s.itemId }))?.runtime ?? null })), [data, facts]);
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
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8" aria-hidden>
          {Array.from({ length: 8 }, (_, i) => (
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
            <div role="group" aria-label="Show" className="no-scrollbar -mx-gutter flex gap-2 overflow-x-auto px-gutter">
              {filters.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={key === f.key}
                  onClick={() => setKey(f.key)}
                  className={`inline-flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors sm:h-9 sm:px-3.5 ${
                    key === f.key ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          <ul
            className={
              all
                ? "grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-3.5 lg:grid-cols-8"
                : "no-scrollbar grid gap-x-3.5 gap-y-5 max-sm:-mx-gutter max-sm:flex max-sm:snap-x max-sm:scroll-px-gutter max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-gutter sm:grid-cols-4 lg:grid-cols-8 max-sm:[&>li]:w-26 max-sm:[&>li]:shrink-0 max-sm:[&>li]:snap-start"
            }
          >
            {(all ? shown : shown.slice(0, FIRST)).map((s) => (
              <li key={`${s.itemType}:${s.itemId}`} className="min-w-0">
                <Link href={titlePath(s.itemType, s.itemId, s.itemName)} className="group flex flex-col gap-2">
                  <span className="relative block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(s.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-lg bg-hover object-cover transition-opacity group-hover:opacity-90" />
                    {s.from && (
                      <span data-theme="dark" className="absolute inset-x-2 bottom-2 flex">
                        <span className="flex h-6 min-w-0 items-center gap-1.5 rounded-full bg-page/85 pl-1 pr-2 text-xs text-ink-0">
                          <Avatar src={s.fromAvatar} name={s.from} size={16} />
                          <span className="truncate">from {s.from}</span>
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink-0">{s.itemName}</span>
                    <span className="block truncate text-xs text-ink-500 sm:text-sm">{lengthLine({ type: s.itemType, id: s.itemId }, facts)}</span>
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
