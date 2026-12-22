"use client";

import { useState } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import LogSheet from "@components/ds/LogSheet";
import { useInView } from "@/hooks/useInView";
import { supabase } from "@/utils/supabase/client";
import FilmStill from "@components/rooms/FilmStill";
import { filmLine, useFilm } from "@components/rooms/useFilm";
import { formatStars } from "@/utils/ratingScale";
import { titlePath } from "@/utils/urls";
import { todayIso } from "@/utils/viewings";
import { watchedLabel } from "@components/rooms/time";

/**
 * Last film night (board GroupRoomPhone): the film the group last watched —
 * the last vote's winner or the last weekly pick, whichever is newer — as a
 * dark card with its still, then the stub each of you logged for it: stars,
 * and the words written for others to read. Yours is a dashed one until you
 * log it. Read only when it's scrolled to, under each member's own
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

  const film = useFilm(recent);

  if (!recent) return <div ref={ref} aria-hidden />;
  const nightDay = stubs?.map((s) => s.watchedOn).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const mine = stubs?.find((s) => s.userId === me) ?? null;
  const others = (stubs ?? []).filter((s) => s.userId !== me);
  const who = (id: string) => members.find((m) => m.userId === id);
  const line = filmLine(film, false);

  return (
    <section ref={ref} aria-labelledby="last-night" className="flex flex-col gap-3">
      <h2 id="last-night" className="flex items-center gap-2.5 font-mono text-xs font-normal uppercase tracking-wider text-ink-500">
        <span aria-hidden className="h-px flex-1 bg-line" />
        Last film night{nightDay ? ` · ${watchedLabel(nightDay)}` : ""}
        <span aria-hidden className="h-px flex-1 bg-line" />
      </h2>
      <Link href={titlePath(recent.itemType, recent.itemId, recent.itemName)} data-theme="dark" className="group relative block h-30 overflow-hidden rounded-card bg-page text-ink-0 lg:h-44">
        <FilmStill film={film} poster={recent.imageUrl} />
        <span aria-hidden className="absolute inset-0 bg-linear-to-r from-page/90 to-page/20 to-70%" />
        <span className="absolute bottom-3 left-3.5 right-3.5 flex flex-col lg:bottom-5 lg:left-6">
          <span className="font-display text-2xl font-medium leading-tight group-hover:underline group-hover:underline-offset-4 lg:text-3xl">{recent.itemName}</span>
          {line && <span className="font-mono text-xs text-ink-400">{line}</span>}
        </span>
      </Link>
      {stubs === undefined ? (
        <div aria-hidden className="h-28 rounded-card bg-hover" />
      ) : (
        <ul className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 pt-0.5 md:-mx-8 md:px-8 lg:mx-0 lg:px-0">
          {others.map((s) => {
            const m = who(s.userId);
            return m ? <NightStub key={s.userId} person={m} name={m.username} score={s.score} words={s.words} /> : null;
          })}
          {me &&
            (mine ? (
              <NightStub person={who(me)} name="You" score={mine.score} words={mine.words} />
            ) : (
              <li className="flex w-44 shrink-0 flex-col gap-2 rounded-control border border-dashed border-line-input px-3.5 py-3">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink-0">
                  <Avatar src={who(me)?.avatarUrl ?? null} name={who(me)?.username ?? "You"} size={24} />
                  You
                </span>
                <span aria-hidden className="border-t border-dashed border-line-strong" />
                <span className="text-sm leading-snug text-ink-400">Log it and your stub joins theirs.</span>
                <button type="button" onClick={() => setLogging(true)} className="btn-secondary mt-auto h-11 text-sm lg:h-9">
                  Log it
                </button>
              </li>
            ))}
          {!others.length && !me && <li className="text-sm text-ink-500">No stubs for it yet.</li>}
        </ul>
      )}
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

/** One person's stub for the night: who and their stars, a perforation, their words. */
function NightStub({ person, name, score, words }: { person: Member | undefined; name: string; score: number | null; words: string | null }) {
  const notch = "absolute top-10.5 size-3 rounded-full bg-page ring-1 ring-inset ring-line lg:bg-raised";
  return (
    <li className="relative flex w-44 shrink-0 flex-col gap-2 rounded-control border border-line bg-raised px-3.5 py-3 lg:bg-page">
      <span aria-hidden className={`${notch} -left-1.75`} />
      <span aria-hidden className={`${notch} -right-1.75`} />
      <span className="flex items-center gap-2 text-sm">
        <Avatar src={person?.avatarUrl ?? null} name={person?.username ?? name} size={24} />
        <strong className="min-w-0 flex-1 truncate font-semibold text-ink-0">{name}</strong>
        {score ? (
          <span className="shrink-0 font-mono text-xs text-accent">
            {formatStars(score)} {score <= 2 ? "star" : "stars"}
          </span>
        ) : null}
      </span>
      <span aria-hidden className="border-t border-dashed border-line-strong" />
      <span className={words ? "line-clamp-5 font-display text-base leading-snug text-ink-0" : "text-sm text-ink-500"}>{words ? <>&ldquo;{words}&rdquo;</> : "Watched it. No words this time."}</span>
    </li>
  );
}
