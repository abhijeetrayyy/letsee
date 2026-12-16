"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, Check, CircleHelp, LoaderCircle, RotateCcw, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { answered, cardKey, chipsFor, firstMatch, nextCard, partnerLine, startSlots, votesOf } from "@/lib/rooms/duel";
import { clockLabel, doneLabel, runtimeLabel, type DeckCard } from "@/lib/rooms/events";
import { findLock, useDuel, type DuelLock, type DuelPerson } from "./useDuel";

/**
 * Decide tonight, the duel (boards DecideSwipe and DecideMatch): everyone
 * swipes the same twelve — No, Maybe, Yes — and the first title you all said
 * yes to wins. Only matches are ever shown; a no is never shown to anyone.
 * Then **Lock it in** posts tonight's film into your room with them.
 */
export default function DecideDuel({ sessionId }: { sessionId: number }) {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const duel = useDuel(sessionId, me);

  if (status === "anon") {
    return (
      <Notice>
        <p className="text-base text-ink-0">Sign in to decide together.</p>
        <Link href={`/login?next=${encodeURIComponent(`/app/tonight/${sessionId}`)}`} className="btn-primary min-h-11">
          Sign in
        </Link>
      </Notice>
    );
  }
  if (status === "loading" || duel.state === "loading") {
    return (
      <Notice>
        <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
        <span className="sr-only">Loading</span>
      </Notice>
    );
  }
  if (duel.state === "missing") {
    return (
      <Notice>
        <p className="text-base text-ink-0">This night isn&apos;t one you&apos;re in.</p>
        <p className="text-sm text-ink-400">Whoever started it can start another with you in it.</p>
        <Link href="/app/tonight" className="btn-secondary min-h-11">
          Decide something yourself
        </Link>
      </Notice>
    );
  }
  if (duel.state === "no-deck" || !duel.deck.length) {
    return (
      <Notice>
        <p className="text-base text-ink-0">The twelve didn&apos;t make it here.</p>
        <p className="text-sm text-ink-400">Start again and a fresh twelve goes to everyone.</p>
        <Link href="/app/tonight" className="btn-primary min-h-11">
          Start again
        </Link>
      </Notice>
    );
  }
  return <Duel me={me!} duel={duel} />;
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex max-w-read flex-col items-center gap-4 px-4 py-24 text-center">{children}</div>;
}

type DuelState = ReturnType<typeof useDuel>;

function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

function Duel({ me, duel }: { me: string; duel: DuelState }) {
  const { deck, votes, people, session } = duel;
  const ids = useMemo(() => people.map((p) => p.id), [people]);
  const others = people.filter((p) => p.id !== me);
  const nameOf = useMemo(() => new Map(people.map((p) => [p.id, p.username])), [people]);
  const otherNames = names(others.map((o) => o.username));

  const mine = useMemo(() => votesOf(deck, votes, me), [deck, votes, me]);
  const [maybes, setMaybes] = useState<string[]>([]);
  const card = nextCard(deck, mine, maybes);
  const match = useMemo(() => firstMatch(deck, votes, ids), [deck, votes, ids]);
  const decided = session?.decided ? deck.find((c) => c.id === session.decided!.id && c.type === session.decided!.type) ?? null : null;

  const [seenMatch, setSeenMatch] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [last, setLast] = useState<{ card: DeckCard; said: "in" | "out" | "maybe"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const say = async (verdict: "in" | "out" | "maybe") => {
    if (!card || busy) return;
    const k = cardKey(card);
    if (verdict === "maybe") {
      setMaybes((m) => [...m.filter((x) => x !== k), k]);
      setLast({ card, said: "maybe", text: "A maybe. If no yes is shared, maybes come back round." });
      return;
    }
    setBusy(true);
    const ok = await duel.vote(card, verdict);
    setBusy(false);
    if (!ok) {
      toast.error("That didn't save. Check your connection.");
      return;
    }
    setMaybes((m) => m.filter((x) => x !== k));
    const text =
      verdict === "out"
        ? others.length
          ? `Not tonight. ${otherNames} never ${others.length === 1 ? "sees" : "see"} your no.`
          : "Not tonight."
        : others.length
          ? "Your yes is in. No match yet, keep going."
          : "A yes.";
    setLast({ card, said: verdict, text });
  };

  const undo = async () => {
    if (!last) return;
    const k = cardKey(last.card);
    if (last.said === "maybe") setMaybes((m) => m.filter((x) => x !== k));
    else if (!(await duel.unvote(last.card))) {
      toast.error("Couldn't undo that.");
      return;
    }
    setLast(null);
  };

  // Keys for the three answers, when nothing else has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (planning || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      if (e.key === "ArrowLeft") void say("out");
      else if (e.key === "ArrowRight") void say("in");
      else if (e.key === "ArrowDown") void say("maybe");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const winner = decided ?? match;
  if (planning && winner) {
    return <Plan me={me} duel={duel} card={winner} others={others} onBack={() => setPlanning(false)} />;
  }
  if (decided) {
    return <Plan me={me} duel={duel} card={decided} others={others} onBack={null} />;
  }

  const showMatch = match && seenMatch !== cardKey(match);
  const done = answered(deck, votes, me);

  return (
    <div data-theme="dark" className="min-h-dvh bg-page">
      <div className="mx-auto flex w-full max-w-read flex-col gap-5 px-4 pb-16 pt-4 sm:pt-8">
        <header className="flex items-center gap-3">
          <Link href="/app/tonight" aria-label="Back to setup" className="-ml-2 flex size-11 items-center justify-center rounded-full text-ink-300 hover:bg-hover hover:text-ink-0">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <h1 className="flex-1 text-2xl text-ink-0">Decide tonight</h1>
          <span className="font-mono text-xs tabular-nums text-ink-500">
            {Math.min(done + 1, deck.length)} of {deck.length}
          </span>
        </header>

        {others.length > 0 && <Partners others={others} deck={deck} votes={duel.votes} quiet={duel.quiet} onCheck={duel.checkAgain} />}

        {showMatch ? (
          <MatchCard
            card={match!}
            people={people}
            me={me}
            start={duel.start}
            onPlan={() => setPlanning(true)}
            onKeep={() => setSeenMatch(cardKey(match!))}
          />
        ) : card ? (
          <>
            <Card card={card} me={me} people={people} nameOf={nameOf} start={duel.start} />
            <div className="grid grid-cols-3 gap-3" role="group" aria-label={`Your answer for ${card.name}`}>
              <Answer onClick={() => void say("out")} disabled={busy} label="No" icon={<X className="size-6" aria-hidden />} />
              <Answer onClick={() => void say("maybe")} disabled={busy} label="Maybe" icon={<CircleHelp className="size-6" aria-hidden />} />
              <Answer onClick={() => void say("in")} disabled={busy} label="Yes" icon={<Check className="size-6" aria-hidden />} primary />
            </div>
          </>
        ) : (
          <Finished match={match} others={others} onPlan={() => setPlanning(true)} />
        )}

        <div aria-live="polite" className="min-h-11">
          {last && !showMatch && (
            <p className="flex items-center gap-3 rounded-card bg-raised px-4 py-2.5 text-sm text-ink-300 ring-1 ring-inset ring-line-strong">
              <span className="min-w-0 flex-1">{last.text}</span>
              <button type="button" onClick={() => void undo()} className="btn-ghost min-h-11 shrink-0">
                Undo
              </button>
            </p>
          )}
        </div>

        {others.length > 0 && (
          <p className="text-center text-xs text-ink-500">
            {otherNames} only {others.length === 1 ? "sees" : "see"} what you all say yes to. Your nos stay yours.
          </p>
        )}
      </div>
    </div>
  );
}

function Partners({ others, deck, votes, quiet, onCheck }: { others: DuelPerson[]; deck: DeckCard[]; votes: DuelState["votes"]; quiet: boolean; onCheck: () => void }) {
  return (
    <ul className="grid gap-2">
      {others.map((o) => (
        <li key={o.id} className="flex items-center gap-2.5 text-sm text-ink-300">
          <Avatar src={o.avatarUrl} name={o.username} size={28} />
          <span className="min-w-0 flex-1 truncate">{partnerLine(o.username, answered(deck, votes, o.id), deck.length)}</span>
          {quiet && (
            <button type="button" onClick={onCheck} className="btn-ghost min-h-11">
              Check again
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Card({ card, me, people, nameOf, start }: { card: DeckCard; me: string; people: DuelPerson[]; nameOf: Map<string, string>; start: string | null }) {
  const chips = chipsFor(card, me, nameOf, people.map((p) => p.id));
  const faces = (ids: string[]) => ids.map((id) => people.find((p) => p.id === id)).filter((p): p is DuelPerson => !!p).map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }));
  const at = start ?? startSlots()[0];
  const meta = [card.year, runtimeLabel(card.runtime), card.runtime ? `done by ${doneLabel(at, card.runtime)}` : null].filter(Boolean).join(" · ");
  return (
    <article aria-label={`${card.name}${meta ? `, ${meta}` : ""}`} className="flex flex-col gap-4">
      <div className="relative mx-auto w-full max-w-72">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(card.poster, "w500")} alt="" decoding="async" className="aspect-2/3 w-full rounded-card bg-hover object-cover shadow-2xl ring-1 ring-inset ring-line-strong" />
      </div>
      {chips.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2">
          {chips.map((c) => (
            <li key={c.text} className="inline-flex min-h-8 items-center gap-2 rounded-full bg-raised py-1 pl-1 pr-3 text-xs text-ink-200 ring-1 ring-inset ring-line-strong">
              <Faces people={faces(c.faces)} size={20} />
              {c.text}
            </li>
          ))}
        </ul>
      )}
      <div className="text-center">
        <h2 className="text-3xl leading-tight text-ink-0">
          <Link href={titlePath(card.type, card.id, card.name)} className="hover:underline hover:decoration-line-input hover:underline-offset-4">
            {card.name}
          </Link>
        </h2>
        {meta && <p className="mt-1 text-sm text-ink-400">{meta}</p>}
        {card.service && <p className="mt-1 text-sm text-ink-500">On {card.service}</p>}
      </div>
    </article>
  );
}

function Answer({ onClick, disabled, label, icon, primary = false }: { onClick: () => void; disabled: boolean; label: string; icon: React.ReactNode; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-card text-sm font-semibold transition-colors disabled:opacity-60 ${
        primary ? "bg-action text-on-action hover:bg-action-hover" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function MatchCard({ card, people, me, start, onPlan, onKeep }: { card: DeckCard; people: DuelPerson[]; me: string; start: string | null; onPlan: () => void; onKeep: () => void }) {
  const others = people.filter((p) => p.id !== me);
  const at = start ?? startSlots()[0];
  const line = [`Start ${clockLabel(at)}`, card.runtime ? `done ${doneLabel(at, card.runtime)}` : null, card.service].filter(Boolean).join(" · ");
  return (
    <section aria-labelledby="its-a-match" className="flex flex-col items-center gap-4 rounded-card bg-raised px-5 py-8 text-center ring-1 ring-inset ring-line-strong">
      <Faces people={people.map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }))} size={44} max={4} />
      <h2 id="its-a-match" className="text-3xl text-ink-0">
        {others.length ? "It's a match" : "A yes"}
      </h2>
      <p className="text-base text-ink-300">
        {others.length ? <>You and {names(others.map((o) => o.username))} both said yes to </> : <>You said yes to </>}
        <em className="font-display not-italic text-ink-0">{card.name}</em>.
      </p>
      <p className="text-sm text-ink-500">{line}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onPlan} className="btn-primary min-h-11">
          See tonight&apos;s plan
        </button>
        <button type="button" onClick={onKeep} className="btn-secondary min-h-11">
          Keep swiping
        </button>
      </div>
    </section>
  );
}

function Finished({ match, others, onPlan }: { match: DeckCard | null; others: DuelPerson[]; onPlan: () => void }) {
  if (match) {
    return (
      <section className="flex flex-col items-center gap-4 rounded-card bg-raised px-5 py-8 text-center ring-1 ring-inset ring-line-strong">
        <p className="text-base text-ink-300">
          That&apos;s all twelve. Your match is <em className="font-display not-italic text-ink-0">{match.name}</em>.
        </p>
        <button type="button" onClick={onPlan} className="btn-primary min-h-11">
          See tonight&apos;s plan
        </button>
      </section>
    );
  }
  return (
    <section className="flex flex-col items-center gap-4 rounded-card bg-raised px-5 py-8 text-center ring-1 ring-inset ring-line-strong">
      <p className="text-base text-ink-0">That&apos;s all twelve.</p>
      <p className="text-sm text-ink-400">
        {others.length
          ? `No yes you share yet. When ${names(others.map((o) => o.username))} ${others.length === 1 ? "finishes" : "finish"}, a match shows here.`
          : "Nothing was a yes tonight. Try another length or mood."}
      </p>
      <Link href="/app/tonight" className="btn-secondary min-h-11">
        <RotateCcw className="size-4" aria-hidden />
        Start again
      </Link>
    </section>
  );
}

/**
 * Tonight's plan (board DecideMatch): when, until when, where — and Lock it
 * in, which posts "Tonight: …" into your room with each of the others, with
 * Undo. Someone else may already have locked it; then it says so.
 */
function Plan({ me, duel, card, others, onBack }: { me: string; duel: DuelState; card: DeckCard; others: DuelPerson[]; onBack: (() => void) | null }) {
  const slots = useMemo(() => {
    const s = startSlots();
    return duel.start && !s.includes(duel.start) && Date.parse(duel.start) > Date.now() - 3600_000 ? [duel.start, ...s] : s;
  }, [duel.start]);
  const [at, setAt] = useState(slots[0]);
  const [lock, setLock] = useState<DuelLock | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const who = names(others.map((o) => o.username));
  const first = others[0];

  useEffect(() => {
    let alive = true;
    void findLock(duel.session?.id ?? 0, me).then((l) => {
      if (!alive) return;
      setLock(l);
      setChecking(false);
      if (l) duel.pause(true);
    });
    return () => {
      alive = false;
    };
    // Once, when the plan opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lockIn = async () => {
    if (busy) return;
    setBusy(true);
    // Someone may have got there first while this screen was open.
    const already = others.length ? await findLock(duel.session?.id ?? 0, me) : null;
    if (already) {
      setLock(already);
      setBusy(false);
      return;
    }
    const result = await duel.lock(card, at);
    setBusy(false);
    if (!result.ok) {
      toast.error("That didn't lock. Check your connection.");
      return;
    }
    setLock({ by: me, title: { id: card.id, type: card.type, name: card.name, poster: card.poster }, start: at, messageIds: result.messageIds });
  };

  const undo = async () => {
    if (!lock || busy) return;
    setBusy(true);
    const ok = await duel.unlock(lock.messageIds);
    setBusy(false);
    if (!ok) {
      toast.error("Couldn't take it back.");
      return;
    }
    setLock(null);
  };

  const when = lock?.start ?? at;
  const line = [`Start ${clockLabel(when)}`, card.runtime ? `done ${doneLabel(when, card.runtime)}` : null, card.service].filter(Boolean).join(" · ");
  const lockedBy = lock && lock.by !== me ? duel.people.find((p) => p.id === lock.by)?.username ?? "Someone" : null;
  const roomHref = first ? `/app/people/${encodeURIComponent(first.username)}` : null;

  return (
    <div data-theme="dark" className="relative isolate min-h-dvh overflow-hidden bg-page">
      <div aria-hidden className="absolute inset-0 -z-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(card.poster, "w342")} alt="" decoding="async" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60" style={{ filter: "blur(64px) saturate(1.5)" }} />
        <div className="absolute inset-0 bg-linear-to-b from-page/30 via-page/70 to-page" />
      </div>
      <div className="mx-auto flex w-full max-w-read flex-col gap-6 px-4 pb-16 pt-4 sm:pt-8">
        <header className="flex items-center gap-3">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="Back to the twelve" className="-ml-2 flex size-11 items-center justify-center rounded-full text-ink-300 hover:bg-hover hover:text-ink-0">
              <ArrowLeft className="size-5" aria-hidden />
            </button>
          ) : (
            <Link href="/app/tonight" aria-label="Decide something else" className="-ml-2 flex size-11 items-center justify-center rounded-full text-ink-300 hover:bg-hover hover:text-ink-0">
              <ArrowLeft className="size-5" aria-hidden />
            </Link>
          )}
          <Faces people={duel.people.map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }))} size={32} max={4} />
          <p className="font-mono text-xs uppercase tracking-wider text-accent">{others.length ? "It's a match" : "Tonight"}</p>
        </header>

        <div className="flex items-end gap-5">
          <Link href={titlePath(card.type, card.id, card.name)} aria-label={`Open ${card.name}`} className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(card.poster, "w342")} alt="" className="aspect-2/3 w-32 rounded-media object-cover shadow-2xl ring-1 ring-inset ring-line-strong sm:w-40" />
          </Link>
          <div className="min-w-0 pb-1">
            <p className="text-sm text-ink-300">{others.length ? `You and ${who} both said yes` : "You said yes"}</p>
            <h1 className="mt-1 text-3xl leading-tight text-ink-0 sm:text-4xl">{card.name}</h1>
            <p className="mt-2 text-sm text-ink-400">{line}</p>
          </div>
        </div>

        {card.runtime ? <Evening start={when} minutes={card.runtime} /> : null}

        {checking ? (
          <div className="flex h-11 items-center">
            <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
          </div>
        ) : lock ? (
          <section aria-live="polite" className="flex flex-col gap-4 rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong">
            <p className="text-base text-ink-0">
              {lockedBy ? `${lockedBy} locked it in.` : others.length ? `Locked in. Posted in your room with ${who}.` : `Enjoy ${card.name}.`}
            </p>
            <p className="font-mono text-xs uppercase tracking-wider text-ink-500">
              Tonight · {clockLabel(when)} · {card.name}
            </p>
            {others.length > 0 && <p className="text-sm text-ink-400">Log it together when the credits roll.</p>}
            <div className="flex flex-wrap items-center gap-3">
              {roomHref && (
                <Link href={roomHref} className="btn-primary min-h-11">
                  Go to your room with {first.username}
                </Link>
              )}
              {!lockedBy && (
                <button type="button" onClick={() => void undo()} disabled={busy} className="btn-ghost min-h-11">
                  Undo
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className="flex flex-col gap-3">
            <label className="flex items-center gap-3 text-sm text-ink-300">
              Starting at
              <select
                value={at}
                onChange={(e) => setAt(e.target.value)}
                className="h-11 rounded-control bg-raised px-3 text-base text-ink-0 ring-1 ring-inset ring-line-input focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {slots.map((s) => (
                  <option key={s} value={s}>
                    {clockLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void lockIn()} disabled={busy} className="btn-primary min-h-12 w-full text-base sm:w-auto">
              {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
              Lock it in for {clockLabel(at)}
            </button>
            <p className="text-sm text-ink-400">
              {others.length ? (
                <>
                  Posts &ldquo;Tonight: {card.name}&rdquo; in your room{others.length > 1 ? "s" : ""} with {who}.
                </>
              ) : (
                "Just you tonight. Nothing is posted anywhere."
              )}
            </p>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
          <Link href={titlePath(card.type, card.id, card.name)} className="btn-secondary min-h-11">
            Open the {card.type === "tv" ? "series" : "film"}
          </Link>
          <Link href="/app/tonight" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-400 hover:text-ink-0">
            <RotateCcw className="size-4" aria-hidden />
            Start again
          </Link>
        </div>
      </div>
    </div>
  );
}

/** The evening as a line: when it starts, how long, when it's done. */
function Evening({ start, minutes }: { start: string; minutes: number }) {
  return (
    <div aria-hidden className="grid gap-1.5">
      <div className="h-1.5 rounded-full bg-action" />
      <div className="flex justify-between font-mono text-xs uppercase tracking-wider text-ink-500">
        <span>{clockLabel(start)}</span>
        <span>{runtimeLabel(minutes)}</span>
        <span>{doneLabel(start, minutes)}</span>
      </div>
    </div>
  );
}
