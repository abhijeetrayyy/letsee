"use client";

import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Check, Clock, Pin, Plus, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { filmLine, useFilm } from "@components/rooms/useFilm";
import Sheet from "@components/ds/Sheet";
import TitlePicker, { type PickedTitle } from "@components/ds/TitlePicker";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";
import {
  MAX_OPTIONS,
  addOption,
  castBallot,
  closeChoices,
  closesLine,
  endVote,
  isOpen,
  pickForGroup,
  removeOption,
  startVote,
  takeBackBallot,
  tally,
  winnerOf,
  type ClubVote,
  type VoteTitle,
} from "@/lib/rooms/clubVote";

/**
 * The club's vote, pinned at the top of a group room (board GroupRoomPhone):
 * "What are we watching on Sunday?", a few posters, and under each the faces
 * of who wants it — never a number. Tap a poster to vote; tap another to
 * change it; tap yours to take it back. Members only (migration 131).
 */
type Member = { userId: string; username: string; avatarUrl: string | null };

export function ClubVoteCard({
  vote,
  members,
  me,
  canManage,
  onChanged,
}: {
  vote: ClubVote;
  members: Member[];
  me: string;
  /** The vote's starter or an organiser: may end it early, or take any film out. */
  canManage: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const open = isOpen(vote);
  const rows = tally(vote);
  const mine = vote.ballots.find((b) => b.userId === me) ?? null;
  const winner = open ? null : winnerOf(vote);
  const starter = members.find((m) => m.userId === vote.startedBy);
  const face = (id: string) => members.find((m) => m.userId === id);

  const tap = async (o: (typeof rows)[number]) => {
    if (!open || busy) return;
    setBusy(true);
    const isMine = mine?.itemId === o.itemId && mine.itemType === o.itemType;
    const ok = isMine ? await takeBackBallot(vote.id, me) : await castBallot(vote.id, me, o);
    setBusy(false);
    if (!ok) toast.error("That didn't save. Check your connection.");
    onChanged();
  };

  const remove = async (o: (typeof rows)[number]) => {
    if (busy) return;
    setBusy(true);
    const ok = await removeOption(vote.id, o);
    setBusy(false);
    if (!ok) toast.error("Couldn't take it out.");
    onChanged();
  };

  const end = async () => {
    setBusy(true);
    const ok = await endVote(vote.id);
    setBusy(false);
    if (!ok) toast.error("Couldn't close it.");
    onChanged();
  };

  const quietPill = "inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors lg:h-9";

  return (
    <section aria-labelledby={`vote-${vote.id}`} className="flex flex-col gap-3.5 rounded-card border border-line bg-raised px-3.5 pb-3.5 pt-4 shadow-md lg:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-500">
          <Pin className="size-3.5" aria-hidden />
          {open ? "Pinned · the vote" : "The vote"}
        </p>
        {starter && <p className="text-xs text-ink-500">{starter.userId === me ? "you" : starter.username} started it</p>}
      </div>
      <div>
        <h2 id={`vote-${vote.id}`} className="text-2xl leading-tight text-ink-0 lg:text-3xl">
          {vote.question}
        </h2>
        <p className="mt-0.5 text-sm text-ink-400">
          {!open
            ? winner
              ? `${winner.itemName}, by the most votes.`
              : "It closed without a vote."
            : mine
              ? "Your vote is in. Tap another to change it, or tap yours to take it back."
              : "Tap a poster to vote. You can change it until it closes."}
        </p>
      </div>

      {rows.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2.5 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
          {rows.map((o) => (
            <Option
              key={`${o.itemType}:${o.itemId}`}
              option={o}
              open={open}
              busy={busy}
              mine={mine?.itemId === o.itemId && mine.itemType === o.itemType}
              won={winner?.itemId === o.itemId && winner.itemType === o.itemType}
              voters={o.voters.map(face).filter((m): m is Member => !!m)}
              me={me}
              onTap={() => void tap(o)}
              onRemove={open && canManage ? () => void remove(o) : null}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-500">No films in it yet. Add the first.</p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2.5">
        <span className="inline-flex min-w-0 flex-1 basis-50 items-center gap-1.5 font-mono text-xs text-ink-0">
          <Clock className="size-3.5 shrink-0" aria-hidden />
          {closesLine(vote.closesAt)}
        </span>
        {open && rows.length < MAX_OPTIONS && (
          <button type="button" onClick={() => setAdding(true)} className={`${quietPill} text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover`}>
            <Plus className="size-4" aria-hidden />
            Add a film
          </button>
        )}
        {open && canManage && (
          <button type="button" onClick={() => void end()} disabled={busy} className={`${quietPill} text-ink-400 hover:bg-hover hover:text-ink-0`}>
            Close it now
          </button>
        )}
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a film to the vote" description={vote.question}>
        <TitlePicker
          onPick={async (t) => {
            setAdding(false);
            const ok = await addOption(vote.id, me, t);
            if (!ok) toast.error("Couldn't add it. The vote may be full or closed.");
            onChanged();
          }}
          placeholder="Which film?"
        />
      </Sheet>
    </section>
  );
}

/** One film in the vote: the poster is the ballot, and the faces under it are who wants it. */
function Option({
  option: o,
  open,
  busy,
  mine,
  won,
  voters,
  me,
  onTap,
  onRemove,
}: {
  option: VoteTitle;
  open: boolean;
  busy: boolean;
  mine: boolean;
  won: boolean;
  voters: Member[];
  me: string;
  onTap: () => void;
  onRemove: (() => void) | null;
}) {
  const line = filmLine(useFilm(o), false);
  const href = titlePath(o.itemType, o.itemId, o.itemName);
  const poster = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={getPosterUrl(o.imageUrl, "w342")} alt={open ? "" : o.itemName} loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
  );
  const ring = "ring-3 ring-action ring-offset-2 ring-offset-raised";
  return (
    <li className="relative flex min-w-0 flex-col gap-1.5">
      {open ? (
        <button
          type="button"
          onClick={onTap}
          disabled={busy}
          aria-pressed={mine}
          aria-label={mine ? `Your vote: ${o.itemName}. Tap to take it back` : `Vote for ${o.itemName}`}
          className={`relative block rounded-media ${mine ? ring : ""}`}
        >
          {poster}
          {mine && (
            <span className="absolute right-1.5 top-1.5 grid size-6.5 place-items-center rounded-full border-2 border-raised bg-action text-on-action">
              <Check className="size-3.5" strokeWidth={3} aria-hidden />
            </span>
          )}
        </button>
      ) : (
        <Link href={href} className={`block rounded-media ${won ? ring : ""}`}>
          {poster}
        </Link>
      )}
      <Link href={href} className="line-clamp-2 text-sm font-semibold leading-tight text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
        {o.itemName}
      </Link>
      {line && <span className="font-mono text-xs leading-tight text-ink-500">{line}</span>}
      <span className="flex min-h-7 items-center text-xs text-ink-500">
        {voters.length ? (
          <>
            <span aria-hidden className="flex">
              {voters.slice(0, 4).map((v, i) => (
                <span key={v.userId} className={`rounded-full ring-2 ring-raised ${i ? "-ml-1.5" : ""}`}>
                  <Avatar src={v.avatarUrl} name={v.username} size={24} />
                </span>
              ))}
            </span>
            <span className="sr-only">Voted for by {voters.map((v) => (v.userId === me ? "you" : v.username)).join(", ")}</span>
          </>
        ) : (
          "No one yet"
        )}
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Take ${o.itemName} out of the vote`}
          className="absolute -left-1.5 -top-1.5 grid size-8 place-items-center rounded-full bg-raised text-ink-400 shadow-sm ring-1 ring-line-strong transition-colors hover:text-ink-0"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </li>
  );
}

/**
 * Start a vote (board GroupRoomPhone's "Start a vote"): the question, when it
 * closes, and the first films. Anyone in the group can; one open at a time.
 */
export function StartVoteSheet({ open, onClose, clubId, me, onStarted }: { open: boolean; onClose: () => void; clubId: number; me: string; onStarted: () => void }) {
  const choices = useMemo(() => closeChoices(), []);
  const [closes, setCloses] = useState(choices.find((c) => c.label.startsWith("Saturday"))?.iso ?? choices[0]?.iso ?? "");
  const [question, setQuestion] = useState("");
  const [films, setFilms] = useState<PickedTitle[]>([]);
  const [busy, setBusy] = useState(false);
  const closesChoice = choices.find((c) => c.iso === closes);
  const suggested = closesChoice?.label.startsWith("Saturday") ? "What are we watching on Sunday?" : "What are we watching next?";

  const close = () => {
    onClose();
    setFilms([]);
    setQuestion("");
  };

  const start = async () => {
    if (busy || !closes) return;
    setBusy(true);
    const { error } = await startVote(clubId, me, question.trim() || suggested, closes, films);
    setBusy(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success("The vote is open. Everyone in the group can vote until it closes.");
    onStarted();
    close();
  };

  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  return (
    <Sheet open={open} onClose={close} title="Start a vote" description="A few films, and everyone in the group picks one.">
      <div className="grid gap-5">
        <label className="grid gap-1.5">
          <span className={label}>The question</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={120}
            placeholder={suggested}
            className="h-11 rounded-control bg-raised px-3 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <fieldset className="grid gap-2">
          <legend className={`${label} mb-1.5`}>Closes</legend>
          <div className="flex flex-wrap gap-2">
            {choices.map((c) => (
              <button
                key={c.iso}
                type="button"
                aria-pressed={closes === c.iso}
                onClick={() => setCloses(c.iso)}
                className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium transition-colors ${
                  closes === c.iso ? "bg-inverse text-ink-900" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-2">
          <span className={label}>The films</span>
          {films.length > 0 && (
            <ul className="grid gap-2">
              {films.map((f) => (
                <li key={`${f.itemType}:${f.itemId}`} className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(f.imageUrl, "w92")} alt="" className="aspect-2/3 w-9 shrink-0 rounded-media bg-hover object-cover" />
                  <span className="min-w-0 flex-1 truncate text-base text-ink-0">{f.itemName}</span>
                  <button type="button" onClick={() => setFilms((cur) => cur.filter((x) => x !== f))} aria-label={`Remove ${f.itemName}`} className="flex size-11 items-center justify-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {films.length < MAX_OPTIONS && (
            <TitlePicker
              autoFocus={false}
              placeholder={films.length ? "Another film" : "The first film"}
              onPick={(t) => setFilms((cur) => (cur.some((x) => x.itemId === t.itemId && x.itemType === t.itemType) ? cur : [...cur, t]))}
            />
          )}
          <p className="text-xs text-ink-500">Anyone in the group can add more while it&apos;s open, up to {MAX_OPTIONS}.</p>
        </div>
        <button type="button" onClick={() => void start()} disabled={busy || !closes} className="btn-primary min-h-12 text-base">
          {busy ? "Starting…" : "Start the vote"}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Pass a film to the group (board GroupRoomPhone's "Pass a film"): a line in
 * the group's talk, and into the vote when one is open — the same as the Pass
 * sheet's "a pick for the group".
 */
export function PassToGroupSheet({ open, onClose, club, me, voteOpen, onSent }: { open: boolean; onClose: () => void; club: { id: number; name: string }; me: string; voteOpen: boolean; onSent: () => void }) {
  const [title, setTitle] = useState<VoteTitle | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => {
    onClose();
    setTitle(null);
    setWords("");
  };
  const send = async () => {
    if (!title || busy) return;
    setBusy(true);
    const error = await pickForGroup(me, club.id, title, words);
    setBusy(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(voteOpen ? `Passed to ${club.name}. It's in the vote too.` : `Passed to ${club.name}`);
    onSent();
    close();
  };
  return (
    <Sheet open={open} onClose={close} title={`Pass a film to ${club.name}`} description={voteOpen ? "It goes in the group's talk, and into the vote." : "It goes in the group's talk as a pick for everyone."}>
      <div className="grid gap-4">
        {!title ? (
          <TitlePicker onPick={setTitle} placeholder="Which film or series?" />
        ) : (
          <>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(title.imageUrl, "w92")} alt="" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
              <span className="min-w-0 flex-1 truncate font-display text-lg text-ink-0">{title.itemName}</span>
              <button type="button" onClick={() => setTitle(null)} className="btn-ghost min-h-11">
                Change
              </button>
            </div>
            <label className="grid gap-1.5">
              <span className="text-sm text-ink-400">One line with it (optional)</span>
              <input
                value={words}
                onChange={(e) => setWords(e.target.value)}
                maxLength={280}
                placeholder="Why the group should watch it"
                className="h-11 rounded-control bg-raised px-3 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
            </label>
            <button type="button" onClick={() => void send()} disabled={busy} className="btn-primary min-h-12 text-base">
              {busy ? "Passing…" : `Pass to ${club.name}`}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
