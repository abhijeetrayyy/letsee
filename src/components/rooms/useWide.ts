"use client";

import { useSyncExternalStore } from "react";

/** Room for the list and a room side by side (Tailwind's `lg`). */
export const WIDE = "(min-width: 64rem)";

const subscribe = (changed: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", changed);
  return () => mq.removeEventListener("change", changed);
};

/**
 * Whether the window is wide enough for the two-part People panel. False on
 * the server and the first paint, so nothing that reads — a room, or the list
 * beside one — is mounted on a screen that won't show it.
 */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
