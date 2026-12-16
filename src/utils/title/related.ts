import type { RelatedItem } from "@/utils/related";
import type { WorkItem } from "@/app/api/person-work/route";
import { isSeen, type Marks } from "@/utils/title/forYou";

/**
 * More like this, with a reason on each (Main, Series boards) — the one
 * ranking for both title pages.
 *
 * Three sources, none new per view: the server's ranked list (TMDB's
 * recommendations and similar, scored on shared themes, the director and the
 * collection — utils/relatedData, streamed below the fold), the director's or
 * creator's other work (the edge-cached person-work read the page already
 * made), and what the people who love this title also love (FansAlsoLove's
 * read, and the audience overlap). Each item keeps the reason it came with;
 * this file names its kind for the filters, drops what you've already seen,
 * and interleaves the kinds so the first row isn't six of one.
 */
export type RelatedKind = "people" | "series" | "themes" | "loved" | "similar";

export const KIND_ORDER: RelatedKind[] = ["people", "themes", "loved", "series", "similar"];

export function kindLabel(kind: RelatedKind, mediaType: "movie" | "tv"): string {
  switch (kind) {
    case "people":
      return mediaType === "tv" ? "Same creator" : "Same director";
    case "series":
      return "Same series";
    case "themes":
      return "Same themes";
    case "loved":
      return "Loved together";
    default:
      return "Similar";
  }
}

/** The filter chip for a kind: people, not "same director", since a filter groups. */
export function filterLabel(kind: RelatedKind): string {
  return kind === "people" ? "Same people" : kind === "series" ? "Same series" : kind === "themes" ? "Same themes" : kind === "loved" ? "Loved together" : "Similar";
}

/**
 * The kind of a server reason. These are the sentences `buildRelatedReason`
 * and `communityReason` write (utils/related); a test holds the two together.
 */
export function relatedKind(reason: string): RelatedKind {
  if (/^Also (directed|created) by|^Same (directed|created|by)/.test(reason)) return "people";
  if (/^Part of the |^In the same collection/.test(reason)) return "series";
  if (/^Shares \d+ theme/.test(reason)) return "themes";
  if (/^TMDB lists this/.test(reason)) return "similar";
  return "loved";
}

export type MoreItem = {
  id: number;
  type: "movie" | "tv";
  title: string;
  posterPath: string | null;
  imageUrl?: string | null;
  year: string | null;
  adult?: boolean;
  kind: RelatedKind;
  reason: string;
};

export function moreLikeThis(input: {
  current: { id: number; type: "movie" | "tv" };
  server: RelatedItem[];
  /** Server reasons replaced by the audience overlap, by id. */
  community?: Map<number, string>;
  maker?: { name: string; role: "director" | "creator"; work: WorkItem[] } | null;
  loved?: { itemId: string; itemType: "movie" | "tv"; name: string; imageUrl: string | null }[];
  marks: Marks | null;
  limit?: number;
}): MoreItem[] {
  const { current, marks } = input;
  const seen = new Set<string>([`${current.type}:${current.id}`]);
  const buckets = new Map<RelatedKind, MoreItem[]>(KIND_ORDER.map((k) => [k, []]));
  const add = (item: MoreItem) => {
    const k = `${item.type}:${item.id}`;
    if (seen.has(k)) return;
    if (marks && isSeen(marks, item.type, item.id)) return;
    seen.add(k);
    buckets.get(item.kind)!.push(item);
  };

  for (const r of input.server) {
    const community = input.community?.get(r.id);
    const reason = community ?? r.reason;
    add({
      id: r.id,
      type: r.mediaType,
      title: r.title,
      posterPath: r.posterPath,
      year: r.releaseDate ? r.releaseDate.slice(0, 4) : null,
      adult: r.adult,
      kind: community ? "loved" : relatedKind(r.reason),
      reason,
    });
  }
  if (input.maker) {
    const { name, role, work } = input.maker;
    for (const w of work.filter((x) => !x.upcoming).slice(0, 4)) {
      add({ id: w.id, type: w.type, title: w.title, posterPath: w.posterPath, year: w.year, kind: "people", reason: `Also ${role === "creator" ? "created" : "directed"} by ${name}.` });
    }
  }
  for (const p of input.loved ?? []) {
    const id = Number(p.itemId);
    if (!Number.isInteger(id)) continue;
    add({ id, type: p.itemType, title: p.name, posterPath: null, imageUrl: p.imageUrl, year: null, kind: "loved", reason: "People who love this one love it too." });
  }

  // Round-robin across kinds, in KIND_ORDER, so every reason shows early.
  const out: MoreItem[] = [];
  const limit = input.limit ?? 12;
  for (let round = 0; out.length < limit; round++) {
    let added = false;
    for (const k of KIND_ORDER) {
      const it = buckets.get(k)![round];
      if (it) {
        out.push(it);
        added = true;
        if (out.length >= limit) break;
      }
    }
    if (!added) break;
  }
  return out;
}
