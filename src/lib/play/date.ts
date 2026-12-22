import { useSyncExternalStore } from "react";

/**
 * Puzzle days are the reader's own calendar days: today's frame is the one
 * dated today where you are, and it changes at your midnight, not the
 * server's. So the day is only ever worked out in the browser.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** yyyy-mm-dd in the local clock. */
export function localDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Re-reads the day when the tab comes back and at the next local midnight. */
function subscribe(onChange: () => void): () => void {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime() - now.getTime();
  const timer = setTimeout(onChange, midnight);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** Today's date where the reader is, or null during the server render and hydration. */
export function useLocalDay(): string | null {
  return useSyncExternalStore(subscribe, () => localDay(), () => null);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function parts(day: string): { y: number; m: number; d: number; weekday: number } {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m, d, weekday: new Date(y, m - 1, d).getDay() };
}

/** "Wednesday 16 December". */
export function dayLong(day: string): string {
  const p = parts(day);
  return `${WEEKDAYS[p.weekday]} ${p.d} ${MONTHS[p.m - 1]}`;
}

/** "16 Dec". */
export function dayShort(day: string): string {
  const p = parts(day);
  return `${p.d} ${MONTHS[p.m - 1].slice(0, 3)}`;
}

/** "Wed 16 Dec", for a phone's top line. */
export function dayTag(day: string): string {
  return `${WEEKDAYS[parts(day).weekday].slice(0, 3)} ${dayShort(day)}`;
}
