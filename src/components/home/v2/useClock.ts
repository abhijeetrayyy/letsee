"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

function onMinute(change: () => void) {
  let timer = setTimeout(function tick() {
    change();
    timer = setTimeout(tick, MINUTE - (Date.now() % MINUTE));
  }, MINUTE - (Date.now() % MINUTE));
  return () => clearTimeout(timer);
}

/**
 * The time to the minute, for the clocks Home shows ("Tonight · Wed 16 Dec ·
 * 8:40 pm", "done by 11:47"): a page left open doesn't go on saying 8:40.
 * Nothing on the server or in the first render, where the reader's clock
 * isn't known.
 */
export function useClock(): Date | null {
  const minute = useSyncExternalStore(
    onMinute,
    () => Math.floor(Date.now() / MINUTE),
    () => null,
  );
  return minute === null ? null : new Date(minute * MINUTE);
}

const WIDE = "(min-width: 48rem)";

/**
 * Whether the window is as wide as the desktop bar needs. Home's film runs up
 * under that bar; on a phone it is a card below the bar. False on the server.
 */
export function useWide(): boolean {
  return useSyncExternalStore(
    (change) => {
      const q = window.matchMedia(WIDE);
      q.addEventListener("change", change);
      return () => q.removeEventListener("change", change);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
