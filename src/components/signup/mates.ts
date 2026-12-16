/**
 * Who shares a favourite with you, and which: pure, so the first run's "People
 * who love what you love" can be tested without a database (people.ts reads).
 */
export type Title = { item_id: string; item_type: string; item_name: string | null };

/** Group the matches by person, keeping the first title each shares, in the order of your four. */
export function matesFrom(titles: Title[], rows: { user_id: string; item_id: string; item_type: string }[], me: string): Map<string, string> {
  const order = new Map(titles.map((t, i) => [`${t.item_type}:${t.item_id}`, i]));
  const name = new Map(titles.map((t) => [`${t.item_type}:${t.item_id}`, t.item_name ?? ""]));
  const best = new Map<string, { at: number; title: string }>();
  for (const r of rows) {
    const k = `${r.item_type}:${r.item_id}`;
    if (r.user_id === me || !order.has(k) || !name.get(k)) continue;
    const at = order.get(k)!;
    const cur = best.get(r.user_id);
    if (!cur || at < cur.at) best.set(r.user_id, { at, title: name.get(k)! });
  }
  return new Map([...best.entries()].sort((a, b) => a[1].at - b[1].at).map(([id, v]) => [id, `loves ${v.title} too`]));
}
