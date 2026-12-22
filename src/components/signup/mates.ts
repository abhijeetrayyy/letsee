/**
 * Who shares a favourite with you, and which: pure, so the first run's "People
 * who love what you love" can be tested without a database (people.ts reads).
 */
export type Title = { item_id: string; item_type: string; item_name: string | null; image_url?: string | null };

/** Group the matches by person, keeping the first title each shares, in the order of your four. */
export function sharedTitles(titles: Title[], rows: { user_id: string; item_id: string; item_type: string }[], me: string): Map<string, Title> {
  const at = new Map(titles.flatMap((t, i) => (t.item_name ? [[`${t.item_type}:${t.item_id}`, i] as const] : [])));
  const best = new Map<string, number>();
  for (const r of rows) {
    const i = at.get(`${r.item_type}:${r.item_id}`);
    if (r.user_id === me || i === undefined) continue;
    const cur = best.get(r.user_id);
    if (cur === undefined || i < cur) best.set(r.user_id, i);
  }
  return new Map([...best.entries()].sort((a, b) => a[1] - b[1]).map(([id, i]) => [id, titles[i]]));
}

/** The reason, in words: always a title, never a number. */
export function whyLine(t: Title): string {
  return `loves ${t.item_name} too`;
}

/** Everyone who shares one, with the reason. */
export function matesFrom(titles: Title[], rows: { user_id: string; item_id: string; item_type: string }[], me: string): Map<string, string> {
  return new Map([...sharedTitles(titles, rows, me)].map(([id, t]) => [id, whyLine(t)]));
}
