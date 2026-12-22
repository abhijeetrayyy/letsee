"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, ArrowRight, Check, LoaderCircle, Lock, RotateCcw, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import MarkSheet from "@components/ds/MarkSheet";
import PhoneBar from "@components/ds/PhoneBar";
import FilmStill from "@components/rooms/FilmStill";
import { useFilm } from "@components/rooms/useFilm";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import { answered, cardKey, chipsFor, firstMatch, nextCard, partnerLine, startSlots, votesOf } from "@/lib/rooms/duel";
import { clockLabel, doneLabel, runtimeLabel, type DeckCard } from "@/lib/rooms/events";
import SwipeCard from "./SwipeCard";
import { findLock, useDuel, type DuelLock, type DuelPerson } from "./useDuel";

/**
 * Decide tonight, the duel (boards DecideSwipe and DecideMatch): everyone
 * swipes the same twelve — No, Maybe, Yes, or drag the card — and the first
 * title you all said yes to wins. Only matches are ever shown; a no is never shown to anyone.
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

  /** False when it didn't save, so a dragged card can come back. */
  const say = async (verdict: "in" | "out" | "maybe"): Promise<boolean> => {
    if (!card || busy) return false;
    const k = cardKey(card);
    if (verdict === "maybe") {
      setMaybes((m) => [...m.filter((x) => x !== k), k]);
      setLast({ card, said: "maybe", text: "A maybe. If no yes is shared, maybes come back round." });
      return true;
    }
    setBusy(true);
    const ok = await duel.vote(card, verdict);
    setBusy(false);
    if (!ok) {
      toast.error("That didn't save. Check your connection.");
      return false;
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
    return true;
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

  const place = `${Math.min(done + 1, deck.length)} of ${deck.length}`;
  const behind = card ? deck.filter((c) => cardKey(c) !== cardKey(card) && !mine.has(cardKey(c)) && !maybes.includes(cardKey(c))).slice(0, 2) : [];

  return (
    <div data-theme="dark" data-film-top data-film-page className="flex min-h-dvh flex-col bg-page">
      <PhoneBar>
        <div className="flex w-[calc(100vw-5rem)] items-center gap-2">
          <h1 className="min-w-0 flex-1 truncate text-center font-sans text-base font-semibold tracking-normal text-ink-0">Decide tonight</h1>
          <Link href="/app/tonight" className="inline-flex h-11 shrink-0 items-center px-2.5 text-sm font-medium text-ink-400">
            Setup
          </Link>
        </div>
      </PhoneBar>
      <div className="mx-auto flex w-full max-w-app flex-1 flex-col px-6 pb-8 pt-1 md:px-gutter md:pt-6">
        <header className="mb-2 hidden items-center gap-3 md:flex">
          <Link href="/app/tonight" aria-label="Back to setup" className="-ml-3 grid size-11 place-items-center rounded-full text-ink-300 transition-colors hover:bg-hover hover:text-ink-0">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <h1 className="text-3xl text-ink-0">Decide tonight</h1>
        </header>

        {showMatch ? (
          <MatchCard card={match!} people={people} me={me} start={duel.start} onPlan={() => setPlanning(true)} onKeep={() => setSeenMatch(cardKey(match!))} />
        ) : (
          <>
            {others.length > 0 && <Partners others={others} deck={deck} votes={duel.votes} quiet={duel.quiet} onCheck={duel.checkAgain} />}
            {card ? (
              <>
                <SwipeCard key={`${cardKey(card)}:${maybes.length}`} card={card} next={behind} label={card.name} disabled={busy} onAnswer={say}>
                  <CardWords card={card} me={me} people={people} nameOf={nameOf} start={duel.start} />
                </SwipeCard>
                <div className="mt-11 flex items-start justify-center gap-7.5" role="group" aria-label={`Your answer for ${card.name}`}>
                  <Answer onClick={() => void say("out")} disabled={busy} label="No" name="No, not tonight">
                    <X className="size-6.5" aria-hidden />
                  </Answer>
                  <Answer onClick={() => void say("maybe")} disabled={busy} label="Maybe" name="Maybe" small>
                    <span aria-hidden className="text-xl font-semibold leading-none">
                      ?
                    </span>
                  </Answer>
                  <Answer onClick={() => void say("in")} disabled={busy} label="Yes" name="Yes, watch this tonight" primary>
                    <Check className="size-7" strokeWidth={2.5} aria-hidden />
                  </Answer>
                </div>
              </>
            ) : (
              <Finished match={match} others={others} onPlan={() => setPlanning(true)} />
            )}

            <div aria-live="polite" className="mt-3.5 flex min-h-16 flex-col items-center gap-0.5 text-center">
              {last ? (
                <>
                  <p className="max-w-80 text-sm text-ink-0 text-pretty max-md:[body:has(.tab-bar)_&]:max-w-60">{last.text}</p>
                  <button type="button" onClick={() => void undo()} className="inline-flex min-h-11 items-center px-3.5 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
                    Undo
                  </button>
                </>
              ) : others.length > 0 ? (
                <p className="max-w-80 text-sm text-ink-500 text-pretty max-md:[body:has(.tab-bar)_&]:max-w-60">
                  {otherNames} only {others.length === 1 ? "sees" : "see"} what you {others.length === 1 ? "both" : "all"} say yes to. Your nos stay yours.
                </p>
              ) : null}
            </div>
            {card && <p className="text-center font-mono text-xs tabular-nums text-ink-500">{place}</p>}
          </>
        )}
      </div>
    </div>
  );
}

/** Who else is choosing: a pill each, over the card. */
function Partners({ others, deck, votes, quiet, onCheck }: { others: DuelPerson[]; deck: DeckCard[]; votes: DuelState["votes"]; quiet: boolean; onCheck: () => void }) {
  return (
    <ul className="mb-4 flex flex-wrap items-center justify-center gap-2">
      {others.map((o) => {
        const done = answered(deck, votes, o.id);
        return (
          <li key={o.id} className="inline-flex h-9 max-w-full items-center gap-2 rounded-full bg-raised pl-1 pr-3.5 text-sm text-ink-400 ring-1 ring-inset ring-line-strong">
            <span className="relative shrink-0">
              <Avatar src={o.avatarUrl} name={o.username} size={28} />
              {done > 0 && done < deck.length && <span aria-hidden className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-raised bg-accent" />}
            </span>
            <span className="truncate">{partnerLine(o.username, done, deck.length)}</span>
          </li>
        );
      })}
      {quiet && (
        <li>
          <button type="button" onClick={onCheck} className="btn-ghost min-h-11 text-sm">
            Check again
          </button>
        </li>
      )}
    </ul>
  );
}

/** Over the poster's fade: why it's here, its name, how long and until when, where. */
function CardWords({ card, me, people, nameOf, start }: { card: DeckCard; me: string; people: DuelPerson[]; nameOf: Map<string, string>; start: string | null }) {
  const chips = chipsFor(card, me, nameOf, people.map((p) => p.id));
  const faces = (ids: string[]) => ids.map((id) => people.find((p) => p.id === id)).filter((p): p is DuelPerson => !!p).map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }));
  const done = card.runtime ? doneLabel(start ?? startSlots()[0], card.runtime) : null;
  const meta = [card.year, runtimeLabel(card.runtime)].filter(Boolean).join(" · ");
  return (
    <>
      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <li key={c.text} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-raised/85 pl-1 pr-2.5 text-xs font-medium text-ink-0 ring-1 ring-inset ring-line-bold">
              <Faces people={faces(c.faces)} size={20} />
              {c.text}
            </li>
          ))}
        </ul>
      )}
      <h2 className="text-3xl leading-none text-ink-0">
        <Link href={titlePath(card.type, card.id, card.name)} draggable={false} className="hover:underline hover:decoration-line-input hover:underline-offset-4">
          {card.name}
        </Link>
      </h2>
      {(meta || done) && (
        <p className="font-mono text-xs text-ink-400">
          {meta}
          {done && (
            <>
              {meta && " · "}done by <span className="text-ink-0">{done}</span>
            </>
          )}
        </p>
      )}
      {card.service && <p className="text-sm text-ink-400">On {card.service}</p>}
    </>
  );
}

function Answer({ onClick, disabled, label, name, primary = false, small = false, children }: { onClick: () => void; disabled: boolean; label: string; name: string; primary?: boolean; small?: boolean; children: React.ReactNode }) {
  return (
    <span className={`flex flex-col items-center gap-1.5 ${small ? "pt-1" : ""}`}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={name}
        className={`grid place-items-center rounded-full transition-colors disabled:opacity-60 ${small ? "size-14" : "size-16"} ${
          primary ? "bg-action text-on-action shadow-xl shadow-action/25 hover:bg-action-hover active:bg-action-press" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-bold hover:bg-hover"
        }`}
      >
        {children}
      </button>
      <span aria-hidden className={`text-xs ${primary ? "font-semibold text-ink-0" : "text-ink-500"}`}>
        {label}
      </span>
    </span>
  );
}

/** The moment: the poster ringed in green, your faces on it, and what happens now. */
function MatchCard({ card, people, me, start, onPlan, onKeep }: { card: DeckCard; people: DuelPerson[]; me: string; start: string | null; onPlan: () => void; onKeep: () => void }) {
  const others = people.filter((p) => p.id !== me);
  const at = start ?? startSlots()[0];
  const line = [`Start ${clockLabel(at)}`, card.runtime ? `done ${doneLabel(at, card.runtime)}` : null, card.service].filter(Boolean).join(" · ");
  return (
    <section aria-labelledby="its-a-match" className="m-auto flex w-full max-w-80 flex-col items-center gap-5 py-8 text-center">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(card.poster, "w342")} alt="" className="aspect-2/3 w-33 rounded-card object-cover shadow-2xl ring-3 ring-action ring-offset-4 ring-offset-page" />
        <span className="absolute inset-x-0 -bottom-4 flex justify-center">
          <Faces people={people.map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }))} size={40} max={4} />
        </span>
      </div>
      <div className="mt-2 flex flex-col gap-2">
        <h2 id="its-a-match" className="text-5xl leading-none text-ink-0">
          {others.length ? "It's a match" : "A yes"}
        </h2>
        <p className="text-base text-ink-400 text-pretty">
          {others.length ? <>You and {names(others.map((o) => o.username))} {others.length > 1 ? "all" : "both"} said yes to </> : <>You said yes to </>}
          {card.name}.
        </p>
        <p className="font-mono text-xs text-ink-0">{line}</p>
      </div>
      <div className="flex w-full flex-col gap-1.5">
        <button type="button" onClick={onPlan} className="btn-primary h-13 w-full text-base">
          See tonight&apos;s plan
          <ArrowRight className="size-4.5" aria-hidden />
        </button>
        <button type="button" onClick={onKeep} className="btn-ghost h-11 text-sm">
          Keep swiping
        </button>
      </div>
    </section>
  );
}

function Finished({ match, others, onPlan }: { match: DeckCard | null; others: DuelPerson[]; onPlan: () => void }) {
  return (
    <section className="m-auto flex w-full max-w-80 flex-col items-center gap-3 py-10 text-center">
      <h2 className="text-3xl text-ink-0">That&apos;s all twelve</h2>
      {match ? (
        <>
          <p className="text-base text-ink-400">
            Your match is <span className="font-semibold text-ink-0">{match.name}</span>.
          </p>
          <button type="button" onClick={onPlan} className="btn-primary mt-2 h-13 w-full text-base">
            See tonight&apos;s plan
            <ArrowRight className="size-4.5" aria-hidden />
          </button>
        </>
      ) : (
        <>
          <p className="text-base text-ink-400 text-pretty">
            {others.length
              ? `No yes you share yet. When ${names(others.map((o) => o.username))} ${others.length === 1 ? "finishes" : "finish"}, a match shows here.`
              : "Nothing was a yes tonight. Try another length or mood."}
          </p>
          <Link href="/app/tonight" className="btn-secondary mt-2 h-12 text-base">
            <RotateCcw className="size-4" aria-hidden />
            Start again
          </Link>
        </>
      )}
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
  const done = card.runtime ? doneLabel(when, card.runtime) : null;
  const lockedBy = lock && lock.by !== me ? duel.people.find((p) => p.id === lock.by)?.username ?? "Someone" : null;
  const roomHref = first ? `/app/people/${encodeURIComponent(first.username)}` : null;
  const film = useFilm({ itemType: card.type, itemId: card.id });
  // Something else you all said yes to, for another night.
  const also = useMemo(() => {
    if (!others.length) return null;
    const yes = duel.people.map((p) => votesOf(duel.deck, duel.votes, p.id));
    return duel.deck.find((c) => cardKey(c) !== cardKey(card) && yes.every((v) => v.get(cardKey(c)) === "in")) ?? null;
  }, [duel.people, duel.deck, duel.votes, card, others.length]);
  const [saving, setSaving] = useState(false);
  const back = "-ml-3 hidden size-11 place-items-center rounded-full bg-page/60 text-ink-0 transition-colors hover:bg-hover md:grid";

  return (
    <div data-theme="dark" data-film-top data-film-page className="relative isolate min-h-dvh overflow-hidden bg-page">
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-118 md:h-150">
        <FilmStill film={film} poster={card.poster} size="w1280" eager />
        <span className="absolute inset-0 bg-linear-to-t from-page via-page/85 via-45% to-page/35" />
      </div>
      <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-app flex-col px-5 pb-10 pt-37 md:px-gutter md:pt-6">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Back to the twelve" className={back}>
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        ) : (
          <Link href="/app/tonight" aria-label="Decide something else" className={back}>
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        )}

        <div className="flex max-w-sheet flex-col gap-5 md:mt-auto md:pt-60">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Faces people={duel.people.map((p) => ({ username: p.username, avatarUrl: p.avatarUrl }))} size={40} max={4} />
              <p className="font-mono text-xs uppercase tracking-wider text-accent">{others.length ? "It's a match" : "Tonight"}</p>
            </div>
            <h1 className="text-4xl leading-tight text-ink-0 md:text-5xl md:leading-none">{others.length ? `You and ${who} ${others.length > 1 ? "all" : "both"} said yes` : "You said yes"}</h1>
            <p className="font-display text-2xl font-medium leading-tight text-ink-0">{card.name}</p>
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-400">
              Start
              {lock || checking ? (
                <strong className="font-mono font-medium text-ink-0">{clockLabel(when)}</strong>
              ) : (
                <select
                  aria-label="Starting at"
                  value={at}
                  onChange={(e) => setAt(e.target.value)}
                  className="h-11 rounded-full bg-raised px-3 font-mono text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input focus:outline-none focus-visible:ring-2 focus-visible:ring-focus md:h-9 md:text-sm"
                >
                  {slots.map((s) => (
                    <option key={s} value={s}>
                      {clockLabel(s)}
                    </option>
                  ))}
                </select>
              )}
              {done && (
                <>
                  · done <strong className="font-mono font-medium text-ink-0">{done}</strong>
                </>
              )}
              {card.service && <>· {card.service}</>}
            </p>
            {card.runtime ? <Evening start={when} minutes={card.runtime} /> : null}
          </div>

          {checking ? (
            <div className="flex h-13 items-center justify-center">
              <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
              <span className="sr-only">Loading</span>
            </div>
          ) : lock ? (
            <section aria-live="polite" className="flex flex-col gap-2.5 rounded-card bg-raised p-3.5 ring-1 ring-inset ring-line-strong">
              <p className="flex items-center gap-2 text-sm font-semibold text-accent">
                <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
                {lockedBy ? `${lockedBy} locked it in.` : others.length ? `Locked in. Posted in your room with ${who}.` : `Locked in. Enjoy ${card.name}.`}
              </p>
              <div className="flex items-center gap-3 rounded-control bg-page p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getPosterUrl(card.poster, "w92")} alt="" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
                <p className="min-w-0 leading-snug">
                  <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">Tonight · {clockLabel(when)}</span>
                  <strong className="block text-base font-semibold text-ink-0">{card.name}</strong>
                  <span className="block text-sm text-ink-400">{[others.length ? `You and ${who}` : null, card.service, done ? `done ${done}` : null].filter(Boolean).join(" · ")}</span>
                </p>
              </div>
              {others.length > 0 && <p className="text-sm text-ink-400">Log it together when the credits roll.</p>}
              <div className="flex items-center gap-2">
                {roomHref && (
                  <Link href={roomHref} className="inline-flex h-11.5 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-inverse px-4 text-base font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
                    <span className="truncate">Go to your room with {first.username}</span>
                    <ArrowRight className="size-4 shrink-0" aria-hidden />
                  </Link>
                )}
                {!lockedBy && (
                  <button type="button" onClick={() => void undo()} disabled={busy} className="h-11.5 shrink-0 px-3 text-sm font-medium text-ink-400 underline underline-offset-4 hover:text-ink-0 disabled:opacity-60">
                    Undo
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className="flex flex-col gap-2.5">
              <button type="button" onClick={() => void lockIn()} disabled={busy} className="btn-primary h-13.5 w-full text-base disabled:opacity-60">
                {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                Lock it in for {clockLabel(at)}
              </button>
              <p className="text-center text-sm text-ink-500 text-pretty">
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

          <div className="grid grid-cols-2 gap-2">
            <Link href={titlePath(card.type, card.id, card.name)} className="inline-flex h-12 items-center justify-center rounded-full bg-raised text-base font-medium text-ink-0 ring-1 ring-inset ring-line-bold transition-colors hover:bg-hover">
              Open the {card.type === "tv" ? "series" : "film"}
            </Link>
            <Link href="/app/tonight" className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full text-base font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover">
              <RotateCcw className="size-4" aria-hidden />
              Start again
            </Link>
          </div>

          {also && (
            <div className="flex items-center gap-3 border-t border-line-strong pt-4">
              <Link href={titlePath(also.type, also.id, also.name)} className="flex min-w-0 flex-1 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getPosterUrl(also.poster, "w92")} alt="" loading="lazy" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
                <span className="min-w-0 leading-snug">
                  <span className="block text-sm text-ink-500">Also a yes for {others.length > 1 ? "all of you" : "both"}</span>
                  <strong className="block truncate text-base font-semibold text-ink-0">{also.name}</strong>
                  <span className="block truncate font-mono text-xs text-ink-400">{[also.year, runtimeLabel(also.runtime), also.service].filter(Boolean).join(" · ")}</span>
                </span>
              </Link>
              <button type="button" onClick={() => setSaving(true)} aria-haspopup="dialog" className="h-11 shrink-0 px-2 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
                Save it for later
              </button>
              {saving && <MarkSheet title={{ itemId: also.id, itemType: also.type, itemName: also.name, imageUrl: also.poster }} onClose={() => setSaving(false)} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** The evening as a line: when it starts, how much of it the film takes, and midnight — or when it's done, past that. */
function Evening({ start, minutes }: { start: string; minutes: number }) {
  const from = new Date(start);
  const midnight = new Date(from);
  midnight.setHours(24, 0, 0, 0);
  const left = (midnight.getTime() - from.getTime()) / 60_000;
  const late = minutes >= left;
  return (
    <div aria-hidden className="grid gap-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-line-strong">
        <div className="h-full rounded-full bg-accent" style={{ width: `${late ? 100 : Math.round((minutes / left) * 100)}%` }} />
      </div>
      <div className="flex justify-between font-mono text-xs uppercase text-ink-500">
        <span>{clockLabel(start)}</span>
        <span>{runtimeLabel(minutes)}</span>
        <span>{late ? doneLabel(start, minutes) : "Midnight"}</span>
      </div>
    </div>
  );
}
