"use client";

import { createPortal } from "react-dom";
import { useSyncExternalStore } from "react";

/**
 * One or two controls a page puts in the phone's top bar (FilmPhone's pass
 * button, SeriesPhone's shield, HomePhone's clock and search). The bar is the
 * shell's; this drops them into its slot, so nothing is drawn twice and a
 * page that has none leaves the bar as it was. Nothing on wider screens,
 * where the bar is hidden.
 *
 * `<PhoneBar><button className="bar-disc grid size-11 …">…</button></PhoneBar>`:
 * `bar-disc` gives a round control its own ground while the bar is over film.
 */
export default function PhoneBar({ children }: { children: React.ReactNode }) {
  const slot = useSyncExternalStore(
    () => () => {},
    () => document.getElementById("phone-bar-slot"),
    () => null,
  );
  return slot ? createPortal(children, slot) : null;
}
