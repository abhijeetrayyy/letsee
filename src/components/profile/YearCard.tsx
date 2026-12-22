"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import useSWR from "swr";
import { ChevronRight, Plus } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useInView } from "@/hooks/useInView";
import { fetchYearCard, type FourTitle } from "@/lib/profile/yearCardData";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import {
  buildYearCard,
  cardSummary,
  fillOneTonight,
  runtimeLabel,
  titleKey,
  wouldFinishLine,
  type Square,
  type Tonight,
  type YearCard as Card,
} from "@/utils/yearCard";

/**
 * The year card (board YearCard): five by five prompts the diary fills by
 * itself, from what was logged as it was watched this year. The rules are in
 * utils/yearCard.ts; this draws them and reads the rows when it comes into
 * view (lib/profile/yearCardData.ts), under the viewer's own RLS.
 *
 * Self-contained so any page can mount it: the year page does (`#card`), and
 * Play opens it as a page of its own (`page`: its name is then the page's
 * heading). Set `eager` where it is the first thing on screen. Meant for a
 * dark band (`data-theme="dark"` on a wrapper), like the board.
 */
export default function YearCard({
  userId,
  username,
  year,
  isOwner,
  eager = false,
  page = false,
}: {
  userId: string;
  username: string;
  year: number;
  isOwner: boolean;
  eager?: boolean;
  /** The card is the whole page, not a section of one. */
  page?: boolean;
}) {
  const Heading = page ? "h1" : "h2";
  const { ref, inView } = useInView<HTMLDivElement>();
  // Opened at …#card (the story's last screen links here): the card loads
  // when it scrolls into view, so the browser's own jump finds nothing to
  // land on. Load it straight away and scroll to it once it's there.
  const wanted = useSyncExternalStore(subscribeHash, () => window.location.hash === "#card", () => false);
  const { data, error, mutate } = useSWR(eager || inView || wanted ? ["year-card", userId, year, isOwner] : null, () => fetchYearCard(userId, year, isOwner), {
    revalidateOnFocus: false,
  });
  const card = useMemo(() => (data ? buildYearCard(year, data.viewings, data.facts) : null), [data, year]);
  const jumped = useRef(false);
  useEffect(() => {
    if (!wanted || !card || jumped.current) return;
    jumped.current = true;
    document.getElementById("card")?.scrollIntoView({ block: "start" });
  }, [wanted, card]);
  const tonight = useMemo(() => (card && data && isOwner ? fillOneTonight(card, data.tonight) : null), [card, data, isOwner]);
  const [picked, setPicked] = useState<number | null>(null);

  const profile = `/app/profile/${encodeURIComponent(username)}`;
  const firstFilled = card?.squares.find((s) => !s.centre && s.by)?.index ?? 12;
  const selected = card ? card.squares[picked ?? firstFilled] : null;
  const target = new Set(tonight?.fills.map((s) => s.index) ?? []);

  return (
    <div ref={ref}>
      <p className="font-mono text-xs uppercase tracking-wider text-ink-400">{card && (isOwner || data?.dated) ? cardSummary(card) : "Year card"}</p>
      <Heading className="mt-1.5 text-4xl leading-tight text-ink-0">
        {username}&apos;s {year}
      </Heading>
      <p className="mt-1.5 max-w-prose text-pretty text-base text-ink-400">
        {isOwner
          ? "Your diary fills the squares as you log. Only what you logged as you watched counts, not the days you caught up on your past."
          : `${username}'s diary fills the squares. Only what they logged as they watched counts.`}
      </p>

      {error ? (
        <div className="mt-6">
          <p className="text-base text-ink-300">Couldn&apos;t fill the card.</p>
          <button type="button" onClick={() => void mutate()} className="btn-secondary mt-3 min-h-11">
            Try again
          </button>
        </div>
      ) : !card || !data ? (
        <div className="mt-4.5 grid grid-cols-5 gap-1.5" aria-hidden>
          {Array.from({ length: 25 }, (_, i) => (
            <div key={i} className="aspect-7/10 rounded-control border border-dashed border-line-strong" />
          ))}
        </div>
      ) : !isOwner && data.dated === 0 ? (
        <p className="mt-6 text-base text-ink-300">The card fills from {username}&apos;s diary, which they share with the people they accept.</p>
      ) : (
        <>
          <div role="group" aria-label={`${isOwner ? "Your" : `${username}'s`} ${year} card, five by five`} className="mt-4.5 grid grid-cols-5 gap-1.5">
            {card.squares.map((s) => (
              <Cell
                key={s.index}
                square={s}
                four={data.four}
                centreLabel={isOwner ? "Your four" : "Their four"}
                selected={selected?.index === s.index}
                target={target.has(s.index)}
                row={card.rows.includes(Math.floor(s.index / 5))}
                col={card.cols.includes(s.index % 5)}
                onPick={() => setPicked(s.index)}
              />
            ))}
          </div>

          {selected && <Details square={selected} card={card} four={data.four} isOwner={isOwner} profile={profile} tonight={tonight} />}
          {tonight && <FillTonight tonight={tonight} />}

          <p className="mt-4.5 text-pretty text-sm text-ink-500">
            Nothing on the card expires or resets.{isOwner ? " It keeps filling as you log, until the year is out." : ""}
            {page && (
              <>
                {" "}
                It goes into{" "}
                <Link href={`${profile}/year/${year}`} className="font-semibold text-accent hover:text-accent-soft">
                  Your {year}
                </Link>
                , squares and gaps and all.
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}

function Cell({
  square,
  four,
  centreLabel,
  selected,
  target,
  row,
  col,
  onPick,
}: {
  square: Square;
  four: FourTitle[];
  centreLabel: string;
  selected: boolean;
  target: boolean;
  row: boolean;
  col: boolean;
  onPick: () => void;
}) {
  const { centre, by, prompt } = square;
  const label = centre ? centreLabel : (prompt?.short ?? "");
  const aria = centre ? "The free square: the four" : `${prompt?.prompt}: ${by ? by.itemName : "not filled yet"}`;
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      aria-label={aria}
      className={`relative aspect-7/10 w-full rounded-control text-left ${selected ? "ring-2 ring-ink-0 ring-offset-2 ring-offset-page" : ""}`}
    >
      {by ? (
        <span className="absolute inset-0 overflow-hidden rounded-control bg-raised">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getPosterUrl(by.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          <span aria-hidden className="absolute inset-0 bg-linear-to-t from-page/90 via-page/55 via-34% to-transparent to-60%" />
        </span>
      ) : centre ? (
        <span className="absolute inset-0 grid grid-cols-2 content-start gap-0.75 overflow-hidden rounded-control border border-ink-0 bg-raised px-[16%] pt-1.5">
          {four.slice(0, 4).map((f) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={titleKey(f)} src={getPosterUrl(f.imageUrl, "w92")} alt="" loading="lazy" className="aspect-2/3 w-full rounded-sm object-cover" />
          ))}
        </span>
      ) : (
        <span className={`absolute inset-0 rounded-control border border-dashed bg-raised ${target ? "border-accent" : "border-line-input"}`} />
      )}

      {row && <span aria-hidden className="absolute -inset-x-0.75 top-1/2 z-10 h-0.75 -translate-y-1/2 bg-accent ring-1 ring-page/45" />}
      {col && <span aria-hidden className="absolute -inset-y-0.75 left-1/2 z-10 w-0.75 -translate-x-1/2 bg-accent ring-1 ring-page/45" />}

      <span
        className={`absolute z-20 text-center sm:inset-x-1 ${label.includes(" ") ? "inset-x-1" : "-inset-x-1 max-sm:tracking-tight"} text-xs leading-tight text-balance ${
          by || centre ? "bottom-1.5 font-semibold text-ink-0" : `inset-y-1 flex items-center justify-center font-medium ${target ? "text-accent" : "text-ink-400"}`
        }`}
      >
        {label}
      </span>
    </button>
  );
}

function logged(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
}

function Details({
  square,
  card,
  four,
  isOwner,
  profile,
  tonight,
}: {
  square: Square;
  card: Card;
  four: FourTitle[];
  isOwner: boolean;
  profile: string;
  tonight: Tonight | null;
}) {
  const { centre, by, prompt } = square;
  const fillsTonight = !!tonight?.fills.some((s) => s.index === square.index);
  let eyebrow: string;
  let title: string;
  let meta: string;
  let link: { href: string; label: string } | null = null;

  if (centre) {
    eyebrow = isOwner ? "Your favourite four" : "Their favourite four";
    title = four.length ? four.map((f) => f.itemName).join(", ") : isOwner ? "Your four go here" : "No four chosen yet";
    meta = isOwner ? "The free square. Change your four on your profile." : "The free square.";
    link = { href: `${profile}#four`, label: isOwner ? "Your four" : "Their four" };
  } else if (by && prompt) {
    eyebrow = prompt.prompt;
    title = by.itemName;
    meta = [square.made, square.detail, `logged ${logged(by.watchedOn)}`].filter(Boolean).join(" · ");
    link = { href: titlePath(by.itemType, by.itemId, by.itemName), label: `Open ${by.itemName}` };
  } else {
    eyebrow = prompt?.prompt ?? "";
    title = fillsTonight ? "Fill it tonight" : "Still open";
    meta = isOwner
      ? [prompt?.hint(card.ctx), wouldFinishLine(card, square.index) ? "This one would finish a line." : null].filter(Boolean).join(" ")
      : "Nothing here yet.";
    if (fillsTonight && tonight) link = { href: titlePath(tonight.title.itemType, tonight.title.itemId, tonight.title.itemName), label: `Open ${tonight.title.itemName}` };
  }

  return (
    <section aria-live="polite" aria-label="Square details" className="mt-4.5 flex items-start gap-3.5 rounded-card border border-line-strong bg-raised p-3.5">
      <div className="w-14 shrink-0">
        {by ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={getPosterUrl(by.imageUrl, "w154")} alt="" className="aspect-2/3 w-full rounded-media object-cover" />
        ) : centre ? (
          <span className="grid grid-cols-2 gap-0.5">
            {four.slice(0, 4).map((f) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={titleKey(f)} src={getPosterUrl(f.imageUrl, "w92")} alt="" className="aspect-2/3 w-full rounded-sm object-cover" />
            ))}
          </span>
        ) : (
          <span className="grid aspect-2/3 w-full place-items-center rounded-media border border-dashed border-line-input text-ink-500">
            <Plus className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={`font-mono text-xs uppercase tracking-wider ${by || centre ? "text-accent" : "text-ink-400"}`}>{eyebrow}</span>
        <strong className="font-display text-xl font-medium leading-snug text-ink-0">{title}</strong>
        {meta && <span className="text-sm text-ink-400">{meta}</span>}
        {link && (
          <Link href={link.href} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:text-accent-soft">
            {link.label}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}

function FillTonight({ tonight }: { tonight: Tonight }) {
  const { title, fills, finishesLine } = tonight;
  const squares = fills.map((s) => `“${s.prompt?.short}”`);
  const which = squares.length > 1 ? `${squares.slice(0, -1).join(", ")} and ${squares[squares.length - 1]}` : squares[0];
  return (
    <section aria-labelledby="fill-tonight" className="mt-4.5 rounded-card border border-line-strong bg-raised p-4">
      <div className="flex gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(title.imageUrl, "w154")} alt="" loading="lazy" className="aspect-2/3 w-19 shrink-0 self-start rounded-media object-cover" />
        <div className="flex min-w-0 flex-col gap-1">
          <span id="fill-tonight" className="font-mono text-xs uppercase tracking-wider text-accent">
            Fill one tonight
          </span>
          <h3 className="font-display text-2xl font-medium leading-tight text-ink-0">{title.itemName}</h3>
          <p className="text-pretty text-sm text-ink-400">
            {title.passedBy ? `${title.passedBy} passed it to you.` : "From your Watch later."}
            {title.facts?.runtime && title.itemType === "movie" ? ` ${runtimeLabel(title.facts.runtime)}.` : ""} It fills {which}
            {finishesLine ? " and finishes a line." : "."}
          </p>
        </div>
      </div>
      <div className="mt-3.5 flex gap-2.5">
        {title.passedBy && (
          <Link href={`/app/people/${encodeURIComponent(title.passedBy)}`} className="btn-primary h-11.5 min-w-0 flex-1 px-4 text-sm">
            <span className="truncate">Open {title.passedBy}&apos;s pass</span>
          </Link>
        )}
        <Link href={titlePath(title.itemType, title.itemId, title.itemName)} className={title.passedBy ? "btn-secondary h-11.5 shrink-0 px-4 text-sm" : "btn-primary h-11.5 flex-1 text-sm"}>
          Where to watch
        </Link>
      </div>
    </section>
  );
}

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
