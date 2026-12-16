import { normalizeQuery } from "@/utils/searchIndex";

/**
 * What you typed, exactly, beats what fuzzy matching thinks you meant: exact
 * names, then names that start with it, then ones containing it, then the
 * rest — each group kept in the order its source gave (PAGES.md §4).
 */
export function rankByName<T extends { itemName: string }>(items: T[], query: string): T[] {
  const nq = normalizeQuery(query);
  const rank = (t: T) => {
    const n = normalizeQuery(t.itemName);
    return n === nq ? 0 : n.startsWith(nq) ? 1 : n.includes(nq) ? 2 : 3;
  };
  return items
    .map((t, i) => ({ t, i, r: rank(t) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(({ t }) => t);
}

/**
 * Whether a query names a person rather than a title: every word of it starts
 * a word of their name ("bardem", "javier bard"), and they come before any
 * title with those words in TMDB's own order.
 */
export function personLeads(q: string, hits: { media_type?: string; name?: string; title?: string }[]): number {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return -1;
  const fits = (name: string) => {
    const parts = name.toLowerCase().split(/[\s-]+/);
    return words.every((w) => parts.some((p) => p.startsWith(w)));
  };
  for (let i = 0; i < Math.min(hits.length, 5); i++) {
    const h = hits[i];
    if (h.media_type === "person" && h.name && fits(h.name)) return i;
    // A title that answers the query exactly comes first: "dune" is a film before it is anyone's name.
    if ((h.media_type === "movie" || h.media_type === "tv") && (h.title ?? h.name ?? "").toLowerCase() === q.toLowerCase().trim()) return -1;
  }
  return -1;
}
