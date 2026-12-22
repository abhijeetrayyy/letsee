/**
 * Your four, as four numbered slots (board PickFour). Tapping a poster fills
 * the next empty slot and the poster shows its number; tapping it again takes
 * it out; tapping a filled slot empties it. Nothing moves when one comes out:
 * the gap stays where it was, and the next poster fills it. Plain functions,
 * tested in tests/unit/four-slots.test.ts.
 */
export type FourTitle = { itemId: string; itemType: "movie" | "tv"; name: string; posterPath: string | null; year?: number | null };
export type Slots = (FourTitle | null)[];

export const EMPTY_FOUR: Slots = [null, null, null, null];

const same = (a: FourTitle | null, b: FourTitle) => !!a && a.itemId === b.itemId && a.itemType === b.itemType;

export function slotOf(slots: Slots, t: FourTitle): number {
  return slots.findIndex((s) => same(s, t));
}

/** A tap on a poster: in your four, it comes out; otherwise it fills the first empty slot. `full` when there was none. */
export function tapPoster(slots: Slots, t: FourTitle): { slots: Slots; full: boolean } {
  const at = slotOf(slots, t);
  if (at >= 0) return { slots: slots.map((s, i) => (i === at ? null : s)), full: false };
  const free = slots.findIndex((s) => !s);
  if (free < 0) return { slots, full: true };
  return { slots: slots.map((s, i) => (i === free ? t : s)), full: false };
}

/** A tap on a slot: a filled one empties. */
export function tapSlot(slots: Slots, i: number): Slots {
  return slots.map((s, n) => (n === i ? null : s));
}

export function picked(slots: Slots): number {
  return slots.filter(Boolean).length;
}

/** The line under "Your favourite four". */
export function fourHint(slots: Slots, full: boolean): string {
  if (full) return "Your four are full. Tap a slot up here to make room, then pick again.";
  if (picked(slots) === 4) return "That's your four. Tap a slot to swap one out.";
  return "Tap posters in the order you want them. Tap a slot to empty it.";
}

/** What the step's button says: "Continue" with four, "Pick 2 more" before. */
export function fourButton(slots: Slots): { ready: boolean; label: string; status: string } {
  const n = picked(slots);
  const left = 4 - n;
  return {
    ready: n === 4,
    label: n === 4 ? "Continue" : left === 1 ? "Pick one more" : `Pick ${left} more`,
    status: n === 4 ? "Change them any time from your profile." : `${n} of 4 picked`,
  };
}

/** The four in slot order, gaps closed: what's saved as positions 1 to n. */
export function inOrder(slots: Slots): FourTitle[] {
  return slots.filter((s): s is FourTitle => !!s);
}
