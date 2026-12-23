"use client";

import { useState } from "react";
import useSWR from "swr";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { Check, ChevronRight, Send, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { markToast } from "@components/ds/markToast";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useLocalDay } from "@/lib/play/date";
import { useStored } from "@/lib/play/store";
import { saveResult } from "@/lib/play/results";
import { findWhoRooms, loadRound, type WhoRoom, type WhoRound } from "@/lib/play/who";
import { bestLine, fooledLine, whoScoreLine, whoVerdict } from "@/lib/play/copy";
import { linkTo, postToGroup, unpostToGroup } from "@/lib/play/send";
import { getPosterUrl } from "@/utils/imageUrl";
import { GameFoot, GameHeader } from "./parts";

type WhoState = { at: number; guesses: string[] };
const WHO_START: WhoState = { at: 0, guesses: [] };

/**
 * Who said it? (board WhoSaidIt): a round in a group room. A take the group
 * can already read, four faces from the group, one guess each, no second
 * tries. At the end the round can be posted to the room — only when you
 * press it.
 */
export default function WhoGame() {
  const day = useLocalDay();
  const { user, ready } = useAuth();
  const me = user?.id ?? null;
  const asked = useSearchParams().get("room");
  const { data: rooms, error } = useSWR(me ? ["play-who-rooms", me] : null, ([, id]: [string, string]) => findWhoRooms(id), { revalidateOnFocus: false });
  const room = rooms?.find((r) => r.club.slug === asked) ?? rooms?.[0] ?? null;

  return (
    <div data-theme="dark" data-film-top data-film-page className="flex min-h-screen flex-col bg-page text-ink-300">
      <div className="mx-auto w-full max-w-read px-4 sm:px-6">
        <GameHeader
          title="Who said it?"
          backHref={room ? `/app/people/g/${encodeURIComponent(room.club.slug)}` : "/app/play"}
          backLabel={room ? `Close and go back to ${room.club.name}` : "Close and go back to Play"}
        />
        {ready && !me ? (
          <Empty title="Sign in to play with your group." body="Who said it? is played in a group room, with the takes your group has written." href={`/login?next=${encodeURIComponent("/app/play/who")}`} cta="Sign in" />
        ) : error ? (
          <Empty title="Your groups didn't load." body="Check your connection and open it again." href="/app/play" cta="Back to Play" />
        ) : !rooms || !day || !me ? (
          <div className="h-64 rounded-card bg-raised" aria-hidden />
        ) : !room ? (
          <Empty
            title="Who said it? needs a group with takes in it."
            body="It's played in a group room: three or more people, and a few takes between them that anyone can read. Start a group with the people you watch with, and write a take or two."
            href="/app/people/rooms"
            cta="Go to your rooms"
          />
        ) : (
          rooms.length > 1 && (
            <nav aria-label="Your groups" className="mb-3 flex flex-wrap gap-2">
              {rooms.map((r) => (
                <Link
                  key={r.club.id}
                  href={`/app/play/who?room=${encodeURIComponent(r.club.slug)}`}
                  aria-current={r.club.id === room.club.id ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${r.club.id === room.club.id ? "bg-inverse font-semibold text-ink-900" : "text-ink-300 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
                >
                  {r.club.name}
                </Link>
              ))}
            </nav>
          )
        )}
      </div>
      {day && me && room && <Round key={`${day}:${room.club.id}`} room={room} day={day} me={me} />}
    </div>
  );
}

function Empty({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="flex flex-col items-start gap-4 py-12">
      <p className="font-display text-2xl text-ink-0">{title}</p>
      <p className="max-w-prose text-base text-ink-400">{body}</p>
      <Link href={href} className="btn-secondary min-h-11 px-5">
        {cta}
      </Link>
    </div>
  );
}

/** A small group offers fewer faces; they still fill the line. */
const SEATED: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" };

const COLUMN = "mx-auto w-full max-w-read px-4 sm:px-6";

function Round({ room, day, me }: { room: WhoRoom; day: string; me: string }) {
  const { data: rounds, error } = useSWR(["play-who-round", day, room.club.id, me], () => loadRound(room, day, me), { revalidateOnFocus: false });
  const [state, setState] = useStored<WhoState>(`play:who:${day}:${room.club.id}`, WHO_START);

  if (error)
    return (
      <div className={COLUMN}>
        <Empty title="This round didn't load." body="Check your connection and open it again." href="/app/play" cta="Back to Play" />
      </div>
    );
  if (!rounds)
    return (
      <div className={COLUMN}>
        <div className="mt-11 h-64 rounded-card bg-raised" aria-hidden />
      </div>
    );

  const total = rounds.length;
  const summary = state.at >= total;
  const current = rounds[Math.min(state.at, total - 1)];
  const guess = state.guesses[state.at] ?? null;
  const revealed = !summary && guess !== null;

  const pick = (personId: string) => {
    if (summary || guess !== null) return;
    const guesses = [...state.guesses];
    guesses[state.at] = personId;
    setState({ ...state, guesses });
    if (guesses.filter(Boolean).length === total) {
      const right = rounds.filter((r, i) => guesses[i] === r.authorId).length;
      void saveResult(me, "who", day, right);
    }
  };

  return (
    <>
      <div className={`${COLUMN} flex-1 pb-8`}>
        <div className="flex min-h-9 items-center justify-between gap-3">
          <span className="min-w-0 font-mono text-xs uppercase tracking-wider text-ink-400">
            {room.club.name} · {summary ? "Today" : `Round ${state.at + 1} of ${total}`}
          </span>
          <ol aria-label="Rounds" className="flex shrink-0 gap-1.25">
            {rounds.map((r, i) => {
              const g = state.guesses[i];
              const ok = !!g && g === r.authorId;
              const now = i === state.at && !g;
              return (
                <li key={i} aria-label={`Round ${i + 1}: ${ok ? "you got it" : g ? "missed" : now ? "now" : "to come"}`}>
                  {g ? <Mark ok={ok} /> : <span className={`block size-5.5 rounded-media border-2 ${now ? "border-ink-0" : "border-line-input"}`} />}
                </li>
              );
            })}
          </ol>
        </div>

        {summary ? (
          <Summary room={room} rounds={rounds} guesses={state.guesses} />
        ) : (
          <>
            <article className="mt-2.5 flex min-h-64.5 flex-col gap-1.5 rounded-card border border-line-strong bg-raised px-5 pb-5.5 pt-4.5 sm:px-7 sm:pb-8 sm:pt-6">
              <div className="flex items-center gap-3">
                {current.image && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={getPosterUrl(current.image, "w92")} alt="" className="aspect-2/3 w-9 shrink-0 rounded-sm object-cover" />
                )}
                <p className="flex min-w-0 flex-col text-sm text-ink-400">
                  A take on
                  <strong className="text-base font-semibold leading-snug text-ink-0">{current.film ?? "a film"}</strong>
                </p>
              </div>
              <span aria-hidden className="mt-2.5 block h-9 font-display text-7xl leading-none text-accent">
                &ldquo;
              </span>
              <blockquote className={`text-pretty font-display leading-tight text-ink-0 ${current.body.length > 160 ? "text-2xl" : "text-3xl"}`}>{current.body}</blockquote>
            </article>

            <p className="mt-5 font-mono text-xs uppercase tracking-wider text-ink-400">Who wrote it?</p>
            <div role="group" aria-label="Who wrote it?" className={`mt-2.5 grid gap-2.5 ${SEATED[current.faces.length] ?? "grid-cols-4"}`}>
              {current.faces.map((f) => {
                const isAuthor = revealed && f.id === current.authorId;
                const isMiss = revealed && f.id === guess && f.id !== current.authorId;
                const dim = revealed && !isAuthor && !isMiss;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => pick(f.id)}
                    disabled={revealed}
                    aria-pressed={guess === f.id}
                    aria-label={revealed ? (isAuthor ? `${f.username} wrote it` : `${f.username} didn't write it`) : `It was ${f.username}`}
                    className={`relative flex h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-card border bg-raised px-1.5 transition-colors sm:h-32 ${isAuthor ? "border-action ring-2 ring-action" : "border-line-strong"} ${dim ? "opacity-40" : isMiss ? "opacity-70" : ""} ${revealed ? "" : "hover:bg-hover"}`}
                  >
                    <Avatar src={f.avatarUrl} name={f.username} size={58} />
                    <span className="max-w-full truncate text-sm font-medium text-ink-0">{f.username}</span>
                    {(isAuthor || isMiss) && (
                      <span aria-hidden className={`absolute right-1.5 top-1.5 grid size-5.5 place-items-center rounded-full ${isAuthor ? "bg-action text-on-action" : "bg-line-input text-ink-0"}`}>
                        {isAuthor ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div aria-live="polite" className="mt-5 min-h-8">
              {revealed && (
                <p className={`font-display text-2xl font-medium leading-tight ${guess === current.authorId ? "text-accent" : "text-ink-0"}`}>
                  {whoVerdict(guess === current.authorId, current.faces.find((f) => f.id === guess)?.username ?? "", current.author.username)}
                </p>
              )}
            </div>
            {!revealed && <p className="mt-2 text-center text-sm text-ink-500">Choose a face to guess. No second tries.</p>}
          </>
        )}
      </div>

      {summary ? (
        <SummaryFoot room={room} rounds={rounds} guesses={state.guesses} me={me} />
      ) : (
        revealed && (
          <GameFoot clear width="max-w-read">
            <button type="button" onClick={() => setState({ ...state, at: state.at + 1 })} className="btn-primary h-12.5 flex-1 px-5 text-base">
              {state.at + 1 < total ? "Next take" : "See how you did"}
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </GameFoot>
        )
      )}
    </>
  );
}

/** Got it, or didn't: one small square. */
function Mark({ ok }: { ok: boolean }) {
  return (
    <span aria-hidden className={`grid size-5.5 shrink-0 place-items-center rounded-media ${ok ? "bg-action text-on-action" : "bg-active text-ink-0"}`}>
      {ok ? <Check className="size-3" strokeWidth={3} /> : <X className="size-2.5" strokeWidth={3} />}
    </span>
  );
}

const rightsOf = (rounds: WhoRound[], guesses: string[]) => rounds.flatMap((r, i) => (guesses[i] === r.authorId ? [{ author: r.author.username, at: i }] : []));

function Summary({ room, rounds, guesses }: { room: WhoRoom; rounds: WhoRound[]; guesses: string[] }) {
  const name = (id: string) => room.members.find((m) => m.id === id)?.username ?? "someone";
  const rights = rightsOf(rounds, guesses);
  const missIndex = rounds.findIndex((r, i) => guesses[i] && guesses[i] !== r.authorId);
  const firstMiss = missIndex >= 0 ? { author: rounds[missIndex].author.username, guessed: name(guesses[missIndex]), film: rounds[missIndex].film } : null;
  return (
    <section aria-labelledby="who-summary" className="pt-3.5">
      <h2 id="who-summary" className="text-pretty text-4xl leading-tight text-ink-0">
        {bestLine(rights)}
      </h2>
      <p className="mt-2 text-pretty text-base text-ink-400">
        {whoScoreLine(rights.length, rounds.length)} {fooledLine(firstMiss)}
      </p>
      <ol className="mt-4.5 border-t border-line-strong">
        {rounds.map((r, i) => {
          const ok = guesses[i] === r.authorId;
          return (
            <li key={i} className="flex items-center gap-3 border-b border-line-strong py-2.5">
              {r.image && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={getPosterUrl(r.image, "w92")} alt="" loading="lazy" className="aspect-2/3 w-8 shrink-0 rounded-sm object-cover" />
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-display text-base italic leading-snug text-ink-0">{r.body}</p>
                <p className="mt-0.5 truncate text-xs text-ink-500">
                  {r.film ? `${r.film} · ` : ""}
                  <span className="sr-only">{r.author.username} wrote it, </span>you said {guesses[i] ? name(guesses[i]) : "nobody"}
                </p>
              </div>
              <Avatar src={r.author.avatarUrl} name={r.author.username} size={30} />
              <Mark ok={ok} />
              <span className="sr-only">{ok ? "You got it" : "Missed"}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4.5 text-sm text-ink-500">Nothing carries over. A new round opens tomorrow, from the takes you all write.</p>
    </section>
  );
}

function SummaryFoot({ room, rounds, guesses, me }: { room: WhoRoom; rounds: WhoRound[]; guesses: string[]; me: string }) {
  const [posted, setPosted] = useState(false);
  const rights = rightsOf(rounds, guesses);

  const post = async () => {
    if (posted) return;
    setPosted(true);
    const text = `Who said it? I got ${rights.length} of ${rounds.length} from our takes today. ${bestLine(rights)} ${linkTo(`/app/play/who?room=${encodeURIComponent(room.club.slug)}`)}`;
    const id = await postToGroup(me, room.club.id, text);
    if (id === null) {
      setPosted(false);
      toast.error("That didn't post. Check your connection and try again.");
      return;
    }
    markToast({
      text: `Posted to ${room.club.name}.`,
      undo: () => {
        void unpostToGroup(id).then(() => setPosted(false));
      },
    });
  };

  return (
    <GameFoot clear width="max-w-read">
      <Link href="/app/play" className="btn-secondary h-12.5 shrink-0 px-4.5 text-sm">
        Back to Play
      </Link>
      <button type="button" onClick={() => void post()} disabled={posted} aria-label={posted ? `Posted to ${room.club.name}` : `Post it to ${room.club.name}`} className="btn-primary h-12.5 min-w-0 flex-1 px-4 text-base disabled:opacity-70">
        <Send className="size-4 shrink-0" aria-hidden />
        {/* A group's whole name doesn't fit beside Back to Play on a phone. */}
        <span className="sm:hidden">{posted ? "Posted" : "Post it"}</span>
        <span className="hidden truncate sm:inline">{posted ? `Posted to ${room.club.name}` : `Post it to ${room.club.name}`}</span>
      </button>
    </GameFoot>
  );
}
