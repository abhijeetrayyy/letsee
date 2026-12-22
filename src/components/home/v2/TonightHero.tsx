"use client";

import { useState } from "react";
import useSWR from "swr";
import { GalleryHorizontalEnd } from "lucide-react";
import Link from "@components/ui/AppLink";
import Faces from "@components/ds/Faces";
import { inRegion, useRegion, useTitleBrief } from "@components/search/v2/browseData";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { formatStars } from "@/utils/ratingScale";
import { runtimeLabel } from "@/lib/rooms/events";
import { tonightHref } from "@/lib/people/tonight";
import type { RoomPerson } from "@/lib/db/rooms";
import type { Save } from "@/lib/people/lanes";
import { Hero, heroPrimary, heroQuiet, heroSecondary } from "./parts";
import { clock, eveningPlan, heroKey, pickShorter, type HeroPick, type TonightPick } from "./picks";
import { fetchPeopleOnTitle, type OnTitle, type TitleFacts } from "./reads";
import { useClock } from "./useClock";

/**
 * What Home opens on (Home and HomePhone boards). In the evening, when a title
 * is on your Watch later and on someone close's, it says so and leads with
 * Decide with them; the rest of the time it is one of your own — lined up,
 * part-way through, or saved (./picks.ts `pickAlone`) — and the words claim
 * nobody else.
 *
 * Under the sentence: how long it runs, when it would end if you started at
 * the next half hour, where it streams, and the evening drawn as a line from
 * now to midnight with the film's part in green. Each is left out when it
 * isn't known. "Something shorter?" swaps to the next film on your Watch
 * later that is, and is there only when there is one.
 */
export default function TonightHero({
  pick: first,
  offers,
  saves,
  facts,
  me,
  people,
  evening,
  dayPart,
}: {
  pick: HeroPick;
  /** Everything shared tonight, best first: what "Something shorter?" looks through before your own saves. */
  offers: TonightPick[];
  saves: Save[];
  /** Year and length of what you've saved (./reads.ts). */
  facts: Map<string, TitleFacts> | undefined;
  me: { username: string; avatarUrl: string | null } | null;
  /** Your people, closest first. */
  people: RoomPerson[];
  /** After five in the evening: only then is there an evening to draw. */
  evening: boolean;
  dayPart: string;
}) {
  const [swapped, setSwapped] = useState<HeroPick | null>(null);
  const pick = swapped ?? first;
  const { title, person } = pick;
  const now = useClock();
  const region = useRegion();
  const still = useTitleBrief(title);
  const { data: onIt } = useSWR(people.length ? ["people-on-title", heroKey(title), people.length] : null, () => fetchPeopleOnTitle(people.slice(0, 60).map((p) => p.id), title.itemType, title.itemId), {
    revalidateOnFocus: false,
  });

  const tv = title.itemType === "tv";
  const minutes = still?.runtime ?? facts?.get(heroKey(title))?.runtime ?? null;
  const plan = evening && now && minutes ? eveningPlan(now, minutes) : null;
  const shorter = pickShorter({ current: pick, minutes: tv ? null : minutes, saves, offers, minutesOf: (k) => facts?.get(k)?.runtime ?? null });
  const href = titlePath(title.itemType, title.itemId, title.itemName);
  const name = <span className="font-normal italic">{title.itemName}</span>;

  const day = now?.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const time = now?.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  const when = evening ? "Tonight" : pick.why === "cinema" ? "In cinemas" : dayPart;

  return (
    <Hero
      labelledBy="tonight"
      still={still}
      poster={getPosterUrl(title.imageUrl, "w500")}
      faces={[...(person ? [person] : []), ...(me ? [me] : [])]}
      eyebrow={[when, day, time].filter(Boolean).join(" · ")}
      phoneEyebrow={when}
      title={<Sentence pick={pick} name={name} region={region} />}
      corner={<PeoplePill onIt={(onIt ?? []).filter((o) => o.userId !== person?.id)} people={people} />}
    >
      {(minutes || still?.service) && (
        <p className="text-sm text-ink-400 md:text-base">
          {minutes && (
            <>
              <span className="font-mono text-ink-0">{runtimeLabel(minutes)}</span>
              {tv && " an episode"}
            </>
          )}
          {/* Part-way through: how much is left isn't known, so the end is the latest it could be. */}
          {plan && <Bit>{`start by ${clock(plan.start)}, done by ${clock(plan.done)}${pick.why === "finish" ? " at the latest" : ""}`}</Bit>}
          {still?.service && pick.why !== "cinema" && (
            <Bit first={!minutes}>
              on {still.service} in {inRegion(region)}
            </Bit>
          )}
        </p>
      )}
      {plan && now && <EveningLine now={now} plan={plan} />}

      <div className="grid grid-cols-2 items-center gap-2 md:mt-1 md:flex md:flex-wrap md:gap-3">
        {person ? (
          <Link href={tonightHref([person.username])} className={`${heroPrimary} max-md:col-span-2`}>
            <GalleryHorizontalEnd className="size-4.5" aria-hidden />
            Decide with {person.username}
          </Link>
        ) : (
          <Link href={href} className={`${heroPrimary} max-md:col-span-2`}>
            {tv ? "Open the series" : "Open the film"}
          </Link>
        )}
        {person ? (
          <Link href={href} className={heroSecondary}>
            {tv ? "Open the series" : "Open the film"}
          </Link>
        ) : (
          <Link href="/app/tonight" className={heroSecondary}>
            <GalleryHorizontalEnd className="size-4 max-md:hidden" aria-hidden />
            <span>
              Decide<span className="max-md:hidden"> with someone</span>
            </span>
          </Link>
        )}
        {shorter ? (
          <button type="button" onClick={() => setSwapped(shorter)} className={heroQuiet}>
            Something shorter?
          </button>
        ) : swapped ? (
          <button type="button" onClick={() => setSwapped(null)} className={heroQuiet}>
            Back to the first one
          </button>
        ) : null}
      </div>

      <p className="text-sm text-ink-500 max-md:hidden">
        {person
          ? `${why(pick)}Decide with ${person.username} starts a quick duel in your room: you each swipe through a few picks, and the first one you both say yes to is the film.`
          : pick.reason}
      </p>
      <p aria-live="polite" className="sr-only">
        {swapped ? `Now showing ${title.itemName}${minutes ? `, ${runtimeLabel(minutes)}` : ""}.` : ""}
      </p>
    </Hero>
  );
}

function why(pick: HeroPick): string {
  if (pick.why === "withYou" && pick.person) return `${pick.person.username} saved it to watch with you. `;
  return pick.reason ? `${pick.reason} ` : "";
}

/** A fact in the line, after a dot of its own. */
function Bit({ first = false, children }: { first?: boolean; children: React.ReactNode }) {
  return (
    <>
      {!first && (
        <>
          {" "}
          <span aria-hidden className="md:mx-1.5">
            ·
          </span>{" "}
        </>
      )}
      {children}
    </>
  );
}

/** What it is about this title, in words that are true: two people only when there are two. */
function Sentence({ pick, name, region }: { pick: HeroPick; name: React.ReactNode; region: string }) {
  const who = pick.person?.username;
  const tv = pick.title.itemType === "tv";
  switch (pick.why) {
    case "both":
    case "withYou":
      return (
        <>
          You and {who} both have {name} on Watch later
        </>
      );
    case "linedUp":
      return (
        <>
          You lined up {name} with {who} for tonight
        </>
      );
    case "linedUpAlone":
      return <>You lined up {name} for tonight</>;
    case "finish":
      return <>You could finish {name} tonight</>;
    case "carryOn":
      return <>You could carry on with {name} tonight</>;
    case "cinema":
      return (
        <>
          {name} is in cinemas in {inRegion(region)}
        </>
      );
    default:
      return tv ? <>You could start {name} tonight</> : <>You could watch {name} tonight</>;
  }
}

/** Now to midnight, the film's part in green. A picture of the line above it, so it isn't read out twice. */
function EveningLine({ now, plan }: { now: Date; plan: ReturnType<typeof eveningPlan> }) {
  const late = plan.midnight < 100;
  return (
    <div aria-hidden className="flex flex-col gap-2 font-mono text-xs uppercase tracking-wider">
      <div className="relative flex justify-between text-ink-500 max-md:hidden">
        <span>Now {clock(now)}</span>
        {late ? (
          plan.midnight > 25 && (
            <span className="absolute -translate-x-1/2" style={{ left: `${plan.midnight}%` }}>
              Midnight
            </span>
          )
        ) : (
          <span>Midnight</span>
        )}
      </div>
      <div className="relative h-1.5 rounded-full bg-line-strong md:h-2">
        <span className="absolute inset-y-0 rounded-full bg-accent" style={{ left: `${plan.from}%`, width: `${plan.to - plan.from}%` }} />
        {late && <span className="absolute -inset-y-1 w-px bg-ink-500" style={{ left: `${plan.midnight}%` }} />}
        <span className="absolute -left-0.5 top-1/2 size-3.5 -translate-y-1/2 rounded-full border-3 border-page bg-ink-0 md:size-4" />
      </div>
      <div className="flex justify-between text-ink-400" style={{ marginLeft: `${Math.min(plan.from, 60)}%`, marginRight: `${100 - plan.to}%` }}>
        <span>Start {clock(plan.start)}</span>
        <span>Done {clock(plan.done)}</span>
      </div>
    </div>
  );
}

/** "priya gave it 4½ · aman made it a favourite": your people and this film, at most two of them. */
function PeoplePill({ onIt, people }: { onIt: OnTitle[]; people: RoomPerson[] }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const shown = onIt.filter((o) => byId.has(o.userId)).slice(0, 2);
  if (!shown.length) return null;
  const said = shown.map((o) => ({ who: byId.get(o.userId)!, what: o.score ? `gave it ${formatStars(o.score)}` : o.favourite ? "made it a favourite" : null }));
  const line = said.every((s) => !s.what)
    ? `${said.map((s) => s.who.username).join(" and ")} ${said.length > 1 ? "have" : "has"} seen it`
    : said.map((s) => `${s.who.username} ${s.what ?? "has seen it"}`).join(" · ");
  return (
    <div className="absolute bottom-10 right-gutter hidden items-center gap-3 rounded-full border border-line-strong bg-page/80 py-2 pl-2 pr-4 text-sm text-ink-0 lg:flex">
      <Faces people={said.map((s) => s.who)} size={30} />
      <span>{line}</span>
    </div>
  );
}
