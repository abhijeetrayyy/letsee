"use client";

import { useState } from "react";
import useSWR from "swr";
import { Home, Image as ImageIcon } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useFilm } from "@components/rooms/useFilm";
import { sinceLabel, watchedLabel } from "@components/rooms/time";
import { useInView } from "@/hooks/useInView";
import { fetchListsMeet, type MeetMoment, type Pass, type RoomPerson, type Together } from "@/lib/db/rooms";
import { fetchFavouritesBoth } from "@/lib/rooms/room";
import { formatStars } from "@/utils/ratingScale";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/**
 * Between you: what you and they share, kept up to date by itself — the
 * favourites you both made, passes still open both ways, what you both want
 * to see someday, a time you agreed, the films you've logged together.
 *
 * On a computer it's a card of four columns at the top of the room (board
 * People); on a phone, a page of its own behind the pill in the bar (board
 * RoomPhone). The favourites and the lists are a few small reads, made only
 * once this is on screen. A column with nothing in it isn't drawn.
 */
type Item = { key: string; type: "movie" | "tv"; id: string; name: string; image: string | null; sub: string };

const short = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? "today" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export default function BetweenYou({
  as,
  me,
  person,
  together,
  passes,
  meet,
  livesHere,
  onHousehold,
  onPicture,
  pictureOf,
}: {
  as: "card" | "page";
  me: string;
  person: RoomPerson;
  together: Together[];
  passes: Pass[];
  meet: MeetMoment[];
  livesHere: boolean;
  onHousehold: () => void;
  /** Our month as a picture, when there's a month to show (lib/people/ourMonth). */
  onPicture: () => void;
  pictureOf: string | null;
}) {
  const card = as === "card";
  const { ref, inView } = useInView<HTMLElement>("0px");
  const { data: lists } = useSWR(inView ? ["lists-meet", me, person.id] : null, () => fetchListsMeet(me, person.id), { revalidateOnFocus: false });
  const { data: favourites } = useSWR(inView ? ["favourites-both", me, person.id] : null, () => fetchFavouritesBoth(me, person.id), { revalidateOnFocus: false });
  const name = person.username;
  const said = { both: "On both your Watch laters", "they-saw": `${name} has seen it`, "you-saw": `You've seen it, ${name} wants to` } as const;

  const open: Item[] = passes.map((p) => ({ key: `p${p.id}`, type: p.itemType, id: p.itemId, name: p.itemName, image: p.imageUrl, sub: `${p.fromMe ? "From you" : `From ${name}`} · ${short(p.at)}` }));
  const someday: Item[] = (lists ?? []).map((t) => ({ key: `${t.itemType}:${t.itemId}`, type: t.itemType, id: t.itemId, name: t.itemName, image: t.imageUrl, sub: said[t.kind] }));
  const loved = favourites ?? [];
  const nothing = !together.length && !passes.length && !meet.length && lists?.length === 0 && favourites?.length === 0;
  const only = `Only you see whether you live together. Logging suggests ${name}, and series show where they are.`;
  const small = "inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors lg:h-9 lg:px-3.5";
  const h = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

  return (
    <section ref={ref} aria-labelledby="between-you" className={card ? "rounded-card bg-page px-6 pb-6 pt-5.5" : "flex flex-col gap-6.5"}>
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <h2 id="between-you" className="text-3xl text-ink-0">
          Between you
        </h2>
        <p className="text-sm text-ink-500">What you and {name} share. It keeps itself up to date.</p>
      </div>

      {nothing ? (
        <p className={`text-sm text-ink-400 ${card ? "mt-3" : ""}`}>Nothing yet. Pass {name} a film, or log one you watched together, and it starts here.</p>
      ) : (
        <div className={card ? "mt-4.5 grid grid-cols-[repeat(auto-fit,minmax(min(11.25rem,100%),1fr))] gap-6" : "flex flex-col gap-6.5"}>
          {loved.length > 0 && (
            <div className="flex min-w-0 flex-col gap-2.5">
              <h3 className={h}>Favourites you both made</h3>
              <ul className={`grid grid-cols-4 ${card ? "gap-1.5" : "gap-2.5"}`}>
                {loved.slice(0, 4).map((f) => (
                  <li key={`${f.itemType}:${f.itemId}`}>
                    <Link href={titlePath(f.itemType, f.itemId, f.itemName)} aria-label={f.itemName}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getPosterUrl(f.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-400 text-pretty">{loved.map((f) => f.itemName).join(", ")}.</p>
            </div>
          )}
          {open.length > 0 && <Titles heading="Open passes, both ways" items={open} card={card} />}
          {someday.length > 0 && <Titles heading="Someday together" items={someday} card={card} first={2} />}
          {meet.length > 0 && <Agreed meet={meet} name={name} card={card} />}
        </div>
      )}

      {/* The films you've logged together, and what's only yours to set. */}
      <div className={card ? "mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line-strong pt-4" : "flex flex-col gap-6.5"}>
        {together.length > 0 && (
          <div className={card ? "flex min-w-0 flex-1 basis-60 items-center gap-3" : "flex min-w-0 flex-col gap-2.5"}>
            <h3 className={card ? "max-w-40 text-sm leading-snug text-ink-500" : h}>
              {together.length === 1 ? "One film" : `${together.length} films`} together since {sinceLabel(together[together.length - 1].watchedOn)}
            </h3>
            <ul className={`no-scrollbar flex min-w-0 overflow-x-auto ${card ? "order-first gap-1.5" : "-mx-4 gap-2.5 px-4 md:-mx-8 md:px-8"}`}>
              {together.slice(0, card ? 6 : 24).map((t) => (
                <li key={t.viewingId} className={`shrink-0 ${card ? "w-7.5" : "w-20"}`}>
                  <Link href={titlePath(t.itemType, t.itemId, t.itemName)} aria-label={`${t.itemName}, ${watchedLabel(t.watchedOn)}`} title={`${t.itemName} · ${watchedLabel(t.watchedOn)}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(t.imageUrl, card ? "w92" : "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                    {!card && <span className="mt-1.5 block truncate font-mono text-xs text-ink-500">{watchedLabel(t.watchedOn)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={`flex flex-wrap gap-2 ${card ? "" : "border-t border-line pt-5"}`}>
          <button
            type="button"
            onClick={onHousehold}
            aria-pressed={livesHere}
            title={only}
            className={`${small} ${livesHere ? "bg-inverse text-ink-900 hover:bg-inverse-2" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
          >
            <Home className="size-4" aria-hidden />
            {livesHere ? `You live with ${name}` : "We live together"}
          </button>
          {pictureOf && (
            <button type="button" onClick={onPicture} className={`${small} bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover`}>
              <ImageIcon className="size-4" aria-hidden />
              {pictureOf} as a picture
            </button>
          )}
          <p className={card ? "sr-only" : "w-full text-sm text-ink-500"}>{only}</p>
        </div>
      </div>
    </section>
  );
}

/** Posters down the side of a name and a line, the first few and then the rest. */
function Titles({ heading, items, card, first = 3 }: { heading: string; items: Item[]; card: boolean; first?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, first);
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">{heading}</h3>
      <ul className={card ? "flex flex-col gap-2.5" : "divide-y divide-line border-y border-line"}>
        {shown.map((t) => (
          <li key={t.key}>
            <Link href={titlePath(t.type, t.id, t.name)} className={`group flex items-center ${card ? "gap-2.5" : "gap-3 py-2.5"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(t.image, "w92")} alt="" loading="lazy" decoding="async" className={`aspect-2/3 shrink-0 rounded-media bg-hover object-cover ${card ? "w-7.5" : "w-9"}`} />
              <span className="min-w-0 leading-snug">
                <span className="line-clamp-2 text-sm font-semibold text-ink-0 group-hover:underline group-hover:decoration-line-input group-hover:underline-offset-4">{t.name}</span>
                <span className="block text-sm text-ink-500">{t.sub}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > first && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="-mt-1 min-h-11 self-start text-sm font-medium text-ink-400 hover:text-ink-0 lg:min-h-8">
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

/** Two you both loved, and one you split on: the dark card. */
function Agreed({ meet, name, card }: { meet: MeetMoment[]; name: string; card: boolean }) {
  const lead = meet.find((m) => m.kind === "both") ?? meet[0];
  const rest = meet.filter((m) => m !== lead);
  const film = useFilm(card ? null : lead);
  const line = (m: MeetMoment) =>
    m.kind === "both" ? (
      <>
        You both gave <Name m={m} /> {m.mine === m.theirs ? formatStars(m.mine) : `${formatStars(m.mine)} and ${formatStars(m.theirs)}`} stars.
      </>
    ) : (
      <>
        You split on <Name m={m} />: you {formatStars(m.mine)}, {name} {formatStars(m.theirs)}.
      </>
    );
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">{lead.kind === "both" ? "A time you agreed" : "Where you differ"}</h3>
      <div data-theme="dark" className="flex items-center gap-3.5 rounded-card bg-page p-3.5 text-ink-0">
        {!card && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={getPosterUrl(film?.poster, "w154")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-13 shrink-0 rounded-media bg-hover object-cover" />
        )}
        <div className="flex min-w-0 flex-col gap-2.5">
          <p className="font-display text-lg leading-snug text-pretty">{line(lead)}</p>
          {rest.map((m) => (
            <p key={m.key} className="border-t border-line-strong pt-2.5 text-sm text-ink-400 text-pretty">
              {line(m)}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

function Name({ m }: { m: MeetMoment }) {
  return (
    <Link href={titlePath(m.itemType, m.itemId, m.itemName)} className="text-ink-0 underline decoration-line-input underline-offset-4 hover:decoration-current">
      {m.itemName}
    </Link>
  );
}
