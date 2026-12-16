"use client";

import useSWR from "swr";
import type { PersonWorkResponse } from "@/app/api/person-work/route";

/** At most this many people are looked up for one page (BUILD_PLAN.md phase 1: "at most twelve lookups"). */
export const PEOPLE_LOOKUPS = 12;

/**
 * One request per person per tab. The route's answer is cached at the CDN
 * (s-maxage only, so the browser doesn't keep it); this keeps it for the
 * session, so the director asked for by Why this, Who made it and Faces you
 * know is one request, and so is the next title they're in.
 */
const inFlight = new Map<number, Promise<PersonWorkResponse | null>>();

function fetchWork(id: number): Promise<PersonWorkResponse | null> {
  const hit = inFlight.get(id);
  if (hit) return hit;
  const once = () =>
    fetch(`/api/person-work?id=${id}`)
      .then((r) => (r.ok ? (r.json() as Promise<PersonWorkResponse>) : null))
      .catch(() => null);
  // A page asks for up to twelve people at once, and TMDB sometimes drops one
  // of a burst (the route answers 502). One retry a moment later keeps that
  // person's films on the shelf instead of quietly missing.
  const p = once()
    .then((v) => v ?? new Promise<PersonWorkResponse | null>((done) => setTimeout(() => void once().then(done), 900)))
    .then((v) => {
      // A failure isn't remembered: the next section to ask tries again.
      if (!v) inFlight.delete(id);
      return v;
    });
  inFlight.set(id, p);
  return p;
}

/**
 * Several people's work, for Faces you know, Why this for you and Who made it.
 *
 * Each person is one `/api/person-work` read, cached at the edge per person
 * and shared by every user and every title they're in — so twelve faces cost
 * twelve CDN hits, not twelve TMDB calls. Nothing is asked until `enabled`:
 * the callers wait for first paint and for their section to come near the
 * screen.
 */
export function usePeopleWork(ids: number[], enabled: boolean): { work: Map<number, PersonWorkResponse>; loaded: boolean } {
  const list = [...new Set(ids)].slice(0, PEOPLE_LOOKUPS);
  const { data } = useSWR(
    enabled && list.length ? ["people-work", ...list] : null,
    async () => {
      const rows = await Promise.all(list.map(async (id) => [id, await fetchWork(id)] as const));
      return new Map(rows.filter((r): r is readonly [number, PersonWorkResponse] => !!r[1]));
    },
    { revalidateOnFocus: false, revalidateIfStale: false },
  );
  return { work: data ?? new Map(), loaded: data !== undefined || list.length === 0 };
}
