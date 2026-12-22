"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowRight, Play } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useInView } from "@/hooks/useInView";
import { fetchYearCard } from "@/lib/profile/yearCardData";
import { buildYearCard } from "@/utils/yearCard";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import { cardLink } from "./ProfileSection";
import { diaryKey, fetchStrip } from "./StubStrip";
import { yearEntry } from "./profileLogic";

/** Whether someone published their year (`year_reviews.is_public`, readable when it is). */
export async function fetchYearPublic(userId: string, year: number): Promise<boolean> {
  const { data } = await supabase.from("year_reviews").select("is_public").eq("user_id", userId).eq("year", year).maybeSingle();
  return data?.is_public === true;
}
export const yearPublicKey = (userId: string, year: number) => ["year-public", userId, year] as const;

/**
 * Your 2026 and the year card, side by side (board Profile): the story as a
 * dark card with the year's posters, and the card that fills itself from your
 * diary. "Ready" from 15 December to 15 January, "so far" the rest of the
 * year. The posters are the stub strip's own read (same SWR key), so the
 * section costs nothing of its own.
 *
 * A visitor sees the year only when its owner published it, as one quiet link.
 */
export default function YearEntry({ userId, username, mine, diaryOpen }: { userId: string; username: string; mine: boolean; diaryOpen: boolean }) {
  const [copy] = useState(() => yearEntry(new Date()));
  const base = `/app/profile/${encodeURIComponent(username)}/year/${copy.year}`;
  const { data: diary } = useSWR(mine && diaryOpen ? diaryKey(userId) : null, () => fetchStrip(userId), { revalidateOnFocus: false });
  const { data: published } = useSWR(!mine ? yearPublicKey(userId, copy.year) : null, () => fetchYearPublic(userId, copy.year), { revalidateOnFocus: false });

  if (!mine) {
    if (!published) return null;
    return (
      <section id="year" aria-label={`${username}'s ${copy.year}`} className="scroll-mt-20">
        <Link href={base} className="flex items-center gap-4 rounded-card border border-line bg-raised px-5 py-4 transition-colors hover:bg-hover">
          <span className="font-mono text-xs uppercase tracking-wider text-ink-500">{copy.year}</span>
          <span className="flex-1 font-display text-xl text-ink-0">{username}&apos;s year, as a story</span>
          <Play className="size-4 fill-current text-ink-400" aria-hidden />
        </Link>
      </section>
    );
  }

  // Nothing logged yet: the stub strip above already says where to start.
  if (diary && !diary.length) return null;
  const posters = [...new Set((diary ?? []).map((d) => d.imageUrl).filter((p): p is string => !!p))].slice(0, 6);

  return (
    <section id="year" aria-label={`Your ${copy.year}`} className="flex scroll-mt-20 flex-col gap-3 sm:gap-5 lg:flex-row">
      <Link
        href={base}
        data-theme="dark"
        className="group grid min-w-0 content-start gap-x-7 gap-y-4 rounded-card bg-page p-5 text-ink-0 sm:grid-cols-2 sm:grid-rows-[1fr_auto] sm:p-8 lg:flex-3"
      >
        <span className="flex min-w-0 flex-col gap-3">
          <span className="font-mono text-xs uppercase tracking-wider text-accent">{copy.eyebrow}</span>
          <span className="font-display text-3xl font-medium leading-tight sm:text-4xl">Your year, as a story</span>
          <span className="text-sm leading-relaxed text-ink-400 sm:text-base">{copy.lead}</span>
        </span>
        {posters.length >= 3 && (
          <span aria-hidden className={`grid gap-1.5 max-sm:[&>img:nth-child(6)]:hidden sm:row-span-2 sm:w-70 sm:grid-cols-3 sm:content-center sm:gap-2 sm:justify-self-end ${posters.length >= 5 ? "grid-cols-5" : "grid-cols-3"}`}>
            {posters.slice(0, posters.length >= 6 ? 6 : 3).map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={getPosterUrl(p, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
            ))}
          </span>
        )}
        <span className="inline-flex h-11.5 items-center justify-center gap-2 self-end rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors group-hover:bg-inverse-2 sm:justify-self-start">
          <Play className="size-4 fill-current" aria-hidden />
          {copy.play}
        </span>
      </Link>
      <Link
        href={`${base}#card`}
        className="flex min-w-0 items-center gap-3.5 rounded-card border border-line bg-raised p-3.5 transition-colors hover:bg-hover sm:flex-wrap sm:items-stretch sm:gap-6 sm:p-7 lg:flex-2"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:basis-45 sm:gap-2">
          <span className="font-mono text-xs uppercase tracking-wider text-ink-500">In Play</span>
          <span className="text-base font-semibold leading-tight text-ink-0 sm:font-display sm:text-3xl sm:font-medium">Your year card</span>
          <span className="text-sm leading-snug text-ink-400 sm:text-base">{copy.cardLead}</span>
          <span className="flex-1 max-sm:hidden" />
          <span className={`${cardLink} max-sm:hidden`}>
            Open your year card
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </span>
        <CardPreview userId={userId} year={copy.year} />
      </Link>
    </section>
  );
}

/** How many squares the preview draws: two rows of four. */
const SQUARES = 8;

/**
 * A corner of the year card: up to six squares it has filled, with their
 * films, and the rest still empty. The card's own read and SWR key
 * (profile/YearCard), asked for only as this nears the screen, so opening the
 * card afterwards asks for nothing twice.
 */
function CardPreview({ userId, year }: { userId: string; year: number }) {
  const { ref, inView } = useInView<HTMLSpanElement>("200px");
  const { data } = useSWR(inView ? ["year-card", userId, year, true] : null, () => fetchYearCard(userId, year, true), { revalidateOnFocus: false });
  const squares = useMemo(() => {
    if (!data) return [];
    const open = buildYearCard(year, data.viewings, data.facts).squares.filter((s) => !s.centre);
    const filled = [...new Map(open.flatMap((s) => (s.by?.imageUrl ? [[s.by.itemId, s.by.imageUrl] as const] : []))).values()];
    return filled.slice(0, open.some((s) => !s.by) ? SQUARES - 2 : SQUARES);
  }, [data, year]);
  return (
    <span ref={ref} aria-hidden className="grid shrink-0 grid-cols-4 content-center gap-1.25 self-center rounded-control bg-page p-2 max-sm:order-first sm:gap-2 sm:self-stretch sm:p-3">
      {Array.from({ length: SQUARES }, (_, i) =>
        squares[i] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={getPosterUrl(squares[i], "w154")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-8 rounded-sm bg-hover object-cover sm:w-13" />
        ) : (
          <span key={i} className="aspect-2/3 w-8 rounded-sm border border-dashed border-line-strong sm:w-13" />
        ),
      )}
    </span>
  );
}
