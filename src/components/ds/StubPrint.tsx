"use client";

import { useState } from "react";
import { Check, Image as ImageIcon, RefreshCw, Send } from "lucide-react";
import Link from "@components/ui/AppLink";
import { StubTicket } from "@components/ds/Stub";
import { dayWord, joinNames, placeWord, stampLine, stubAfterNote, stubNumber, type Audience } from "@/lib/logging/logDetails";
import { runtimeLabel } from "@/lib/rooms/events";
import { starGlyphs } from "@/lib/people/stub";
import { stillUrl, useFilm } from "@components/rooms/useFilm";
import { todayIso, type ViewingPlace } from "@/utils/viewings";
import { getPosterUrl } from "@/utils/imageUrl";

/**
 * After a log is saved (board StubReveal): the ticket prints out of a slot,
 * its stamp lands, and a tap turns it over for your words and the details.
 * Then the next step — **Pass it on**, **See your stub book**, **Done**.
 *
 * CSS only: the print and the stamp are two `animate-*` tokens (globals.css)
 * that reduced motion turns off, and the turn is a transform that goes
 * instant. Nothing here writes: the log is already in the diary, and the
 * toast that said so carries its Undo.
 */
export default function StubPrint({
  itemId,
  itemName,
  itemType,
  imageUrl,
  day,
  place,
  people,
  onLetsee,
  score,
  words,
  audience,
  rewatch,
  owner,
  onPass,
  onPicture,
  onDone,
}: {
  itemId: string;
  itemName: string;
  itemType: "movie" | "tv";
  imageUrl: string | null | undefined;
  /** yyyy-mm-dd */
  day: string;
  place: ViewingPlace;
  /** Everyone who was there, by the name you know them by. */
  people: string[];
  /** Those of them on letsee: they're asked whether they were there. */
  onLetsee: string[];
  score: number | null;
  words: string;
  audience: Audience;
  rewatch: boolean;
  owner: { username: string; avatarUrl: string | null };
  onPass: () => void;
  onPicture: () => void;
  onDone: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  // The ticket's picture is the film's still, already asked for by the details before it.
  const film = useFilm({ itemType, itemId });
  const today = todayIso();
  const stamp = stampLine({ itemName, day, place, people, score });
  const [y, m] = day.split("-").map(Number);
  const month = new Date(y, (m ?? 1) - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const readers =
    !words.trim() ? "Nobody yet" : audience === "shelf" ? "Everyone" : audience === "us" && onLetsee.length ? `${joinNames(onLetsee)}, who ${onLetsee.length === 1 ? "was" : "were"} there` : "Just you";
  const after = stubAfterNote(onLetsee);

  const outline = "inline-flex h-12 items-center justify-center rounded-full px-3 text-base font-medium text-ink-0 ring-1 ring-inset transition-colors hover:bg-hover";

  return (
    // The whole sheet goes dark under its heading, down to its own edge.
    <div data-theme="dark" className="-mx-5 -mb-[max(1.5rem,env(safe-area-inset-bottom))] bg-page px-4 pb-6 pt-4 text-ink-0">
      <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-accent">
        <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
        In your diary · {dayWord(day, today)}
      </p>
      <p className="sr-only">{stamp}</p>
      {/* The slot it prints from. */}
      <span aria-hidden className="relative z-10 mx-auto mt-4 block h-3.5 w-full max-w-80 rounded-full bg-page shadow-inner ring-1 ring-inset ring-line-strong" />
      <div className="-mt-2 flex justify-center overflow-hidden pb-5">
        <div className="h-107 w-full max-w-75 animate-stub-print">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label={flipped ? "Turn the stub back to the front" : "Turn the stub over to see your words"}
            aria-pressed={flipped}
            className="block h-full w-full rounded-card text-left perspective-distant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-page"
          >
            <StubTicket
              title={itemName}
              kicker={[itemType === "tv" ? "Series" : "Film", film?.year, runtimeLabel(film?.runtime ?? null), rewatch ? "seen again" : null].filter(Boolean).join(" · ")}
              poster={film?.still ? stillUrl(film.still) : getPosterUrl(imageUrl, "w342")}
              stamp={stamp}
              number={stubNumber(day)}
              corner={`Stub · ${[owner.username, ...people].slice(0, 3).join(" + ")}${people.length > 2 ? " +" : ""}`}
              cornerSub={placeWord(place)}
              admits={people.length + 1}
              words={words.trim() || undefined}
              details={[
                { label: "Stars", value: starGlyphs(score) || "None" },
                { label: "Where", value: placeWord(place) },
                { label: "Who was there", value: people.length ? joinNames(people) : "Just you", wide: true },
                { label: "Who can read the words", value: readers, wide: true },
              ]}
              owner={owner}
              footer={`${owner.username}'s stub book · ${month}`}
              cinema={place === "cinema"}
              flipped={flipped}
              stamping
            />
          </button>
        </div>
      </div>
      <p className="flex items-center justify-center gap-2 text-sm text-ink-500" aria-live="polite">
        <RefreshCw className="size-3.5" aria-hidden />
        {flipped ? "Tap to see the front again" : "Tap the stub to turn it over"}
      </p>
      <h3 className="mt-4.5 text-center font-display text-3xl font-medium leading-tight text-ink-0">Added to your stub book.</h3>
      {after && <p className="mt-1 text-center text-base text-ink-400">{after}</p>}

      <div className="mt-5.5 grid gap-2.5">
        <button type="button" onClick={onPass} className="btn-primary h-13 w-full text-base">
          <Send className="size-4" aria-hidden />
          Pass it on
        </button>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2.5">
          <Link href={`/app/profile/${encodeURIComponent(owner.username)}/stubs`} onClick={onDone} className={`${outline} bg-raised ring-line-bold`}>
            See your stub book
          </Link>
          <button type="button" onClick={onDone} className={`${outline} ring-line-strong`}>
            Done
          </button>
        </div>
        <button type="button" onClick={onPicture} className="mx-auto inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink-400 transition-colors hover:text-ink-0">
          <ImageIcon className="size-4" aria-hidden />
          Share it as a picture
        </button>
      </div>
    </div>
  );
}
