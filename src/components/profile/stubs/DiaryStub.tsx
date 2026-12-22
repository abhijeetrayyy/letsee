"use client";

import toast from "react-hot-toast";
import { Share2 } from "lucide-react";
import Link from "@components/ui/AppLink";
import Stub from "@components/ds/Stub";
import { offerLink } from "@components/ds/offerLink";
import { createViewingLink } from "@/lib/db/shareLinks";
import { passLinkUrl } from "@/lib/people/invite";
import { stubWith } from "@/lib/people/stub";
import { stubLine, stubPeople, stubStamp } from "@/lib/profile/stubBook";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import type { DiaryEntry } from "@/utils/viewings";

type Entry = DiaryEntry & { itemName: string; imageUrl: string | null };

/**
 * One viewing as a stub, in the profile's diary and in the stub book alike:
 * the day large at the left, the poster, the line ("Film · at the cinema"),
 * who was there, the dark ticket for a cinema and *Seen again* for a rewatch.
 * The stub opens the title; the owner can also send the night as a link, from
 * a quiet button on the ticket itself.
 */
export default function DiaryStub({
  entry,
  isOwner,
  detail,
  lazy = true,
  share = "always",
}: {
  entry: Entry;
  isOwner: boolean;
  /** The line under the title when nobody else was there (stubDetails). */
  detail?: string | null;
  lazy?: boolean;
  /** `hover`: with a mouse, only as you point at the stub, and not on a touch screen (the stub book has it there). */
  share?: "always" | "hover";
}) {
  const people = stubPeople(entry);
  // Someone who isn't on letsee is named in words; the ticket still admits them.
  const named = entry.companions.filter((c) => !c.username && !c.userId && c.name).map((c) => c.name as string);
  const cinema = entry.place === "cinema";
  return (
    <li className="group relative min-w-0">
      <Link
        href={titlePath(entry.itemType, entry.itemId, entry.itemName)}
        className="block h-full rounded-control transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Stub
          size="compact"
          title={entry.itemName}
          poster={getPosterUrl(entry.imageUrl, "w154")}
          meta={stubLine({ ...entry, companions: [] })}
          detail={stubWith(named) || detail}
          date={stubStamp(entry.watchedOn)}
          people={people}
          admits={people.length + named.length + 1}
          cinema={cinema}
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
          className={`absolute bottom-0 right-0 size-11 place-items-center rounded-full transition-opacity hover:text-ink-0 focus-visible:opacity-100 ${cinema ? "text-ink-900" : "text-ink-500"} ${
            share === "hover" ? "hidden pointer-fine:grid pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100" : "grid"
          }`}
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
