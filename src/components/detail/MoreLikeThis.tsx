"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import { titlePath } from "@/utils/urls";
import { useInView } from "@/hooks/useInView";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useMediaInteraction } from "@/app/contextAPI/MediaInteractionProvider";
import { supabase } from "@/utils/supabase/client";
import { communityFrom, communityReason, type RelatedItem } from "@/utils/related";
import { fansAlsoLove } from "@/lib/db/fans";
import { filterLabel, kindLabel, KIND_ORDER, moreLikeThis, type MoreItem, type RelatedKind } from "@/utils/title/related";
import { usePeopleWork } from "@components/detail/usePeopleWork";

/**
 * More like this, and why (Main, FilmPhone, Series boards). Every card says why
 * it's here, over its poster; the chips filter by that reason; nothing you've already seen is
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
  const [more, setMore] = useState(false);
  const kinds = KIND_ORDER.filter((k) => all.some((i) => i.kind === k));
  const list = filter === "all" ? all : all.filter((i) => i.kind === filter);

  if (all.length === 0) return <section ref={ref} aria-hidden className="min-h-px" />;

  return (
    <section ref={ref} id="more" aria-labelledby="more-h" className="mx-auto w-full max-w-app scroll-mt-24 px-gutter pb-16">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3 sm:mb-5">
        <div>
          <h2 id="more-h" className="font-display text-2xl text-ink-0 sm:text-3xl">
            More like this, and why
          </h2>
          <p className="mt-1 text-sm text-ink-400 sm:text-base">Each one is here for a reason you can see.{isAuthenticated ? " None of them are in your diary yet." : ""}</p>
        </div>
        {kinds.length > 1 && (
          // A phone gets the filters once it has asked for the rest of the list.
          <div role="group" aria-label="Filter by reason" className={`no-scrollbar -mx-gutter max-w-full gap-2 overflow-x-auto px-gutter max-sm:max-w-none sm:mx-0 sm:flex sm:px-0 ${more ? "flex" : "hidden"}`}>
            {(["all", ...kinds] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={`inline-flex h-11 shrink-0 items-center rounded-full px-3.5 text-sm transition-colors pointer-fine:h-9 ${
                  filter === k ? "bg-inverse font-medium text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
                }`}
              >
                {k === "all" ? "All" : filterLabel(k)}
              </button>
            ))}
          </div>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-x-3.5 gap-y-5 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-6">
        {list.map((item, i) => (
          <li key={`${item.type}:${item.id}`} className={`min-w-0 ${more || i < ON_PHONE ? "" : i < IN_ROW ? "max-sm:hidden" : "hidden"}`}>
            <Card item={item} label={kindLabel(item.kind, seed.mediaType)} />
          </li>
        ))}
      </ul>
      {!more && list.length > ON_PHONE && (
        <button type="button" onClick={() => setMore(true)} className={`btn-secondary mt-6 h-11 ${list.length > IN_ROW ? "" : "sm:hidden"}`}>
          Show more
        </button>
      )}
    </section>
  );
}

/** Four on a phone, one row of six on a wide screen (FilmPhone, Main); the rest a press away. */
const ON_PHONE = 4;
const IN_ROW = 6;

/** The server's sentence says how many themes and whose; the label over the poster already says that, so this keeps only which. */
function why(item: MoreItem): string {
  if (item.kind !== "themes") return item.reason;
  const at = item.reason.lastIndexOf(", including ");
  if (at < 0) return item.reason;
  const named = item.reason
    .slice(at + ", including ".length)
    .replace("based on novel or book", "based on a book")
    .replace(/, ([a-z])/g, (_, c: string) => `, ${c.toUpperCase()}`)
    .replace(" and ", ", ");
  return named.charAt(0).toUpperCase() + named.slice(1);
}

/** Why it's here, over the poster; the title and its year; one line of the reason. */
function Card({ item, label }: { item: MoreItem; label: string }) {
  const poster = item.adult && !item.imageUrl ? "/pixeled.webp" : (item.imageUrl ?? (item.posterPath ? `https://image.tmdb.org/t/p/w342${item.posterPath}` : "/no-photo.svg"));
  return (
    <div className="relative">
      <Link href={titlePath(item.type, item.id, item.title)} data-nav-title={item.title} className="group block">
        <span className="mb-1.5 block font-mono text-xs uppercase tracking-wide text-accent sm:mb-2">{label}</span>
        <span className="block aspect-2/3 overflow-hidden rounded-control bg-hover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-opacity group-hover:opacity-90" />
        </span>
        <span className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4 sm:text-base sm:leading-snug">
          {item.title}
          {item.year && <span className="font-normal text-ink-500"> {item.year}</span>}
        </span>
        <span className="mt-1 line-clamp-2 text-sm leading-snug text-ink-400 max-sm:hidden">{why(item)}</span>
      </Link>
      <QuickMarkButton
        title={{ itemId: String(item.id), itemType: item.type, itemName: item.title, imageUrl: item.imageUrl ?? (item.posterPath ? `https://image.tmdb.org/t/p/w342${item.posterPath}` : null), adult: item.adult }}
        className="absolute right-1.5 top-7.5"
      />
    </div>
  );
}
