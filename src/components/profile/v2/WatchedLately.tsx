"use client";

import Link from "@components/ui/AppLink";
import Rail from "@components/ds/Rail";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import { watchedLabel } from "@components/rooms/time";
import type { LatelyEntry } from "@/lib/people/lately";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/**
 * The last things someone watched, as posters (a profile with no dated logs).
 *
 * Most people never open the log sheet: they tap Watched on a poster, which
 * keeps the film but prints no stub. Their diary is empty and their profile
 * said so — "Nothing in their diary yet" over forty-seven films. This is what
 * they've watched, newest first, each one markable by whoever is looking.
 */
export default function WatchedLately({ entries, quick }: { entries: LatelyEntry[]; /** A visitor can mark them for themselves. */ quick: boolean }) {
  return (
    <Rail>
      <ul className="no-scrollbar relative -mx-gutter flex snap-x scroll-px-gutter gap-3 overflow-x-auto px-gutter pb-1 sm:gap-4">
        {entries.map((e) => (
          <li key={`${e.itemType}:${e.itemId}:${e.at}`} className="relative w-28 shrink-0 snap-start sm:w-36">
            <Link href={titlePath(e.itemType, e.itemId, e.itemName)} data-nav-title={e.itemName} className="group flex flex-col gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(e.imageUrl, "w342")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-control bg-hover object-cover" />
              <span className="flex flex-col gap-0.5">
                <span className="line-clamp-2 text-sm font-semibold leading-snug text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4">{e.itemName}</span>
                <span className="font-mono text-xs uppercase tracking-wide text-ink-500">{watchedLabel(e.day)}</span>
              </span>
            </Link>
            {quick && <QuickMarkButton title={{ itemId: e.itemId, itemType: e.itemType, itemName: e.itemName, imageUrl: e.imageUrl }} className="absolute right-1.5 top-1.5" />}
          </li>
        ))}
      </ul>
    </Rail>
  );
}
