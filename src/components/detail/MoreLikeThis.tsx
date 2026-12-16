"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import TitleCard from "@components/ds/TitleCard";
import { useInView } from "@/hooks/useInView";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { supabase } from "@/utils/supabase/client";
import { communityFrom, communityReason, type RelatedItem } from "@/utils/related";
import { fansAlsoLove } from "@/lib/db/fans";
import { filterLabel, kindLabel, KIND_ORDER, moreLikeThis, type RelatedKind } from "@/utils/title/related";
import { usePeopleWork } from "@components/detail/usePeopleWork";

/**
 * More like this, and why (Main, Series boards). Every card says why it's
 * here; the chips filter by that reason; nothing you've already seen is
 * shown. The extra reads — the audience overlap, the fans' favourites, the
 * maker's work — wait until the section is a screen away.
 */
export default function MoreLikeThis({
  items,
  seed,
  maker,
}: {
  items: RelatedItem[];
  seed: { id: number; mediaType: "movie" | "tv"; title: string };
  maker: { id: number; name: string; role: "director" | "creator" } | null;
}) {
  const { ref, inView } = useInView<HTMLElement>();
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const { state, isAuthenticated } = useMediaInteraction();

  const { data: community } = useSWR(
    inView ? ["related-audience", seed.mediaType, seed.id] : null,
    async () => {
      const { data } = await supabase.rpc("related_by_audience", { p_item_id: String(seed.id), p_item_type: seed.mediaType, p_limit: 200 });
      return communityFrom(data) ?? null;
    },
    { revalidateOnFocus: false },
  );
  const { data: fans } = useSWR(inView && status !== "loading" ? ["fans-also-love", seed.mediaType, String(seed.id), me] : null, () => fansAlsoLove(String(seed.id), seed.mediaType, me), {
    revalidateOnFocus: false,
  });
  const { work } = usePeopleWork(maker ? [maker.id] : [], inView);

  const all = useMemo(() => {
    const byId = new Map<number, string>();
    if (community) for (const [id, co] of community.byId) byId.set(id, communityReason(seed.title, co, community.seedWatchers));
    const w = maker ? work.get(maker.id) : undefined;
    return moreLikeThis({
      current: { id: seed.id, type: seed.mediaType },
      server: items,
      community: byId,
      maker: maker && w ? { name: maker.name, role: maker.role, work: maker.role === "director" ? w.directed : w.created } : null,
      loved: fans?.picks,
      marks: isAuthenticated ? state : null,
    });
  }, [community, fans, items, maker, work, seed, isAuthenticated, state]);

  const [filter, setFilter] = useState<RelatedKind | "all">("all");
  const kinds = KIND_ORDER.filter((k) => all.some((i) => i.kind === k));
  const shown = filter === "all" ? all : all.filter((i) => i.kind === filter);

  if (all.length === 0) return <section ref={ref} aria-hidden className="min-h-px" />;

  return (
    <section ref={ref} id="more" aria-labelledby="more-h" className="mx-auto w-full max-w-app scroll-mt-24 px-4 pb-16 sm:px-6 lg:px-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="more-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            More like this, and why
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            Each one is here for a reason you can see.{isAuthenticated ? " None of them are in your diary yet." : ""}
          </p>
        </div>
        {kinds.length > 1 && (
          <div role="group" aria-label="Filter by reason" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {(["all", ...kinds] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={`inline-flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors ${
                  filter === k ? "bg-ink-0 text-page" : "text-ink-200 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
                }`}
              >
                {k === "all" ? "All" : filterLabel(k)}
              </button>
            ))}
          </div>
        )}
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
        {shown.map((item) => (
          <li key={`${item.type}:${item.id}`} className="w-36 shrink-0 snap-start md:w-auto md:min-w-0">
            <span className="mb-1.5 block font-mono text-xs uppercase tracking-wide text-ink-500">{kindLabel(item.kind, seed.mediaType)}</span>
            <TitleCard id={item.id} title={item.title} mediaType={item.type} posterPath={item.posterPath} imageUrl={item.imageUrl ?? undefined} adult={item.adult} year={item.year ?? undefined} />
            <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-ink-400">{item.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
