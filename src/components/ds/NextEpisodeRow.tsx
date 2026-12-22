"use client";

import { useContext, useState } from "react";
import toast from "react-hot-toast";
import { Check, LoaderCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { markToast } from "@components/ds/markToast";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/**
 * The next episode of a series you're on, in the Log it sheet (board
 * LogSearch): the row opens the series, and its check marks the episode in
 * one tap, with Undo. It reads and writes the same cache as Home's queue
 * (`/api/continue-watching`), so a show ticked here has moved on there too.
 */
export type Episode = {
  show_id: string;
  show_name: string;
  poster_path: string | null;
  next_season: number | null;
  next_episode: number | null;
  is_caught_up: boolean;
  up_next: { s: number; e: number }[];
  can_mark_next: boolean;
  waiting: boolean;
  waiting_label: string | null;
};

export const episodesFetcher = (url: string) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : { items: [] }));

/** The bulk route upserts, so a double tap or a retry can never un-mark an episode. */
const write = (showId: string, ep: { s: number; e: number }, action: "mark" | "unmark") =>
  fetch("/api/watched-episodes-bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ showId, episodes: [{ season_number: ep.s, episode_number: ep.e }], action }),
  }).catch(() => null);

export default function NextEpisodeRow({
  episode,
  all,
  onMarked,
  onSettled,
  onOpen,
}: {
  episode: Episode;
  all: Episode[];
  /** The list with this show moved on one, before the write lands. */
  onMarked: (next: { items: Episode[] }) => void;
  /** After it lands, fails or is undone: read the list again. Only the server knows whether the new next episode has aired. */
  onSettled: () => void;
  onOpen: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const { refreshPreferences } = useContext(UserPrefrenceContext);
  const next = episode.up_next?.[0];
  if (!next) return null;

  const mark = async () => {
    if (busy) return;
    setBusy(true);
    onMarked({
      items: all.map((i) =>
        i.show_id === episode.show_id
          ? { ...i, up_next: i.up_next.slice(1), next_season: i.up_next[1]?.s ?? null, next_episode: i.up_next[1]?.e ?? null, is_caught_up: i.up_next.length <= 1 }
          : i,
      ),
    });
    const res = await write(episode.show_id, next, "mark");
    setBusy(false);
    onSettled();
    if (!res?.ok) {
      toast.error("That didn't save. Check your connection.");
      return;
    }
    // The last episode finishes the series: the marks everywhere follow.
    void refreshPreferences();
    markToast({
      text: `Marked ${episode.show_name} S${next.s} E${next.e}`,
      undo: async () => {
        const back = await write(episode.show_id, next, "unmark");
        if (!back?.ok) toast.error("Couldn't undo that.");
        onSettled();
        void refreshPreferences();
      },
    });
  };

  return (
    <li className="flex items-center gap-3.5">
      <Link href={titlePath("tv", episode.show_id, episode.show_name)} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-control py-2.5 transition-colors hover:bg-hover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(episode.poster_path, "w154")} alt="" decoding="async" className="aspect-2/3 w-12 shrink-0 rounded-media bg-hover object-cover" />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block font-mono text-xs uppercase tracking-wider text-accent">Next up</span>
          <strong className="block text-base font-semibold text-ink-0">
            {episode.show_name} S{next.s} E{next.e}
          </strong>
          <span className="block text-sm text-ink-400">Series · tick it, or open it</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void mark()}
        disabled={busy}
        aria-label={`Mark season ${next.s} episode ${next.e} of ${episode.show_name} watched`}
        className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover disabled:opacity-60"
      >
        {busy ? <LoaderCircle className="size-4.5 animate-spin" aria-hidden /> : <Check className="size-4.5" aria-hidden />}
      </button>
    </li>
  );
}
