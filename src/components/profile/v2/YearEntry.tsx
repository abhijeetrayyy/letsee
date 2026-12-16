"use client";

import { useState } from "react";
import useSWR from "swr";
import { Play } from "lucide-react";
import Link from "@components/ui/AppLink";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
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
    <section id="year" aria-label={`Your ${copy.year}`} className="flex scroll-mt-20 flex-col gap-5 lg:flex-row">
      <Link href={base} data-theme="dark" className="flex min-w-0 flex-col gap-7 rounded-card bg-page p-6 text-ink-0 transition-opacity hover:opacity-95 sm:flex-row sm:p-8 lg:flex-3">
        <span className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="font-mono text-xs uppercase tracking-wider text-accent">{copy.eyebrow}</span>
          <span className="font-display text-4xl leading-tight">Your year, as a story</span>
          <span className="text-sm leading-relaxed text-ink-400">{copy.lead}</span>
          <span className="flex-1" />
          <span className="mt-2 inline-flex h-11 items-center gap-2 self-start rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900">
            <Play className="size-4 fill-current" aria-hidden />
            {copy.play}
          </span>
        </span>
        {posters.length >= 3 && (
          <span aria-hidden className="grid shrink-0 grid-cols-3 content-center gap-2 sm:w-56">
            {posters.slice(0, posters.length >= 6 ? 6 : 3).map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={getPosterUrl(p, "w154")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
            ))}
          </span>
        )}
      </Link>
      <Link href={`${base}#card`} className="flex min-w-0 flex-col gap-2 rounded-card border border-line bg-raised p-6 transition-colors hover:bg-hover sm:p-7 lg:flex-2">
        <span className="font-mono text-xs uppercase tracking-wider text-ink-500">Year card</span>
        <span className="font-display text-3xl leading-tight text-ink-0">Your year card</span>
        <span className="text-sm leading-relaxed text-ink-400">{copy.cardLead}</span>
        <span className="flex-1" />
        <span className="mt-3 text-sm font-semibold text-accent">Open your year card</span>
      </Link>
    </section>
  );
}
