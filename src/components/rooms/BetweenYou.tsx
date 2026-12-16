"use client";

import useSWR from "swr";
import { Home } from "lucide-react";
import Link from "@components/ui/AppLink";
import Sheet from "@components/ds/Sheet";
import Rail from "@components/ds/Rail";
import { fetchListsMeet, type MeetMoment, type Pass, type RoomPerson, type Together } from "@/lib/db/rooms";
import { fetchFavouritesBoth } from "@/lib/rooms/room";
import { stars } from "@/lib/people/moments";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { sinceLabel, watchedLabel } from "@components/rooms/time";

/**
 * Between you (board RoomPhone's panel): what you and they share, kept up to
 * date by itself — films you logged together, favourites you both made,
 * passes still open both ways, what you both want to see someday, a time you
 * agreed. Read only when it's opened: the favourites and the lists are two
 * small reads each, never on the room's way in.
 */
const short = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function BetweenYou({
  open,
  onClose,
  me,
  person,
  together,
  passes,
  meet,
  livesHere,
  onHousehold,
}: {
  open: boolean;
  onClose: () => void;
  me: string;
  person: RoomPerson;
  together: Together[];
  passes: Pass[];
  meet: MeetMoment[];
  livesHere: boolean;
  onHousehold: () => void;
}) {
  const { data: lists } = useSWR(open ? ["lists-meet", me, person.id] : null, () => fetchListsMeet(me, person.id), { revalidateOnFocus: false });
  const { data: favourites } = useSWR(open ? ["favourites-both", me, person.id] : null, () => fetchFavouritesBoth(me, person.id), { revalidateOnFocus: false });
  const name = person.username;
  const oldest = together.length ? together[together.length - 1].watchedOn : null;
  const said = { both: "On both your Watch laters", "they-saw": `${name} has seen it`, "you-saw": `${name} wants to see it` } as const;
  const someday = (lists ?? []).slice(0, 8);
  const h3 = "mb-3 font-sans text-xs font-medium uppercase tracking-wider text-ink-500";

  return (
    <Sheet open={open} onClose={onClose} title="Between you" description={`What you and ${name} share. It keeps itself up to date.`}>
      <div className="grid gap-8">
        {together.length > 0 && (
          <section aria-labelledby="bw-together">
            <h3 id="bw-together" className={h3}>
              Films you&apos;ve logged together
            </h3>
            <Rail>
              <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">
                {together.slice(0, 24).map((t) => (
                  <li key={t.viewingId} className="w-20 shrink-0 snap-start">
                    <Link href={titlePath(t.itemType, t.itemId, t.itemName)} className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getPosterUrl(t.imageUrl, "w185")} alt={t.itemName} loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover ring-1 ring-line-strong" />
                      <span className="mt-1.5 block truncate font-mono text-xs uppercase text-ink-500">{watchedLabel(t.watchedOn)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Rail>
            <p className="mt-2 text-sm text-ink-400">
              {together.length === 1 ? "One film" : `${together.length} films`} together since {sinceLabel(oldest!)}.
            </p>
          </section>
        )}

        {favourites && favourites.length > 0 && (
          <section aria-labelledby="bw-fav">
            <h3 id="bw-fav" className={h3}>
              Favourites you both made
            </h3>
            <ul className="flex flex-wrap gap-2">
              {favourites.slice(0, 6).map((f) => (
                <li key={`${f.itemType}:${f.itemId}`} className="w-16">
                  <Link href={titlePath(f.itemType, f.itemId, f.itemName)} aria-label={f.itemName}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(f.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-ink-400">{favourites.map((f) => f.itemName).slice(0, 6).join(", ")}.</p>
          </section>
        )}

        {passes.length > 0 && (
          <section aria-labelledby="bw-pass">
            <h3 id="bw-pass" className={h3}>
              Open passes, both ways
            </h3>
            <ul className="grid gap-2">
              {passes.map((p) => (
                <li key={p.id}>
                  <Link href={titlePath(p.itemType, p.itemId, p.itemName)} className="flex min-h-11 items-center gap-3 rounded-control py-1 hover:bg-hover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(p.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-9 shrink-0 rounded-media bg-hover object-cover" />
                    <span className="min-w-0 text-sm text-ink-500">
                      <span className="block truncate font-display text-base text-ink-0">{p.itemName}</span>
                      {p.fromMe ? `From you · ${short(p.at)} · waiting for ${name}` : `From ${name} · ${short(p.at)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {someday.length > 0 && (
          <section aria-labelledby="bw-some">
            <h3 id="bw-some" className={h3}>
              Someday together
            </h3>
            <ul className="grid gap-2">
              {someday.map((t) => (
                <li key={`${t.itemType}:${t.itemId}`}>
                  <Link href={titlePath(t.itemType, t.itemId, t.itemName)} className="flex min-h-11 items-center gap-3 rounded-control py-1 hover:bg-hover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getPosterUrl(t.imageUrl, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-9 shrink-0 rounded-media bg-hover object-cover" />
                    <span className="min-w-0 text-sm text-ink-500">
                      <span className="block truncate font-display text-base text-ink-0">{t.itemName}</span>
                      {said[t.kind]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {meet.length > 0 && (
          <section aria-labelledby="bw-agree">
            <h3 id="bw-agree" className={h3}>
              {meet.some((m) => m.kind === "both") ? "A time you agreed" : "Where you differ"}
            </h3>
            <ul className="grid gap-2 text-sm leading-relaxed text-ink-400">
              {meet.map((m) => (
                <li key={m.key}>
                  {m.kind === "both" ? (
                    <>
                      You both gave{" "}
                      <Link href={titlePath(m.itemType, m.itemId, m.itemName)} className="font-display text-base text-ink-0 hover:underline">
                        {m.itemName}
                      </Link>{" "}
                      {m.mine === m.theirs ? stars(m.mine) : `${stars(m.mine)} and ${stars(m.theirs)}`}.
                    </>
                  ) : (
                    <>
                      You split on{" "}
                      <Link href={titlePath(m.itemType, m.itemId, m.itemName)} className="font-display text-base text-ink-0 hover:underline">
                        {m.itemName}
                      </Link>
                      : you {stars(m.mine)}, {name} {stars(m.theirs)}. Ask them why.
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!together.length && !passes.length && !meet.length && lists && !lists.length && favourites && !favourites.length && (
          <p className="text-sm text-ink-400">Nothing between you yet. Pass {name} a film, or log one you watched together, and it starts here.</p>
        )}

        {/* Only you see this. It makes logging suggest them, and series show where they are. */}
        <section aria-labelledby="bw-home" className="border-t border-line pt-5">
          <h3 id="bw-home" className={h3}>
            At home
          </h3>
          <button
            type="button"
            onClick={onHousehold}
            aria-pressed={livesHere}
            className={livesHere ? "inline-flex min-h-11 items-center gap-2 rounded-full bg-inverse px-4 text-sm font-medium text-ink-900" : "btn-secondary min-h-11"}
          >
            <Home className="size-4" aria-hidden />
            {livesHere ? `You live with ${name}` : "We live together"}
          </button>
          <p className="mt-2 text-xs text-ink-500">Only you see this. Logging suggests {name}, and series show where they are.</p>
        </section>
      </div>
    </Sheet>
  );
}
