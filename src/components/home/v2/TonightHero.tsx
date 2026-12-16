"use client";

import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { tonightHref } from "@/lib/people/tonight";
import { names } from "@/lib/people/home";
import type { RoomPerson } from "@/lib/db/rooms";
import type { PersonViewing } from "@/lib/db/peopleActivity";
import { Hero } from "./parts";
import type { TonightPick } from "./picks";

/**
 * Tonight (Home board, the evening): only when it's real — a title on your
 * Watch later and on someone close's, or one you lined up for tonight with
 * them (./picks.ts). It opens Decide with that person already in; until the
 * Decide duel is rebuilt (BUILD_PLAN.md phase 5) that's `/app/tonight`.
 *
 * What the board shows and the data can't yet — the running time, "done by
 * 11:47", the service it's on — is left out rather than guessed.
 */
export default function TonightHero({
  pick,
  me,
  week,
  people,
}: {
  pick: TonightPick;
  me: { username: string; avatarUrl: string | null } | null;
  /** Your people's week (Home's own read): who else here logged this title lately. */
  week: PersonViewing[];
  people: Map<string, RoomPerson>;
}) {
  const { save, person } = pick;
  const href = titlePath(save.itemType, save.itemId, save.itemName);
  const now = new Date();
  const when = `${now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · ${now.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}`;
  const title =
    pick.why === "linedUp" ? (
      <>
        You lined up <span className="italic">{save.itemName}</span> with {person.username} for tonight
      </>
    ) : (
      <>
        You and {person.username} both have <span className="italic">{save.itemName}</span> on Watch later
      </>
    );
  // Others of your people who logged it this week, by name — never a count.
  const others = [...new Set(week.filter((v) => v.itemId === save.itemId && v.itemType === save.itemType && v.userId !== person.id).map((v) => v.userId))]
    .map((id) => people.get(id)?.username)
    .filter((n): n is string => !!n);

  return (
    <Hero poster={getPosterUrl(save.imageUrl, "w500")} eyebrow={`Tonight · ${when}`} title={title} name={save.itemName} href={href} labelledBy="tonight">
      <div className="mt-4 flex items-center gap-3">
        <Faces people={[{ username: person.username, avatarUrl: person.avatarUrl }, ...(me ? [me] : [])]} size={32} />
        <p className="text-sm text-ink-300 sm:text-base">
          {pick.why === "withYou" ? `${person.username} saved it to watch with you.` : pick.why === "linedUp" ? "It's on for tonight." : save.note ? <>Your note: “{save.note}”</> : `It's on ${person.username}'s Watch later too.`}
          {others.length > 0 && ` ${names(others)} watched it this week.`}
        </p>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={tonightHref([person.username])} className="btn-primary min-h-11">
          Decide with {person.username}
        </Link>
        <Link href={href} className="btn-secondary min-h-11">
          {save.itemType === "tv" ? "Open the series" : "Open the film"}
        </Link>
      </div>
      <p className="mt-4 max-w-read text-sm text-ink-400">
        Decide with {person.username} opens Tonight with {person.username} already in it. Say how long you&apos;ve got and it picks one you&apos;ll both like.
      </p>
    </Hero>
  );
}
