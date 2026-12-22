"use client";

import { useEffect, useSyncExternalStore } from "react";
import TitleTalk from "@components/takes/TitleTalk";
import EpisodePeople from "./EpisodePeople";

/**
 * "Log it with words" in the band and the box it opens, further down, are two
 * components on a server page. This holds which episode asked, so the box
 * opens ready to type in once the episode is marked.
 */
const asked = new Set<string>();
const listeners = new Set<() => void>();
const keyOf = (showId: string, s: number, e: number) => `${showId}:${s}:${e}`;

export function writeAboutEpisode(showId: string, seasonNumber: number, episodeNumber: number) {
  asked.add(keyOf(showId, seasonNumber, episodeNumber));
  listeners.forEach((l) => l());
  // After the gate has opened and the section is on the page: bringing it near
  // is what loads your take, and the box takes focus when it arrives.
  setTimeout(() => {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(TALK_ID)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, 60);
}

const TALK_ID = "ep-takes";
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Your rating and words for one episode, then everyone else's. It sits behind the page's gate until you've watched it. */
export default function EpisodeTalk({ showId, seasonNumber, episodeNumber, name }: { showId: string; seasonNumber: number; episodeNumber: number; name: string }) {
  const key = keyOf(showId, seasonNumber, episodeNumber);
  const writing = useSyncExternalStore(subscribe, () => asked.has(key), () => false);
  // Asked once, for this visit to the page: coming back later doesn't open the box again.
  useEffect(() => () => void asked.delete(key), [key]);
  return (
    <section id={TALK_ID} aria-labelledby="ep-takes-h" className="scroll-mt-20 space-y-4">
      <h2 id="ep-takes-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
        Takes
      </h2>
      <EpisodePeople showId={showId} seasonNumber={seasonNumber} episodeNumber={episodeNumber} />
      <TitleTalk itemId={showId} itemType="tv" scope="episode" seasonNumber={seasonNumber} episodeNumber={episodeNumber} itemName={name} startWriting={writing} />
    </section>
  );
}
