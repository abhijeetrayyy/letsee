"use client";

import { useState } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import LogSheet from "@components/ds/LogSheet";
import { useInView } from "@/hooks/useInView";
import { supabase } from "@/utils/supabase/client";
import { stars } from "@/lib/people/moments";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { todayIso } from "@/utils/viewings";
import { watchedLabel } from "@components/rooms/time";

/**
 * Last film night (board GroupRoomPhone): the film the group last watched —
 * the last vote's winner or the last weekly pick, whichever is newer — and
 * the stub each of you logged for it: stars, and the words written for
 * others to read. Read only when it's scrolled to, under each member's own
 * visibility; private notes never appear.
 */
type Member = { userId: string; username: string; avatarUrl: string | null };
export type NightTitle = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null; at: string };

type Stub = { userId: string; watchedOn: string | null; score: number | null; words: string | null };

async function lastPick(clubId: number): Promise<NightTitle | null> {
  const { data } = await supabase
    .from("club_picks")
    .select("item_id, item_type, title, image_url, ends_at")
    .eq("club_id", clubId)
    .lt("ends_at", new Date().toISOString())
    .order("ends_at", { ascending: false })
    .limit(1);
  const p = data?.[0];
  return p ? { itemId: String(p.item_id), itemType: p.item_type === "tv" ? "tv" : "movie", itemName: p.title, imageUrl: p.image_url, at: p.ends_at } : null;
}

async function stubsFor(title: NightTitle, members: Member[]): Promise<Stub[]> {
  const ids = members.map((m) => m.userId);
  const [viewings, takes] = await Promise.all([
    supabase
      .from("viewings")
      .select("user_id, watched_on")
      .in("user_id", ids)
      .eq("item_id", title.itemId)
      .eq("item_type", title.itemType)
      .order("watched_on", { ascending: false })
      .limit(60)
      .then(({ data }) => data ?? []),
    supabase
      .from("takes")
      .select("user_id, score, body, visibility, updated_at")
      .in("user_id", ids)
      .eq("item_id", title.itemId)
      .eq("item_type", title.itemType)
      .eq("scope", "title")
      .in("visibility", ["shelf", "us"])
      .order("updated_at", { ascending: true })
      .limit(60)
      .then(({ data }) => data ?? []),
  ]);
  const byUser = new Map<string, Stub>();
  for (const v of viewings) if (!byUser.has(v.user_id)) byUser.set(v.user_id, { userId: v.user_id, watchedOn: v.watched_on, score: null, words: null });
  for (const t of takes) {
    const s = byUser.get(t.user_id) ?? { userId: t.user_id, watchedOn: null, score: null, words: null };
    if (t.score != null) s.score = Number(t.score);
    if (t.body?.trim()) s.words = t.body.trim();
    byUser.set(t.user_id, s);
  }
  return [...byUser.values()];
}

export default function LastClubNight({ clubId, members, me, fromVote }: { clubId: number; members: Member[]; me: string | null; fromVote: NightTitle | null }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const [now] = useState(() => Date.now());
  const { data: pick } = useSWR(inView ? ["club-last-pick", clubId] : null, () => lastPick(clubId), { revalidateOnFocus: false });
  const night = inView && pick !== undefined ? [fromVote, pick].filter((n): n is NightTitle => !!n).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null : null;
  const recent = night && now - new Date(night.at).getTime() < 60 * 864e5 ? night : null;
  const { data: stubs, mutate } = useSWR(recent && members.length ? ["club-night-stubs", clubId, recent.itemType, recent.itemId, members.length] : null, () => stubsFor(recent!, members), { revalidateOnFocus: false });
  const [logging, setLogging] = useState(false);

  if (!recent) return <div ref={ref} aria-hidden />;
  const nightDay = stubs?.map((s) => s.watchedOn).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const mine = stubs?.find((s) => s.userId === me) ?? null;
  const others = (stubs ?? []).filter((s) => s.userId !== me);
  const who = (id: string) => members.find((m) => m.userId === id);

  return (
    <section ref={ref} aria-labelledby="last-night">
      <h2 id="last-night" className="mb-4 text-2xl text-ink-0 sm:text-3xl">
        Last film night{nightDay ? <span className="font-sans text-base text-ink-500"> · {watchedLabel(nightDay)}</span> : null}
      </h2>
      <div className="flex gap-4">
        <Link href={titlePath(recent.itemType, recent.itemId, recent.itemName)} className="shrink-0" aria-label={`Open ${recent.itemName}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(recent.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-24 rounded-media bg-hover object-cover ring-1 ring-inset ring-line-strong" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl leading-snug text-ink-0">{recent.itemName}</p>
          {stubs === undefined ? (
            <div aria-hidden className="mt-3 h-16 rounded-card bg-hover" />
          ) : (
            <ul className="mt-3 grid gap-3">
              {others.map((s) => {
                const m = who(s.userId);
                if (!m) return null;
                return (
                  <li key={s.userId} className="flex gap-2.5">
                    <Avatar src={m.avatarUrl} name={m.username} size={28} />
                    <span className="min-w-0 text-sm text-ink-400">
                      <span className="font-semibold text-ink-0">{m.username}</span>
                      {s.score ? <span className="ml-1.5 text-ink-500">{stars(s.score)}</span> : null}
                      {s.words && <span className="mt-0.5 block font-display text-base italic leading-snug text-ink-300">&ldquo;{s.words}&rdquo;</span>}
                    </span>
                  </li>
                );
              })}
              {me && (
                <li className="flex flex-wrap items-center gap-2.5 text-sm text-ink-400">
                  {mine ? (
                    <span>
                      <span className="font-semibold text-ink-0">You</span>
                      {mine.score ? <span className="ml-1.5 text-ink-500">{stars(mine.score)}</span> : null}
                      {mine.words && <span className="mt-0.5 block font-display text-base italic leading-snug text-ink-300">&ldquo;{mine.words}&rdquo;</span>}
                    </span>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1">You haven&apos;t logged it. Log it and your stub joins theirs.</span>
                      <button type="button" onClick={() => setLogging(true)} className="btn-secondary min-h-11">
                        Log it
                      </button>
                    </>
                  )}
                </li>
              )}
              {!others.length && !mine && !me && <li className="text-sm text-ink-500">No stubs for it yet.</li>}
            </ul>
          )}
        </div>
      </div>
      {logging && me && (
        <LogSheet
          open
          onClose={() => {
            setLogging(false);
            void mutate();
          }}
          userId={me}
          viewing={null}
          itemId={recent.itemId}
          itemType={recent.itemType}
          itemName={recent.itemName}
          imageUrl={recent.imageUrl}
          prefill={{ day: todayIso(), place: "home", people: [] }}
        />
      )}
    </section>
  );
}
