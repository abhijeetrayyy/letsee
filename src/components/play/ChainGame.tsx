"use client";

import { Fragment, useState } from "react";
import { Check, Info, User, X } from "lucide-react";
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
import { FACE, GameFoot, GameHeader, NoPuzzle, PeopleList } from "./parts";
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
    <div data-theme="dark" data-film-top data-film-page className="flex min-h-screen flex-col bg-page text-ink-300">
      <div className={`mx-auto w-full max-w-read flex-1 px-4 sm:px-6 ${me ? "pb-24" : "pb-10"}`}>
        <GameHeader title="Cast chain" day={day} />
        {!day || loading ? (
          <div className="mt-1 h-29 rounded-card bg-raised" aria-hidden />
        ) : !chain ? (
          <NoPuzzle failed={failed} />
        ) : (
          <>
            <Strip puzzle={chain} state={state} />
            {chainDone(state) ? (
              <Finished puzzle={chain} wrong={shownScore} me={me} theirs={results.forGame("chain").theirs} available={results.available} />
            ) : (
              <Step puzzle={chain} state={state} onPick={pick} said={said} first={me ? results.forGame("chain").theirs[0] : undefined} />
            )}
          </>
        )}
      </div>
      {day && chain && chainDone(state) && <Foot puzzle={chain} wrong={shownScore} me={me} theirs={results.forGame("chain").theirs} />}
    </div>
  );
}

type Did = { person: { id: string; username: string; avatarUrl: string | null }; score: number };

/** The road so far: from, film, person, film, to — each slot filled as it's locked, each link drawn in when both its ends are. */
function Strip({ puzzle, state }: { puzzle: ChainPuzzle; state: ChainState }) {
  const slots = [
    { kind: "film" as const, img: posterUrl(puzzle.film1.poster, "w154"), name: puzzle.film1.title },
    { kind: "person" as const, img: faceUrl(puzzle.via.profile), name: puzzle.via.name },
    { kind: "film" as const, img: posterUrl(puzzle.film2.poster, "w154"), name: puzzle.film2.title },
  ];
  const done = chainDone(state);
  const link = (on: boolean) => <li aria-hidden className={`mx-0.75 h-0 flex-1 border-t-2 ${on ? "border-action" : "border-dashed border-line-input"}`} />;
  return (
    <section aria-label="Your chain so far" className="mt-1 rounded-card border border-line-strong bg-raised px-3 pb-2.5 pt-3.5 sm:px-5 sm:pb-4 sm:pt-5">
      <ol className="flex items-center">
        <End person={puzzle.from} />
        {link(state.step > 1)}
        {slots.map((s, i) => {
          const locked = state.step > i + 1;
          const active = state.step === i + 1;
          return (
            <Fragment key={i}>
              <li
                aria-label={locked ? s.name : active ? `Step ${i + 1}, choosing now` : `Step ${i + 1}, still to come`}
                className={`grid shrink-0 place-items-center overflow-hidden border bg-page ${s.kind === "film" ? "h-15 w-10 rounded-media" : "size-12 rounded-full"} ${
                  locked ? "border-action" : active ? "border-dashed border-ink-0 text-ink-0" : "border-dashed border-line-input text-ink-500"
                }`}
              >
                {locked && s.img ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={s.img} alt="" className={`h-full w-full ${s.kind === "film" ? "object-cover" : FACE}`} />
                ) : s.kind === "film" ? (
                  <span aria-hidden className="font-mono text-xs uppercase tracking-tighter">
                    Film
                  </span>
                ) : (
                  <User className="size-4.5" aria-hidden />
                )}
              </li>
              {link(state.step > Math.min(i + 2, STEPS))}
            </Fragment>
          );
        })}
        <End person={puzzle.to} />
      </ol>
      <div className="mt-2 flex items-baseline justify-between gap-3 text-sm font-semibold leading-tight text-ink-0">
        <span className="min-w-0">{puzzle.from.name}</span>
        <span className="shrink-0 font-mono text-xs font-medium uppercase tracking-wide text-ink-500">{done ? "2 films" : `Step ${state.step} of ${STEPS}`}</span>
        <span className="min-w-0 text-right">{puzzle.to.name}</span>
      </div>
    </section>
  );
}

function End({ person }: { person: { name: string; profile: string | null } }) {
  return (
    <li className="shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={faceUrl(person.profile) ?? ""} alt={person.name} className={`size-14 rounded-full ring-2 ring-ink-0 ${FACE}`} />
    </li>
  );
}

function Step({ puzzle, state, onPick, said, first }: { puzzle: ChainPuzzle; state: ChainState; onPick: (i: number) => void; said: { kind: "lock" | "wrong"; text: string } | null; first?: Did }) {
  const { prompt, sub } = chainPrompt(puzzle, state.step);
  const { options } = optionsFor(puzzle, state.step);
  return (
    <>
      <div className="mt-5.5 lg:mt-8">
        <h2 className="text-pretty text-2xl leading-tight text-ink-0 sm:text-3xl">{prompt}</h2>
        <p className="mt-1 text-sm text-ink-400">{sub}</p>
      </div>
      <div role="group" aria-label={prompt} className="mt-4.5 grid grid-cols-3 gap-3 sm:gap-5">
        {options.map((o, i) => {
          const struck = state.wrong.includes(wrongKey(state.step, o.item.id));
          const film = o.kind === "film";
          const label = film ? o.item.title : o.item.name;
          const meta = film ? (o.item.year ? String(o.item.year) : "") : (o.item.as ?? "");
          const img = film ? posterUrl(o.item.poster, "w342") : faceUrl(o.item.profile, "h632");
          const shape = film ? "aspect-2/3 rounded-control" : "aspect-square rounded-full";
          return (
            <button
              key={o.item.id}
              type="button"
              onClick={() => onPick(i)}
              disabled={struck}
              aria-label={struck ? `${label}, not this one` : `Choose ${label}`}
              className={`group relative flex min-w-0 flex-col gap-2 rounded-control ${struck ? "opacity-40" : ""}`}
            >
              {img ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={img} alt="" className={`w-full bg-raised shadow-xl ring-ink-0 transition-shadow group-enabled:group-hover:ring-2 ${shape} ${film ? "object-cover" : FACE}`} />
              ) : (
                <span aria-hidden className={`w-full bg-raised ${shape}`} />
              )}
              <span className="flex w-full flex-col gap-0.25 text-center">
                <span className={`text-sm font-semibold leading-tight text-ink-0 ${struck ? "line-through" : ""}`}>{label}</span>
                {meta && <span className="truncate font-mono text-xs text-ink-500">{meta}</span>}
              </span>
              {struck && (
                <span aria-hidden className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-page text-ink-0">
                  <X className="size-3.5" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div
        aria-live="polite"
        className={`mt-7 flex min-h-14 items-center gap-2.5 rounded-card border bg-raised px-3.5 py-2.5 ${said?.kind === "lock" ? "border-action" : said?.kind === "wrong" ? "border-line-bold" : "border-line-strong"}`}
      >
        <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full ${said?.kind === "lock" ? "bg-action text-on-action" : "bg-active text-ink-0"}`}>
          {said?.kind === "lock" ? <Check className="size-3.5" strokeWidth={3} /> : said?.kind === "wrong" ? <X className="size-3.5" strokeWidth={3} /> : <Info className="size-3.5" />}
        </span>
        <span className="text-pretty text-sm text-ink-0">{said?.text ?? CHAIN_HINT}</span>
      </div>
      <p className="mt-3 text-pretty text-center text-sm text-ink-500">
        Link the two through films and the people in them.{first ? ` ${first.person.username} ${chainDid(first.score)} today.` : ""}
      </p>
    </>
  );
}

function Finished({ puzzle, wrong, me, theirs, available }: { puzzle: ChainPuzzle; wrong: number; me: string | null; theirs: Did[]; available: boolean }) {
  return (
    <>
      <section aria-labelledby="chain-done" className="mt-6">
        <p className="font-mono text-xs uppercase tracking-wider text-accent">Chain complete</p>
        <h2 id="chain-done" className="mt-1 text-5xl leading-none text-ink-0">
          Done in 2 films
        </h2>
        <p className="mt-2 text-base text-ink-400">{turnsLine(wrong)} Two films is the shortest road today.</p>
        <ol className="mt-4.5 flex flex-col gap-1.5 text-base text-ink-400">
          <li>
            <strong className="font-semibold text-ink-0">{puzzle.from.name}</strong>
            {puzzle.film1.fromAs ? ` plays ${puzzle.film1.fromAs} in ` : " is in "}
            <strong className="font-semibold text-ink-0">{puzzle.film1.title}</strong>
          </li>
          <li>
            with <strong className="font-semibold text-ink-0">{puzzle.via.name}</strong>
            {puzzle.film2.viaAs ? `, who plays ${puzzle.film2.viaAs} in ` : ", who is in "}
            <strong className="font-semibold text-ink-0">{puzzle.film2.title}</strong>
          </li>
          <li>
            with <strong className="font-semibold text-ink-0">{puzzle.to.name}</strong>
            {puzzle.film2.toAs ? ` as ${puzzle.film2.toAs}` : ""}
          </li>
        </ol>
      </section>

      <section aria-labelledby="chain-people" className="mt-8">
        <h2 id="chain-people" className="text-2xl text-ink-0">
          How your people did
        </h2>
        <div className="mt-3">
          {!me ? (
            <p className="text-base text-ink-400">
              <Link href={`/login?next=${encodeURIComponent("/app/play/chain")}`} className="font-medium text-accent underline decoration-line-input underline-offset-4">
                Sign in
              </Link>{" "}
              to see how your people did.
            </p>
          ) : theirs.length ? (
            <PeopleList rows={theirs} line={chainDid} label="How your people did today" stacked />
          ) : available ? (
            <p className="text-base text-ink-400">None of your people have linked today&apos;s pair yet.</p>
          ) : null}
        </div>
      </section>
    </>
  );
}

/** The way on: back to Play, or tell someone how it went. */
function Foot({ puzzle, wrong, me, theirs }: { puzzle: ChainPuzzle; wrong: number; me: string | null; theirs: Did[] }) {
  const roomPeople = useRoomPeople(me, true);
  const target = theirs[0]?.person ?? roomPeople[0] ?? null;
  const theirScore = theirs.find((t) => t.person.id === target?.id)?.score ?? null;
  const tellText = `I linked ${puzzle.from.name} to ${puzzle.to.name} in today's Cast chain${wrong === 0 ? " with no wrong turns" : ""}. ${
    theirScore === null ? "Your turn:" : `Saw you ${chainDid(theirScore)}.`
  }`;
  return (
    <GameFoot clear={!!me} width="max-w-read">
      <Link href="/app/play" className="btn-secondary h-12.5 shrink-0 px-4.5 text-sm">
        Back to Play
      </Link>
      {me && target && <TellButton me={me} person={target} verb="Tell" text={tellText} path="/app/play/chain" primary className="h-12.5 min-w-0 flex-1 px-5 text-base" />}
    </GameFoot>
  );
}
