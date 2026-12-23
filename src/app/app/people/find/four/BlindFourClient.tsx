"use client";

import { useContext, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, ArrowRight, Heart, MessageCircle, RotateCcw, Shuffle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FollowButton from "@components/profile/FollowButton";
import { QuickMarkButton } from "@components/ds/QuickMarks";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { dealBlindFour, type BlindCard } from "@/lib/db/blindFour";
import { few } from "@/lib/people/meet";
import { profilePath, titlePath } from "@/utils/urls";

/**
 * Blind four: meet people by what they love before you know who they are.
 *
 * The owner wanted something playful for finding people that wasn't a
 * left/right swipe — swiping says no to people; this only ever says "show me".
 * A card is a stranger's four favourite films, and which of them you love
 * too; turn it over to see who it is, then follow, message, or move on.
 * Posters can be marked as you go — a stranger's four is a good way to find
 * your next film too.
 *
 * Nothing is recorded about who you turned or skipped, and nobody is added
 * up: people you meet aren't a score. The deck is read in the browser
 * (lib/db/blindFour).
 */
export default function BlindFourClient() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const [deal, setDeal] = useState(0);
  const { data: deck, isLoading } = useSWR(me ? ["blind-four", me, deal] : null, () => dealBlindFour(me!), { revalidateOnFocus: false });
  const [at, setAt] = useState(0);
  const [turned, setTurned] = useState(false);

  const next = () => {
    setTurned(false);
    setAt((i) => i + 1);
  };
  const again = () => {
    setDeal((d) => d + 1);
    setAt(0);
    setTurned(false);
  };

  const card = deck?.[at];

  return (
    <div className="min-h-screen bg-page pb-16">
      <header className="mx-auto w-full max-w-app px-gutter pt-4 md:pt-10">
        {/* On a phone the bar's own arrow leads back. */}
        <Link href="/app/people" className="hidden min-h-11 items-center gap-2 text-sm text-ink-400 transition-colors hover:text-ink-0 md:inline-flex">
          <ArrowLeft className="size-4" aria-hidden />
          People
        </Link>
        <h1 className="text-3xl leading-tight text-ink-0 md:mt-2 md:text-5xl">Blind four</h1>
        <p className="mt-1.5 max-w-read text-base text-ink-400 text-pretty">Someone on letsee loves these four films. Your kind of taste? Turn the card to meet them.</p>
      </header>

      <div className="mx-auto w-full max-w-app px-gutter">
        {!me ? (
          <p className="mt-8 text-base text-ink-400">
            <Link href="/login?next=/app/people/find/four" className="text-accent underline underline-offset-4">
              Sign in
            </Link>{" "}
            to play.
          </p>
        ) : isLoading || !deck ? (
          <CardSkeleton />
        ) : deck.length === 0 ? (
          <Empty />
        ) : card ? (
          <>
            <Progress at={at} total={deck.length} />
            <Card
              key={card.person.id}
              card={card}
              me={me}
              turned={turned}
              onTurn={() => setTurned(true)}
              onNext={next}
            />
          </>
        ) : (
          <End onAgain={again} />
        )}
      </div>
    </div>
  );
}

function Progress({ at, total }: { at: number; total: number }) {
  return (
    <div role="img" className="mt-5 flex items-center gap-1.5 md:mt-7" aria-label={`Card ${at + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full ${i === at ? "w-6 bg-ink-0" : i < at ? "w-1.5 bg-ink-400" : "w-1.5 bg-line-strong"}`} />
      ))}
    </div>
  );
}

function Card({
  card,
  me,
  turned,
  onTurn,
  onNext,
}: {
  card: BlindCard;
  me: string;
  turned: boolean;
  onTurn: () => void;
  onNext: () => void;
}) {
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const bothLove = card.four.filter((f) => hasFavorite(f.itemId, f.itemType)).map((f) => f.name);
  const seen = card.four.filter((f) => getStatus(f.itemId, f.itemType) === "watched").map((f) => f.name);
  const shared = bothLove.length ? `You love ${few(bothLove)} too` : seen.length ? `You've seen ${few(seen)}` : "Four you haven't seen";

  return (
    // Phone: their four, then what to do. Wide: the four large across the dark, the choice beside them.
    <article data-theme="dark" className="relative isolate mt-4 overflow-hidden rounded-card bg-page text-ink-0" aria-live="polite">
      {card.four[0]?.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.four[0].imageUrl} alt="" aria-hidden className="absolute inset-0 -z-10 size-full scale-125 object-cover opacity-45 blur-3xl" />
      )}
      <div className="grid items-center gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12 lg:p-10">
        <ul className="grid grid-cols-4 gap-2 sm:gap-4">
          {card.four.map((f) => (
            <li key={`${f.itemType}:${f.itemId}`} className="relative min-w-0">
              <Link href={titlePath(f.itemType, f.itemId, f.name)} className="group block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.imageUrl ?? "/no-photo.svg"} alt="" className="aspect-2/3 w-full rounded-control bg-hover object-cover shadow-2xl" />
                <span className="mt-2 line-clamp-2 text-xs leading-snug text-ink-400 group-hover:text-ink-0 sm:text-sm">{f.name}</span>
              </Link>
              <QuickMarkButton title={{ itemId: f.itemId, itemType: f.itemType, itemName: f.name, imageUrl: f.imageUrl }} className="absolute right-1 top-1 max-sm:size-7 sm:right-1.5 sm:top-1.5" />
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            {turned ? (
              <Link href={profilePath(card.person.username)} tabIndex={-1} aria-hidden className="shrink-0">
                <Avatar src={card.person.avatarUrl} name={card.person.username} size={64} />
              </Link>
            ) : (
              <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full border border-dashed border-line-input font-display text-2xl text-ink-400">
                ?
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-2xl leading-tight text-ink-0">
                {turned ? (
                  <Link href={profilePath(card.person.username)} className="hover:underline hover:underline-offset-4">
                    {card.person.username}
                  </Link>
                ) : (
                  "Who is it?"
                )}
              </h2>
              {turned && card.person.tagline && <p className="line-clamp-2 font-display text-base italic leading-snug text-ink-400">{card.person.tagline}</p>}
              <p className="mt-0.5 flex items-start gap-1.5 text-sm leading-snug text-ink-300">
                {bothLove.length > 0 && <Heart className="mt-0.5 size-3.5 shrink-0 fill-current text-accent" aria-hidden />}
                {shared}
              </p>
            </div>
          </div>

          {turned ? (
            <div className="flex flex-wrap gap-2">
              <FollowButton targetUserId={card.person.id} currentUserId={me} initialStatus="follow" className="h-11" />
              <Link href={`/app/people/${encodeURIComponent(card.person.username)}`} className="btn-secondary h-11 px-4.5 text-sm">
                <MessageCircle className="size-4" aria-hidden />
                Say hi
              </Link>
              <button type="button" onClick={onNext} className="btn-ghost h-11 px-4 text-sm text-ink-0">
                Next card
                <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onTurn} className="btn-primary h-11 px-5 text-sm">
                <RotateCcw className="size-4" aria-hidden />
                Turn the card
              </button>
              <button type="button" onClick={onNext} className="btn-secondary h-11 px-5 text-sm">
                Next card
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function End({ onAgain }: { onAgain: () => void }) {
  return (
    <div className="mt-6 flex flex-col items-start gap-1.5 rounded-card border border-dashed border-line-strong p-6 sm:p-8">
      <h2 className="text-2xl text-ink-0">That&apos;s the deck.</h2>
      <p className="max-w-read text-base text-ink-400 text-pretty">More fours arrive as people choose theirs. Everyone here, with their names on, is in People.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onAgain} className="btn-primary h-11 px-5 text-sm">
          <Shuffle className="size-4" aria-hidden /> Deal again
        </button>
        <Link href="/app/people" className="btn-secondary h-11 px-5 text-sm">
          See everyone
        </Link>
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="mt-6 flex flex-col items-start gap-1.5 rounded-card border border-dashed border-line-strong p-6 sm:p-8">
      <h2 className="text-2xl text-ink-0">No new fours to turn.</h2>
      <p className="max-w-read text-base text-ink-400 text-pretty">You follow everyone who&apos;s chosen theirs. New ones turn up here as people pick the films that stand for them.</p>
      <Link href="/app/people" className="btn-secondary mt-3 h-11 px-5 text-sm">
        See everyone
      </Link>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="mt-9 rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:p-6 md:mt-11 lg:p-10" aria-hidden>
      <div className="grid grid-cols-4 gap-2 sm:gap-4 lg:w-2/3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="aspect-2/3 rounded-control bg-hover" />
        ))}
      </div>
    </div>
  );
}
