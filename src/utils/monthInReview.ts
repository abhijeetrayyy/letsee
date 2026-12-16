/**
 * A month, as an address.
 *
 * The month in review (a card per month, `buildMonthInReview` and
 * `MonthInReviewCard`) was replaced by the stub book in December 2026
 * (docs/design/BUILD_PLAN.md phase 3): `/app/profile/[id]/month/yyyy-mm` now
 * opens the book at that month. What is left is the parsing those addresses
 * still need.
 */

export function monthBounds(month: string): { start: string; end: string; label: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12 || y < 2000 || y > 2100) return null;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const label = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return { start: `${m[1]}-${m[2]}-01`, end: `${m[1]}-${m[2]}-${String(last).padStart(2, "0")}`, label };
}

/** The previous calendar month as yyyy-mm, in the caller's clock. */
export function previousMonth(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
