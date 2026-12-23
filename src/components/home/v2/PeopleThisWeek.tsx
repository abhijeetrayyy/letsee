"use client";

import { useContext } from "react";
import useSWR from "swr";
import { Check } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { groupWeek, names } from "@/lib/people/home";
import type { PersonViewing } from "@/lib/db/peopleActivity";
import type { RoomPerson } from "@/lib/db/rooms";
import { getPosterUrl } from "@/utils/imageUrl";
import { formatStars, scoreToStars } from "@/utils/ratingScale";
import { titlePath } from "@/utils/urls";
import { PaperStub } from "./parts";
import { fetchWeekDetails } from "./reads";
import { dayOf } from "./WaitingCards";

/** Seven stubs and the one that says it ends: four rows of two. The rest of a busy week is a tap away in Activity. */
const SHOWN = 7;
const ACTIVITY = "/app/people/activity?scope=people";

/**
 * Your people this week (Home board): their stubs from the last seven days,
 * newest first, several people on one title as one — with what they wrote,
 * where they watched it, and where it touches you ("It's on your Watch
 * later", "You logged it too"). A finite list, and its last ticket says so.
 *
 * A week with nothing in it shows the last few things they watched instead,
 * and says so: an empty box isn't news.
 *
 * The stubs come with Home's own read (fetchPeopleActivity); the place and
 * the words are one more look for the few on screen (./reads.ts), and a stub
 * is complete without them.
 */
export default function PeopleThisWeek({ viewings, earlier, loading, people }: { viewings: PersonViewing[]; earlier: PersonViewing[]; loading: boolean; people: Map<string, RoomPerson> }) {
  const { getStatus } = useContext(UserPrefrenceContext);
  const quiet = !viewings.length && earlier.length > 0;
  const all = groupWeek(quiet ? earlier : viewings).filter((g) => g.userIds.some((id) => people.has(id)));
  const shown = all.slice(0, SHOWN);
  const asked = shown.flatMap((g) => g.userIds.map((userId) => ({ userId, itemType: g.itemType, itemId: g.itemId })));
  const { data: details } = useSWR(asked.length ? ["week-details", asked.map((a) => `${a.userId}:${a.itemType}:${a.itemId}`).join(",")] : null, () => fetchWeekDetails(asked), {
    revalidateOnFocus: false,
  });
  const more = all.length > shown.length;

  return (
    <section aria-labelledby="people-week-h">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 md:mb-5">
        <div>
          <h2 id="people-week-h" className="text-2xl text-ink-0 md:text-3xl">
            {quiet ? "Your people lately" : "Your people this week"}
          </h2>
          <p className={`mt-1 text-sm text-ink-500 ${quiet ? "" : "max-md:hidden"}`}>{quiet ? "A quiet week. These are the last things they watched." : "Their stubs from the last seven days, newest first."}</p>
        </div>
        <Link href={ACTIVITY} className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline hover:underline-offset-4">
          All activity
        </Link>
      </div>

      {loading ? (
        <ul className="grid gap-3 md:gap-4 lg:grid-cols-2" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="h-36 rounded-card bg-hover md:h-42" />
          ))}
        </ul>
      ) : shown.length === 0 ? (
        <EndStub title="Nothing from your people yet.">
          When one of them marks or logs something, their stub is here.{" "}
          <Link href="/app/people" className="font-medium text-accent hover:underline hover:underline-offset-4">
            Meet a few more
          </Link>
          .
        </EndStub>
      ) : (
        <ol className="grid gap-3 md:gap-4 lg:grid-cols-2">
          {shown.map((g) => {
            const who = g.userIds.map((id) => people.get(id)).filter((p): p is RoomPerson => !!p);
            const said = g.userIds.map((id) => ({ id, d: details?.get(`${id}:${g.itemType}:${g.itemId}`) }));
            const wrote = said.find((x) => x.d?.words);
            // One person, or the one whose words these are: their place, their stars.
            const one = wrote ?? (who.length === 1 ? said[0] : undefined);
            const cinema = one?.d?.place === "cinema";
            const place = cinema ? "Cinema" : one?.d?.place === "home" ? "At home" : null;
            const did = cinema && who.length === 1 ? "went to the cinema" : g.itemType === "tv" ? "logged a series" : "logged a film";
            const status = getStatus(g.itemId, g.itemType);
            const touch =
              status === "watched" ? "You've seen it too" : status === "watching" ? "You're watching it too" : status === "watchlist" ? "It's on your Watch later" : status === "on_hold" ? "On hold for you" : null;
            return (
              <li key={`${g.itemType}:${g.itemId}`}>
                <Link href={titlePath(g.itemType, g.itemId, g.itemName)} className="group block h-full rounded-card">
                  <PaperStub
                    poster={getPosterUrl(g.imageUrl, "w154")}
                    lines={
                      <>
                        <span className="block">{dayOf(g.latest)}</span>
                        {place && <span className="block">{place}</span>}
                        {one?.d?.score ? <Stars score={one.d.score} /> : null}
                      </>
                    }
                  >
                    <span className="flex items-center gap-2 text-sm text-ink-400">
                      <Faces people={who} size={28} />
                      <span className="min-w-0">
                        <strong className="font-semibold text-ink-0">{names(who.map((p) => p.username))}</strong> {did}
                      </span>
                    </span>
                    <span className="font-display text-xl font-medium leading-tight text-ink-0 group-hover:underline group-hover:underline-offset-4 md:text-2xl md:leading-tight">{g.itemName}</span>
                    {wrote?.d?.words && (
                      <span className="line-clamp-3 text-sm text-ink-300">
                        “{wrote.d.words}”{who.length > 1 && people.get(wrote.id) ? ` ${people.get(wrote.id)!.username}` : ""}
                      </span>
                    )}
                    {touch && (
                      <span className="mt-auto flex items-center gap-1.5 text-sm font-medium text-accent">
                        {status === "watched" && <Check className="size-3.5" aria-hidden />}
                        {touch}
                      </span>
                    )}
                  </PaperStub>
                </Link>
              </li>
            );
          })}
          <li>
            <EndStub title={quiet ? "Know someone who watches more?" : more ? "There's more from this week." : "That's everyone this week."}>
              {quiet ? "Follow a few more people from " : more ? "The rest of it is in " : "You're all caught up. Older moments live in "}
              <Link href={quiet ? "/app/people" : ACTIVITY} className="font-medium text-accent hover:underline hover:underline-offset-4">
                {quiet ? "People" : "People, under Activity"}
              </Link>
              .
            </EndStub>
          </li>
        </ol>
      )}
    </section>
  );
}

function EndStub({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col justify-center gap-1.5 rounded-card border border-dashed border-line-strong px-4 py-4 md:min-h-42 md:px-6">
      <p className="font-display text-xl font-medium text-ink-0 md:text-2xl">{title}</p>
      <p className="text-sm text-ink-400">{children}</p>
    </div>
  );
}

/** Their stars, on the ticket. Only for people who show their ratings (./reads.ts). */
function Stars({ score }: { score: number }) {
  const stars = scoreToStars(score);
  return (
    <span className="block text-accent">
      <span aria-hidden>
        {"★".repeat(Math.floor(stars))}
        {stars % 1 ? "½" : ""}
      </span>
      <span className="sr-only">{formatStars(score)} stars</span>
    </span>
  );
}
