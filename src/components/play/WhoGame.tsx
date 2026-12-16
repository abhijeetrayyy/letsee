"use client";

import { useState } from "react";
import useSWR from "swr";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowRight, Check, MessageSquareText, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { markToast } from "@components/ds/markToast";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useLocalDay } from "@/lib/play/date";
import { useStored } from "@/lib/play/store";
import { saveResult } from "@/lib/play/results";
import { findWhoRooms, loadRound, type WhoRoom, type WhoRound } from "@/lib/play/who";
import { bestLine, fooledLine, whoScoreLine, whoVerdict } from "@/lib/play/copy";
import { linkTo, postToGroup, unpostToGroup } from "@/lib/play/send";
import { getPosterUrl } from "@/utils/imageUrl";
import { GameHeader } from "./parts";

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
    <div data-theme="dark" className="min-h-screen bg-page text-ink-300">
      <div className="mx-auto max-w-read px-4 pb-28 sm:px-6">
        <GameHeader
          title="Who said it?"
          day={day}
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
            href="/app/people"
            cta="Go to People"
          />
        ) : (
          <>
            {rooms.length > 1 && (
              <nav aria-label="Your groups" className="mb-6 flex flex-wrap gap-2">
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
            )}
            <Round key={`${day}:${room.club.id}`} room={room} day={day} me={me} />
          </>
        )}
      </div>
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

function Round({ room, day, me }: { room: WhoRoom; day: string; me: string }) {
  const { data: rounds, error } = useSWR(["play-who-round", day, room.club.id, me], () => loadRound(room, day, me), { revalidateOnFocus: false });
  const [state, setState] = useStored<WhoState>(`play:who:${day}:${room.club.id}`, WHO_START);

  if (error) return <Empty title="This round didn't load." body="Check your connection and open it again." href="/app/play" cta="Back to Play" />;
  if (!rounds) return <div className="h-64 rounded-card bg-raised" aria-hidden />;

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
      <div className="mb-5 flex items-center justify-between gap-3">
        <span className="font-mono text-xs uppercase tracking-wider text-ink-400">
          {room.club.name} · {summary ? "Today" : `Round ${state.at + 1} of ${total}`}
        </span>
        <ol aria-label="Rounds" className="flex gap-1.5">
          {rounds.map((r, i) => {
            const g = state.guesses[i];
            const ok = !!g && g === r.authorId;
            const now = i === state.at && !g;
            return (
              <li
                key={i}
                aria-label={`Round ${i + 1}: ${ok ? "you got it" : g ? "missed" : now ? "now" : "to come"}`}
                className={`grid size-6 place-items-center rounded-full ${ok ? "bg-action text-on-action" : g ? "bg-active text-ink-0" : now ? "ring-1 ring-inset ring-ink-0" : "ring-1 ring-inset ring-line-input"}`}
              >
                {ok && <Check className="size-3" aria-hidden />}
                {g && !ok && <X className="size-3" aria-hidden />}
              </li>
            );
          })}
        </ol>
      </div>

      {summary ? (
        <Summary room={room} rounds={rounds} guesses={state.guesses} me={me} />
      ) : (
        <>
          <article className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong sm:p-6">
            <div className="flex items-center gap-3">
              {current.image && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={getPosterUrl(current.image, "w92")} alt="" className="aspect-2/3 w-10 shrink-0 rounded-media object-cover" />
              )}
              <p className="min-w-0 text-sm text-ink-400">
                A take on <strong className="font-semibold text-ink-0">{current.film ?? "a film"}</strong>
              </p>
            </div>
            <blockquote className="mt-4 font-display text-2xl italic leading-snug text-ink-0">&ldquo;{current.body}&rdquo;</blockquote>
          </article>

          <div className="mt-6">
            <p className="font-mono text-xs uppercase tracking-wider text-ink-400">Who wrote it?</p>
            <div role="group" aria-label="Who wrote it?" className="mt-3 grid grid-cols-2 gap-2.5">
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
                    className={`flex min-h-16 items-center gap-3 rounded-card p-3 text-left transition-colors ${isAuthor ? "bg-raised ring-2 ring-action" : "bg-raised ring-1 ring-inset ring-line-strong"} ${dim ? "opacity-40" : isMiss ? "opacity-70" : ""} ${revealed ? "" : "hover:bg-hover"}`}
                  >
                    <Avatar src={f.avatarUrl} name={f.username} size={40} />
                    <span className="min-w-0 flex-1 truncate text-base font-medium text-ink-0">{f.username}</span>
                    {isAuthor && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
                    {isMiss && <X className="size-4 shrink-0 text-ink-400" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>

          <div aria-live="polite" className="mt-5 min-h-12">
            {revealed && (
              <p className="text-base">
                <strong className={guess === current.authorId ? "text-accent" : "text-ink-0"}>
                  {whoVerdict(guess === current.authorId, current.faces.find((f) => f.id === guess)?.username ?? "", current.author.username)}
                </strong>
              </p>
            )}
          </div>

          <div className="pin-above-tabs mt-6 -mx-4 border-t border-line bg-page/95 px-4 py-3 sm:-mx-6 sm:px-6">
            {revealed ? (
              <button type="button" onClick={() => setState({ ...state, at: state.at + 1 })} className="btn-primary min-h-11 w-full px-5">
                {state.at + 1 < total ? "Next take" : "See how you did"}
                <ArrowRight className="size-4" aria-hidden />
              </button>
            ) : (
              <p className="py-2 text-center text-sm text-ink-400">Choose a face to guess. No second tries.</p>
            )}
          </div>
        </>
      )}
    </>
  );
}

function Summary({ room, rounds, guesses, me }: { room: WhoRoom; rounds: WhoRound[]; guesses: string[]; me: string }) {
  const [posted, setPosted] = useState(false);
  const name = (id: string) => room.members.find((m) => m.id === id)?.username ?? "someone";
  const rights = rounds.flatMap((r, i) => (guesses[i] === r.authorId ? [{ author: r.author.username, at: i }] : []));
  const missIndex = rounds.findIndex((r, i) => guesses[i] && guesses[i] !== r.authorId);
  const firstMiss = missIndex >= 0 ? { author: rounds[missIndex].author.username, guessed: name(guesses[missIndex]), film: rounds[missIndex].film } : null;
  const best = bestLine(rights);

  const post = async () => {
    if (posted) return;
    setPosted(true);
    const text = `Who said it? I got ${rights.length} of ${rounds.length} from our takes today. ${best} ${linkTo(`/app/play/who?room=${encodeURIComponent(room.club.slug)}`)}`;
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
    <>
      <section aria-labelledby="who-summary" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong sm:p-6">
        <h2 id="who-summary" className="text-3xl leading-tight text-ink-0">
          {best}
        </h2>
        <p className="mt-2 text-base text-ink-400">
          {whoScoreLine(rights.length, rounds.length)} {fooledLine(firstMiss)}
        </p>
        <ol className="mt-5 flex flex-col divide-y divide-line">
          {rounds.map((r, i) => {
            const ok = guesses[i] === r.authorId;
            return (
              <li key={i} className="flex items-center gap-3 py-3">
                <Faces people={[{ username: r.author.username, avatarUrl: r.author.avatarUrl }]} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink-0">&ldquo;{r.body}&rdquo;</p>
                  <p className="truncate text-xs text-ink-500">
                    {r.author.username}
                    {r.film ? ` on ${r.film}` : ""} · you said {guesses[i] ? name(guesses[i]) : "nobody"}
                  </p>
                </div>
                <span aria-label={ok ? "You got it" : "Missed"} className={`grid size-6 shrink-0 place-items-center rounded-full ${ok ? "bg-action text-on-action" : "bg-active text-ink-0"}`}>
                  {ok ? <Check className="size-3" aria-hidden /> : <X className="size-3" aria-hidden />}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-sm text-ink-500">Nothing carries over. A new round opens tomorrow, from the takes you all write.</p>
      </section>

      <div className="pin-above-tabs mt-8 -mx-4 border-t border-line bg-page/95 px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/app/play" className="btn-ghost min-h-11 px-4">
            Back to Play
          </Link>
          <button type="button" onClick={() => void post()} disabled={posted} className="btn-primary min-h-11 px-5 disabled:opacity-70">
            <MessageSquareText className="size-4" aria-hidden />
            {posted ? `Posted to ${room.club.name}` : `Post it to ${room.club.name}`}
          </button>
        </div>
      </div>
    </>
  );
}
