"use client";

import { useState } from "react";
import { Check, Film, Lightbulb, Lock, User, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { useLocalDay } from "@/lib/play/date";
import { usePuzzleDay } from "@/lib/play/puzzles";
import { useStored } from "@/lib/play/store";
import { saveResult, useDayResults } from "@/lib/play/results";
import { useRoomPeople } from "@/lib/play/people";
import { faceUrl, posterUrl } from "@/lib/play/images";
import { CHAIN_START, STEPS, chainDone, chainFromScore, chainScore, choose, optionsFor, wrongKey, type ChainState } from "@/lib/play/chain";
import { CHAIN_HINT, chainDid, chainLocked, chainPrompt, chainWrong, turnsLine } from "@/lib/play/copy";
import type { ChainPuzzle } from "@/lib/play/types";
import { GameHeader, NoPuzzle, PeopleDid } from "./parts";
import { TellButton } from "./Tell";

/**
 * Cast chain (board CastChain): link two actors through films and the
 * people in them. The road and every wrong turn were checked once, offline,
 * against full credits; here it is only the choosing.
 */
export default function ChainGame() {
  const day = useLocalDay();
  const { user } = useAuth();
  const me = user?.id ?? null;
  const { chain, loading, failed } = usePuzzleDay(day);
  const results = useDayResults(day, me);
  const [stored, setStored] = useStored<ChainState>(day ? `play:chain:${day}` : null, CHAIN_START);
  const mine = results.forGame("chain").mine;
  const state = !chainDone(stored) && mine ? chainFromScore() : stored;
  const shownScore = chainDone(stored) ? chainScore(stored) : (mine?.score ?? chainScore(stored));
  // What the last tap said; cleared by the next one. Starts as the hint.
  const [said, setSaid] = useState<{ kind: "lock" | "wrong"; text: string } | null>(null);

  const pick = (index: number) => {
    if (!chain || !day) return;
    const { state: next, right } = choose(state, chain, index);
    if (right === null) return;
    const o = optionsFor(chain, state.step).options[index];
    const label = o.kind === "film" ? o.item.title : o.item.name;
    setSaid(right ? { kind: "lock", text: chainLocked(chain, state.step) } : { kind: "wrong", text: chainWrong(chain, state.step, label) });
    setStored(next);
    if (chainDone(next) && me) void saveResult(me, "chain", day, chainScore(next)).then((ok) => {
        if (ok) void results.refresh();
      });
  };

  return (
    <div data-theme="dark" className="min-h-screen bg-page text-ink-300">
      <div className="mx-auto max-w-read px-4 pb-28 sm:px-6">
        <GameHeader title="Cast chain" day={day} />
        {!day || loading ? (
          <div className="h-40 rounded-card bg-raised" aria-hidden />
        ) : !chain ? (
          <NoPuzzle failed={failed} />
        ) : (
          <>
            <Strip puzzle={chain} state={state} />
            {chainDone(state) ? (
              <Finished puzzle={chain} wrong={shownScore} me={me} theirs={results.forGame("chain").theirs} available={results.available} />
            ) : (
              <Step puzzle={chain} state={state} onPick={pick} said={said} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The road so far: from, film, person, film, to — each slot filled as it's locked. */
function Strip({ puzzle, state }: { puzzle: ChainPuzzle; state: ChainState }) {
  const slots = [
    { kind: "film" as const, img: posterUrl(puzzle.film1.poster, "w154"), name: puzzle.film1.title },
    { kind: "person" as const, img: faceUrl(puzzle.via.profile), name: puzzle.via.name },
    { kind: "film" as const, img: posterUrl(puzzle.film2.poster, "w154"), name: puzzle.film2.title },
  ];
  const done = chainDone(state);
  return (
    <section aria-label="Your chain so far" className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong sm:p-5">
      <ol className="flex items-center justify-between gap-1">
        <End person={puzzle.from} />
        {slots.map((s, i) => {
          const locked = state.step > i + 1;
          const active = state.step === i + 1;
          return (
            <li key={i} className="flex flex-1 items-center gap-1" aria-label={locked ? s.name : active ? `Step ${i + 1}, choosing now` : `Step ${i + 1}, still to come`}>
              <span aria-hidden className={`h-px flex-1 ${locked || state.step > i ? "bg-action" : "bg-line-strong"}`} />
              <span
                aria-hidden
                className={`relative grid shrink-0 place-items-center overflow-hidden ${s.kind === "film" ? "h-14 w-10 rounded-media" : "size-11 rounded-full"} ${
                  locked ? "ring-2 ring-action" : active ? "border border-dashed border-ink-0" : "border border-dashed border-line-input"
                }`}
              >
                {locked && s.img ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={s.img} alt="" className="h-full w-full object-cover" />
                ) : s.kind === "film" ? (
                  <Film className={`size-4 ${active ? "text-ink-0" : "text-ink-500"}`} />
                ) : (
                  <User className={`size-4 ${active ? "text-ink-0" : "text-ink-500"}`} />
                )}
              </span>
            </li>
          );
        })}
        <li className="flex flex-1 items-center gap-1" aria-hidden>
          <span className={`h-px flex-1 ${done ? "bg-action" : "bg-line-strong"}`} />
        </li>
        <End person={puzzle.to} />
      </ol>
      <div className="mt-3 flex items-start justify-between gap-3 text-xs">
        <span className="font-semibold text-ink-0">{puzzle.from.name}</span>
        <span className="font-mono uppercase tracking-wider text-ink-500">{done ? "2 films" : `Step ${state.step} of ${STEPS}`}</span>
        <span className="text-right font-semibold text-ink-0">{puzzle.to.name}</span>
      </div>
    </section>
  );
}

function End({ person }: { person: { name: string; profile: string | null } }) {
  return (
    <li className="shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={faceUrl(person.profile) ?? ""} alt={person.name} className="size-12 rounded-full object-cover ring-2 ring-line-strong sm:size-14" />
    </li>
  );
}

function Step({ puzzle, state, onPick, said }: { puzzle: ChainPuzzle; state: ChainState; onPick: (i: number) => void; said: { kind: "lock" | "wrong"; text: string } | null }) {
  const { prompt, sub } = chainPrompt(puzzle, state.step);
  const { options } = optionsFor(puzzle, state.step);
  return (
    <>
      <div className="mt-8">
        <h2 className="text-2xl leading-snug text-ink-0 sm:text-3xl">{prompt}</h2>
        <p className="mt-1 text-sm text-ink-400">{sub}</p>
      </div>
      <div role="group" aria-label={prompt} className="mt-5 flex flex-col gap-2.5">
        {options.map((o, i) => {
          const struck = state.wrong.includes(wrongKey(state.step, o.item.id));
          const label = o.kind === "film" ? o.item.title : o.item.name;
          const meta = o.kind === "film" ? (o.item.year ? String(o.item.year) : "") : (o.item.as ?? "");
          const img = o.kind === "film" ? posterUrl(o.item.poster, "w154") : faceUrl(o.item.profile);
          return (
            <button
              key={o.item.id}
              type="button"
              onClick={() => onPick(i)}
              disabled={struck}
              aria-label={struck ? `${label}, not this one` : `Choose ${label}`}
              className={`flex min-h-16 w-full items-center gap-4 rounded-card p-2.5 pr-4 text-left transition-colors ${struck ? "opacity-40 ring-1 ring-inset ring-line" : "bg-raised ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
            >
              {img ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={img} alt="" className={`shrink-0 object-cover ${o.kind === "film" ? "h-16 w-11 rounded-media" : "size-12 rounded-full"}`} />
              ) : (
                <span aria-hidden className={`grid shrink-0 place-items-center bg-hover ${o.kind === "film" ? "h-16 w-11 rounded-media" : "size-12 rounded-full"}`} />
              )}
              <span className="min-w-0 flex-1">
                <span className={`block text-base font-medium text-ink-0 ${struck ? "line-through" : ""}`}>{label}</span>
                {meta && <span className="block truncate text-sm text-ink-500">{meta}</span>}
              </span>
              {struck && <X className="size-4 shrink-0 text-ink-500" aria-hidden />}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className={`mt-6 flex items-start gap-3 rounded-card p-4 ring-1 ring-inset ${said?.kind === "lock" ? "ring-action" : said?.kind === "wrong" ? "ring-line-input" : "ring-line-strong"}`}>
        <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full ${said?.kind === "lock" ? "bg-action text-on-action" : "bg-active text-ink-0"}`}>
          {said?.kind === "lock" ? <Lock className="size-3.5" /> : said?.kind === "wrong" ? <X className="size-3.5" /> : <Lightbulb className="size-3.5" />}
        </span>
        <span className="text-sm text-ink-300">{said?.text ?? CHAIN_HINT}</span>
      </div>
    </>
  );
}

function Finished({
  puzzle,
  wrong,
  me,
  theirs,
  available,
}: {
  puzzle: ChainPuzzle;
  wrong: number;
  me: string | null;
  theirs: { person: { id: string; username: string; avatarUrl: string | null }; score: number }[];
  available: boolean;
}) {
  const roomPeople = useRoomPeople(me, true);
  const target = theirs[0]?.person ?? roomPeople[0] ?? null;
  const theirScore = theirs.find((t) => t.person.id === target?.id)?.score ?? null;
  const tellText = `I linked ${puzzle.from.name} to ${puzzle.to.name} in today's Cast chain${wrong === 0 ? " with no wrong turns" : ""}. ${
    theirScore === null ? "Your turn:" : `Saw you ${chainDid(theirScore)}.`
  }`;
  return (
    <>
      <section aria-labelledby="chain-done" className="mt-8">
        <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-accent">
          <Check className="size-3.5" aria-hidden />
          Chain complete
        </p>
        <h2 id="chain-done" className="mt-2 text-3xl text-ink-0">
          Done in 2 films
        </h2>
        <p className="mt-1 text-base text-ink-400">{turnsLine(wrong)} Two films is the shortest road today.</p>
        <ol className="mt-5 flex flex-col gap-3 border-l-2 border-action pl-4 text-base text-ink-300">
          <li>
            <strong className="text-ink-0">{puzzle.from.name}</strong>
            {puzzle.film1.fromAs ? ` plays ${puzzle.film1.fromAs} in ` : " is in "}
            <strong className="text-ink-0">{puzzle.film1.title}</strong>
          </li>
          <li>
            with <strong className="text-ink-0">{puzzle.via.name}</strong>
            {puzzle.film2.viaAs ? `, who plays ${puzzle.film2.viaAs} in ` : ", who is in "}
            <strong className="text-ink-0">{puzzle.film2.title}</strong>
          </li>
          <li>
            with <strong className="text-ink-0">{puzzle.to.name}</strong>
            {puzzle.film2.toAs ? ` as ${puzzle.film2.toAs}` : ""}
          </li>
        </ol>
      </section>

      <section aria-labelledby="chain-people" className="mt-10">
        <h2 id="chain-people" className="text-2xl text-ink-0">
          How your people did
        </h2>
        <div className="mt-4">
          {!me ? (
            <p className="text-base text-ink-400">
              <Link href={`/login?next=${encodeURIComponent("/app/play/chain")}`} className="font-medium text-accent underline decoration-line-input underline-offset-4">
                Sign in
              </Link>{" "}
              to see how your people did.
            </p>
          ) : theirs.length ? (
            <PeopleDid rows={theirs} line={chainDid} label="How your people did today" />
          ) : available ? (
            <p className="text-base text-ink-400">None of your people have linked today&apos;s pair yet.</p>
          ) : null}
        </div>
      </section>

      <div className="pin-above-tabs mt-10 -mx-4 border-t border-line bg-page/95 px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/app/play" className="btn-ghost min-h-11 px-4">
            Back to Play
          </Link>
          {me && target && <TellButton me={me} person={target} verb="Tell" text={tellText} path="/app/play/chain" primary />}
        </div>
      </div>
    </>
  );
}
