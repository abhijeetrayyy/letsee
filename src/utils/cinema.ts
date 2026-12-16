/**
 * How to label a film from TMDB's "now playing" for a region. The list runs a
 * few days ahead of release, so a film can be listed before it opens in that
 * country: say when it opens rather than claiming it's showing.
 */
export function opensLabel(releaseDate: string | null | undefined, today: string = localToday()): string | null {
  if (!releaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) || releaseDate <= today) return null;
  const d = new Date(`${releaseDate}T12:00:00Z`);
  return `Opens ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`;
}

function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
