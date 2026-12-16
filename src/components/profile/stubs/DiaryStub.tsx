"use client";

import toast from "react-hot-toast";
import { Share2 } from "lucide-react";
import Link from "@components/ui/AppLink";
import Stub from "@components/ds/Stub";
import { offerLink } from "@components/ds/offerLink";
import { createViewingLink } from "@/lib/db/shareLinks";
import { passLinkUrl } from "@/lib/people/invite";
import { stubLine, stubPeople, stubStamp } from "@/lib/profile/stubBook";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import type { DiaryEntry } from "@/utils/viewings";

type Entry = DiaryEntry & { itemName: string; imageUrl: string | null };

/**
 * One viewing as a stub, in the profile's diary and in the stub book alike:
 * the poster, the line ("Film · at the cinema"), the day in the stamp, who was
 * there as faces, the dark ticket for a cinema and *Seen again* for a rewatch.
 * The stub opens the title; the owner can also send the night as a link.
 */
export default function DiaryStub({ entry, isOwner, lazy = true }: { entry: Entry; isOwner: boolean; lazy?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <Link
        href={titlePath(entry.itemType, entry.itemId, entry.itemName)}
        className="block min-w-0 flex-1 rounded-card transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Stub
          size="compact"
          title={entry.itemName}
          poster={getPosterUrl(entry.imageUrl, "w154")}
          meta={stubLine(entry)}
          date={stubStamp(entry.watchedOn)}
          people={stubPeople(entry)}
          cinema={entry.place === "cinema"}
          again={entry.rewatch}
          lazy={lazy}
        />
      </Link>
      {isOwner && (
        <button
          type="button"
          onClick={() => void shareNight(entry.id, entry.itemName)}
          aria-label={`Share this night: ${entry.itemName}`}
          title="Share this night"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-ink-0"
        >
          <Share2 className="size-4" aria-hidden />
        </button>
      )}
    </li>
  );
}

/**
 * One night, as a link for anyone (migration 109): the title, the day, and how
 * many were there — never who.
 */
async function shareNight(viewingId: number, name: string) {
  const { token, error } = await createViewingLink(viewingId);
  if (!token) {
    toast.error(error ?? "Couldn't make the link.");
    return;
  }
  await offerLink({ title: name, text: `I watched ${name}.`, url: passLinkUrl(token) }, "Link copied. It works for 30 days.");
}
