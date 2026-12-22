"use client";

import { useContext, useState } from "react";
import useSWR from "swr";
import { ChevronRight, Clock, Heart, PencilLine, Send } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { useDetails, type LogTitle } from "@components/ds/LogItButton";
import MarkSheet from "@components/ds/MarkSheet";
import PassSheet from "@components/ds/PassSheet";
import PhoneBar from "@components/ds/PhoneBar";
import FilmStill from "@components/rooms/FilmStill";
import { filmLine, useFilm } from "@components/rooms/useFilm";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { fetchTakesForTitle } from "@/lib/db/takes";
import { formatStars } from "@/utils/ratingScale";
import { getPosterUrl } from "@/utils/imageUrl";
import { supabase } from "@/utils/supabase/client";
import { NA } from "@/utils/takes";
import { profilePath, titlePath } from "@/utils/urls";

/**
 * The parts of a take's page (board TakePhone) that are read in the browser:
 * the film's still and the line under its name, how the writer holds the film,
 * what you thought of it, and what others wrote. Each under the viewer's own
 * RLS, so the server's render stays the words and the gate in front of them.
 */
type Title = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };
type Author = { id: string; username: string; avatarUrl: string | null };

const words = (n: number) => `${formatStars(n)} ${n <= 2 ? "star" : "stars"}`;

/** Every public take on the title, and yours: one read for the whole page. */
function useTakes(title: Title) {
  const { user, ready } = useAuth();
  const me = user?.id ?? null;
  return useSWR(
    ready ? ["take-page", title.itemType, title.itemId, me] : null,
    () => fetchTakesForTitle({ itemId: title.itemId, itemType: title.itemType, scope: "title", seasonNumber: NA, episodeNumber: NA }, me),
    { revalidateOnFocus: false },
  );
}

/** The picture the page opens on, and on a phone the pass button in the bar over it. */
export function TakeFilm({ title }: { title: Title }) {
  const { user, status } = useAuth();
  const film = useFilm(title);
  const [passing, setPassing] = useState(false);
  return (
    <>
      <FilmStill film={film} poster={title.imageUrl} size="w1280" eager />
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-page via-page/55 via-45% to-page/15" />
      {status === "ok" && user && (
        <>
          <PhoneBar>
            <button type="button" onClick={() => setPassing(true)} aria-haspopup="dialog" aria-label={`Pass ${title.itemName} to someone`} className="bar-disc grid size-11 place-items-center rounded-full text-ink-0">
              <Send className="size-4.5" aria-hidden />
            </button>
          </PhoneBar>
          <PassSheet open={passing} onClose={() => setPassing(false)} me={user.id} title={title} />
        </>
      )}
    </>
  );
}

/** How the writer holds this film: a favourite, their stars, more than one viewing. */
export function TakeStanding({ title, author }: { title: Title; author: Author }) {
  const { data: takes } = useTakes(title);
  const { data: more } = useSWR(
    ["take-standing", author.id, title.itemType, title.itemId],
    async () => {
      const [fav, seen] = await Promise.all([
        supabase.from("favorite_items").select("item_id").eq("user_id", author.id).eq("item_id", title.itemId).eq("item_type", title.itemType).limit(1),
        supabase.from("viewings").select("id").eq("user_id", author.id).eq("item_id", title.itemId).eq("item_type", title.itemType).limit(9),
      ]);
      return { favourite: !!fav.data?.length, times: seen.data?.length ?? 0 };
    },
    { revalidateOnFocus: false },
  );
  const { user } = useAuth();
  const score = user?.id === author.id ? takes?.mine?.score : takes?.others.find((t) => t.username === author.username)?.score;
  const rest = [score ? words(score) : null, more && more.times > 1 ? (more.times === 2 ? "seen twice" : `seen ${more.times} times`) : null].filter(Boolean);
  if (!more?.favourite && !rest.length) return null;
  return (
    <p className="flex items-center gap-1.5 text-sm text-ink-400">
      {more?.favourite && (
        <>
          <Heart className="size-3.5 fill-current text-accent" aria-hidden />
          <span className="font-medium text-ink-0">Favourite</span>
          {rest.length > 0 && "·"}
        </>
      )}
      {rest.join(" · ")}
    </p>
  );
}

/** The film it's about: the one dark card. */
export function TakeTitle({ title }: { title: Title }) {
  const film = useFilm(title);
  const line = [film?.by, filmLine(film ? { ...film, year: null } : null, false)].filter(Boolean).join(" · ");
  return (
    <Link href={titlePath(title.itemType, title.itemId, title.itemName)} data-theme="dark" className="group flex items-center gap-3.5 rounded-card bg-page p-3 text-ink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(title.imageUrl, "w154")} alt="" className="aspect-2/3 w-14 shrink-0 rounded-media bg-hover object-cover" />
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">{[title.itemType === "tv" ? "Series" : "Film", film?.year].filter(Boolean).join(" · ")}</span>
        <span className="mt-0.5 block font-display text-2xl font-medium leading-tight group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4">{title.itemName}</span>
        {line && <span className="mt-0.5 block text-sm text-ink-400">{line}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-400" aria-hidden />
    </Link>
  );
}

/** Your side of it: your words beside theirs, or the two ways to get there. */
export function WhatYouThought({ title, author }: { title: Title; author: Author }) {
  const { user, status } = useAuth();
  const { data, mutate } = useTakes(title);
  const { getStatus, loading } = useContext(UserPrefrenceContext);
  const [marking, setMarking] = useState(false);
  const mark: LogTitle = title;
  const details = useDetails(mark, { onChanged: () => void mutate() });
  if (status !== "ok" || !user || user.id === author.id || !data || loading) return null;

  const mine = data.mine;
  const standing = getStatus(title.itemId, title.itemType);
  const seen = standing === "watched" || !!mine?.score || !!mine?.body;
  const pill = "inline-flex h-11.5 items-center justify-center gap-1.5 rounded-full bg-raised px-2 text-base ring-1 ring-inset transition-colors hover:bg-hover";
  return (
    <section aria-labelledby="what-you-thought" className="flex flex-col gap-3">
      <h2 id="what-you-thought" className="text-2xl text-ink-0">
        What you thought
      </h2>
      <div className="flex flex-col gap-3.5 rounded-card border border-line bg-raised p-4">
        <div className="flex items-center gap-3">
          <Avatar src={user.avatar_url ?? null} name={user.username ?? "You"} size={40} />
          <div className="min-w-0">
            <p className="text-base font-semibold leading-snug text-ink-0">{seen ? (mine?.score ? `You gave it ${words(mine.score)}` : "You've seen it") : "You haven't seen it yet"}</p>
            {!seen && (standing === "watchlist" || standing === "watching") && <p className="text-sm text-ink-400">{standing === "watchlist" ? "It's on your Watch later." : "You've started it."}</p>}
          </div>
        </div>
        {mine?.body && <p className="font-display text-xl leading-snug text-ink-0 text-pretty">&ldquo;{mine.body}&rdquo;</p>}
        {seen ? (
          <Link href={titlePath(title.itemType, title.itemId, title.itemName)} className={`${pill} font-medium text-ink-0 ring-line-strong`}>
            {mine?.body ? "Open it on its page" : "Add your words on its page"}
          </Link>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setMarking(true)} aria-haspopup="dialog" className={`${pill} font-semibold text-ink-0 ring-ink-0`}>
                <Clock className="size-4 shrink-0" aria-hidden />
                Watch later
              </button>
              <button type="button" onClick={() => details.open(null)} aria-haspopup="dialog" className={`${pill} font-medium text-ink-0 ring-line-strong`}>
                <PencilLine className="size-4 shrink-0" aria-hidden />
                Seen it? Log it
              </button>
            </div>
            <p className="text-sm text-ink-500">Once you log it, your words sit here beside {author.username}&apos;s.</p>
          </>
        )}
      </div>
      {marking && <MarkSheet title={mark} onClose={() => setMarking(false)} />}
      {details.sheet}
    </section>
  );
}

/** What others wrote about the same title, newest first. */
export function AlsoOn({ title, author }: { title: Title; author: Author }) {
  const { data } = useTakes(title);
  const others = (data?.others ?? []).filter((t) => t.username !== author.username).slice(0, 4);
  if (!others.length) return null;
  return (
    <section aria-labelledby="also-on" className="flex flex-col gap-3">
      <h2 id="also-on" className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">
        Also on {title.itemName}
      </h2>
      <ul className="flex flex-col gap-2.5">
        {others.map((t) => (
          <li key={`${t.username}:${t.updatedAt}`} className="flex items-start gap-3 rounded-card border border-line bg-raised p-3.5">
            <Link href={profilePath(t.username)} tabIndex={-1} aria-hidden className="shrink-0">
              <Avatar src={t.avatarUrl} name={t.username} size={36} />
            </Link>
            <div className="min-w-0">
              <p className="text-sm text-ink-400">
                <Link href={profilePath(t.username)} className="font-semibold text-ink-0 hover:underline">
                  {t.username}
                </Link>
                {t.score != null && (
                  <>
                    {" · "}
                    <span className="font-medium text-accent">{formatStars(t.score)}</span>
                  </>
                )}
              </p>
              <p className="mt-0.5 line-clamp-4 font-display text-lg leading-snug text-ink-300 text-pretty">&ldquo;{t.body}&rdquo;</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
