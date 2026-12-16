/**
 * When Home says "Your 2026 is ready": from 15 December to 15 January, in
 * the device's own calendar, about the year that is ending or just ended.
 * The rest of the year the story is still there on the profile; Home just
 * doesn't bring it up.
 */
export function readyYear(now: Date): number | null {
  const month = now.getMonth();
  const day = now.getDate();
  if (month === 11 && day >= 15) return now.getFullYear();
  if (month === 0 && day <= 15) return now.getFullYear() - 1;
  return null;
}
