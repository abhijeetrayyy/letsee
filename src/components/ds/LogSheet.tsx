"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import useSWR, { mutate as mutateSWR } from "swr";
import { Check, Image as ImageIcon, LoaderCircle, Plus } from "lucide-react";
import toast from "react-hot-toast";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchHousehold } from "@/lib/db/households";
import StubPicture from "@components/ds/StubPicture";
import StubPrint from "@components/ds/StubPrint";
import PassSheet from "@components/ds/PassSheet";
import Sheet from "@components/ds/Sheet";
import DayChip from "@components/ds/DayChip";
import { markToast } from "@components/ds/markToast";
import { sheetFoot } from "@components/ds/sheetFoot";
import { filmLine, useFilm } from "@components/rooms/useFilm";
import Avatar from "@components/ui/Avatar";
import StarRating from "@components/ui/StarRating";
import PersonPicker, { pickedKey, pickedLabel, type PickedPerson } from "@components/ui/PersonPicker";
import {
  deleteMyViewing,
  fetchMyViewings,
  fetchWatchCompanions,
  logViewing,
  setViewingCompanions,
  updateMyViewing,
  type CompanionInput,
  type ViewingPlace,
} from "@/lib/db/viewings";
import { viewingsKey } from "@/lib/db/keys";
import { deleteMyTake, fetchMyTake, saveMyTake } from "@/lib/db/takes";
import { AUDIENCES, PLACES, dayWord, detailsSummary, readNote, rewatchNote, withNote, yesterdayOf, type Audience } from "@/lib/logging/logDetails";
import { formatStars } from "@/utils/ratingScale";
import { NA } from "@/utils/takes";
import { todayIso, type Companion } from "@/utils/viewings";
import { getPosterUrl } from "@/utils/imageUrl";

/**
 * The log's details (board LogDetails): when, where, who was there, whether
 * it's a rewatch, your stars, your words and who can read them — one screen.
 *
 * Two ways in, one screen:
 *
 * - **A new log** (no `viewing`): everything starts filled in — tonight, at
 *   home, and whoever the caller knows was there (tonight's session, who it
 *   was saved with). Nothing is written until **Save to your diary**; then the
 *   stub prints (ds/StubPrint), and the toast that says it's in your diary
 *   carries Undo, which takes the viewing out, puts the title's status back
 *   and restores your stars and words as they were.
 * - **An entry** (`viewing`): edits it in place. Every field saves the moment
 *   it changes, one save at a time, and closing is always safe; *Remove from
 *   diary* takes it out, with Undo.
 *
 * A quick "Watched" on a poster stays undated by design (marks, not logs:
 * lib/logging/marks). This sheet is the dated path — the only one that
 * reaches the diary, the stub book and Your 2026.
 *
 * Rewatch is never set here: `recordViewing` decides it from whether the
 * title already has a viewing, and this says which it will be. Your words
 * are one take per title (065), so the sheet edits the take you already have
 * rather than overwriting it with nothing; who can read them is the take's
 * visibility — just you, the people who were there (112), or everyone.
 */
export type LoggedViewing = { id: number; watchedOn: string; place?: ViewingPlace; companions?: Companion[]; rewatch?: boolean };

/** Your take before this opening, to tell a change from none — and for Undo. */
type TakeSnapshot = { score: number | null; body: string; audience: Audience; exists: boolean };

function toCompanions(people: PickedPerson[]): CompanionInput[] {
  return people.map((p) => (p.kind === "user" ? { userId: p.userId } : { name: p.name }));
}

function toPicked(c: Companion): PickedPerson | null {
  if (c.userId) return { kind: "user", userId: c.userId, username: c.username ?? "someone", avatarUrl: c.avatarUrl };
  return c.name ? { kind: "name", name: c.name } : null;
}

function dedupe(list: PickedPerson[]): PickedPerson[] {
  const seen = new Set<string>();
  return list.filter((p) => {
    const k = pickedKey(p);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const NOBODY: TakeSnapshot = { score: null, body: "", audience: "me", exists: false };

export default function LogSheet({
  open,
  onClose,
  userId,
  viewing,
  again = false,
  itemId,
  itemType,
  itemName,
  imageUrl,
  genres,
  adult,
  onChanged,
  prefill,
  back,
  onFinished,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  /** The diary entry to edit; `null` for a new log (or another viewing, with `again`). */
  viewing: LoggedViewing | null;
  /** Another viewing of something already in the diary: a rewatch. */
  again?: boolean;
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl?: string | null;
  genres?: string[];
  adult?: boolean;
  /** An entry was added, changed or removed: lists showing the diary refetch. */
  onChanged?: (entry: LoggedViewing | null) => void;
  /** A new log's starting values: the day, where, and who was there. */
  prefill?: { day?: string; place?: ViewingPlace; people?: PickedPerson[] };
  /** Opened as a step of another sheet (Log it): a back arrow to it. */
  back?: { label: string; onClick: () => void };
  /** Done on the printed stub: the flow that opened this is finished too. */
  onFinished?: () => void;
}) {
  const { user } = useAuth();
  const { getStatus, setStatus, refreshPreferences } = useContext(UserPrefrenceContext);
  const [entry, setEntry] = useState<LoggedViewing | null>(viewing);
  /** Decided when the sheet opens: a new log, or an entry being edited. */
  const [mode, setMode] = useState<"new" | "edit">(viewing ? "edit" : "new");
  const [day, setDay] = useState(todayIso());
  const [place, setPlace] = useState<ViewingPlace>("home");
  const [people, setPeople] = useState<PickedPerson[]>([]);
  const [someoneElse, setSomeoneElse] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [words, setWords] = useState("");
  /** Who can read your words; null until chosen or loaded — then it follows who was there. */
  const [audience, setAudience] = useState<Audience | null>(null);
  const [take, setTake] = useState<"loading" | "ready" | "failed">("loading");
  /** Both a private note and a public review (the 065 split): who reads which is changed on its page. */
  const [split, setSplit] = useState(false);
  const [saving, setSaving] = useState(false);
  /** A new log, saved: the stub prints in place of the form. */
  const [printed, setPrinted] = useState<LoggedViewing | null>(null);
  const [picture, setPicture] = useState(false);
  const [passing, setPassing] = useState(false);
  const prior = useRef<TakeSnapshot>(NOBODY);
  const savedWords = useRef("");
  const savedPublic = useRef<boolean | null>(null);
  /** One save at a time: a blur and a chip tap must not race each other into two rows. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const entryRef = useRef<LoggedViewing | null>(viewing);
  const onChangedRef = useRef(onChanged);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onChangedRef.current = onChanged;
    onCloseRef.current = onClose;
  });

  const identity = { itemId, itemType, scope: "title" as const, seasonNumber: NA, episodeNumber: NA };
  const today = todayIso();
  const yesterday = yesterdayOf(today);

  // Each opening starts from what's saved: the entry (or the prefill), and
  // your take. Keyed on the entry's id, not the object: a caller that
  // rebuilds it while the sheet is open must not wipe what's being typed.
  const viewingId = viewing?.id ?? null;
  useEffect(() => {
    if (!open) return;
    let stale = false;
    entryRef.current = viewing;
    setEntry(viewing);
    setMode(viewing ? "edit" : "new");
    setPrinted(null);
    setPicture(false);
    setPassing(false);
    setSomeoneElse(false);
    setDay(viewing?.watchedOn ?? prefill?.day ?? todayIso());
    setPlace(viewing?.place ?? prefill?.place ?? "home");
    setPeople(viewing ? (viewing.companions ?? []).map(toPicked).filter((p): p is PickedPerson => !!p) : dedupe(prefill?.people ?? []));
    setScore(null);
    setWords("");
    setAudience(null);
    setSplit(false);
    setTake("loading");
    prior.current = NOBODY;
    savedWords.current = "";
    savedPublic.current = null;
    fetchMyTake(userId, identity)
      .then(({ take: mine, privateNote }) => {
        if (stale) return;
        if (mine) {
          const a: Audience = mine.isPublic ? "shelf" : mine.forUs ? "us" : "me";
          setScore(mine.score);
          setWords(mine.body);
          setAudience(a);
          savedWords.current = mine.body;
          savedPublic.current = mine.isPublic;
          prior.current = { score: mine.score, body: mine.body, audience: a, exists: true };
        }
        setSplit(!!privateNote);
        setTake("ready");
      })
      .catch(() => {
        if (!stale) setTake("failed");
      });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, viewingId, userId, itemId, itemType]);

  // Who you might have been with: the people you live with (124), then the
  // people you watch with most (096) — the same read your profile makes.
  const { data: household } = useSWR(open ? ["household", userId] : null, () => fetchHousehold(userId), { revalidateOnFocus: false });
  const { data: companions } = useSWR(open ? ["watches-with", userId] : null, () => fetchWatchCompanions(userId, 8), { revalidateOnFocus: false });
  // A new log: whether it's the first time. Same key as the title's own list of viewings.
  const { data: myViewings } = useSWR(open && mode === "new" ? viewingsKey(itemId, itemType, userId) : null, () => fetchMyViewings(userId, itemId, itemType), {
    revalidateOnFocus: false,
  });

  const suggested = dedupe([
    ...(prefill?.people ?? []),
    ...(household ?? []).map((h): PickedPerson => ({ kind: "user", userId: h.id, username: h.username, avatarUrl: h.avatarUrl })),
    ...(companions ?? [])
      .map((c): PickedPerson | null =>
        c.userId && c.username ? { kind: "user", userId: c.userId, username: c.username, avatarUrl: c.avatarUrl } : c.name ? { kind: "name", name: c.name } : null,
      )
      .filter((p): p is PickedPerson => !!p),
  ]).slice(0, 6);
  const chips = dedupe([...suggested, ...people]);
  const isOn = (p: PickedPerson) => people.some((x) => pickedKey(x) === pickedKey(p));
  const onLetsee = people.filter((p) => p.kind === "user").map(pickedLabel);
  const named = people.filter((p) => p.kind === "name").map(pickedLabel);
  const shownAudience: Audience = audience ?? (onLetsee.length ? "us" : "me");
  const rewatch = mode === "edit" ? !!entry?.rewatch : again || (myViewings?.length ?? 0) > 0;

  const fail = (message: string | null) => {
    if (message) toast.error(message);
  };
  const enqueue = (job: () => Promise<void>) => {
    queue.current = queue.current.then(job, job);
  };
  const settle = (next: LoggedViewing | null) => {
    entryRef.current = next;
    setEntry(next);
    onChangedRef.current?.(next);
  };
  const refreshViewings = () => void mutateSWR(viewingsKey(itemId, itemType, userId));

  /** Score and words live on one take; visibility decides which row it is. */
  const writeTake = async (v: { score: number | null; body: string; audience: Audience }, watchedOn: string | null): Promise<string | null> => {
    const pub = v.audience === "shelf";
    // Moving between private and public moves the take to the other row.
    if (savedPublic.current !== null && savedPublic.current !== pub) {
      const error = await deleteMyTake(userId, identity, savedPublic.current);
      if (error) return error;
    }
    const error = await saveMyTake(userId, identity, {
      score: v.score,
      body: v.body.trim() || null,
      watchedAt: watchedOn ? new Date(`${watchedOn}T20:00:00`).toISOString() : null,
      isPublic: pub,
      forUs: v.audience === "us",
      itemName,
      imageUrl: imageUrl ?? null,
      genres: genres ?? [],
    });
    if (!error) savedPublic.current = pub;
    return error;
  };

  // ── An entry: each field saves as it changes ─────────────────────────────
  const saveDay = (next: string) => {
    setDay(next);
    if (mode !== "edit") return;
    enqueue(async () => {
      const current = entryRef.current;
      if (!current) return;
      const error = await updateMyViewing(userId, current.id, { watchedOn: next });
      fail(error);
      if (!error) settle({ ...current, watchedOn: next });
    });
  };

  const savePlace = (next: ViewingPlace) => {
    setPlace(next);
    if (mode !== "edit") return;
    enqueue(async () => {
      const current = entryRef.current;
      if (!current) return;
      const error = await updateMyViewing(userId, current.id, { place: next });
      fail(error);
      if (!error) settle({ ...current, place: next });
    });
  };

  const savePeople = (next: PickedPerson[]) => {
    setPeople(next);
    if (mode !== "edit") return;
    enqueue(async () => {
      const current = entryRef.current;
      if (!current) return;
      fail(await setViewingCompanions(current.id, toCompanions(next)));
      onChangedRef.current?.(current);
    });
  };

  const togglePerson = (p: PickedPerson) => savePeople(isOn(p) ? people.filter((x) => pickedKey(x) !== pickedKey(p)) : [...people, p]);

  const saveTake = useCallback(
    (next: { score?: number | null; body?: string; audience?: Audience }) => {
      if (take !== "ready" || mode !== "edit") return;
      const values = { score: next.score !== undefined ? next.score : score, body: next.body ?? words, audience: next.audience ?? shownAudience };
      const watchedOn = entryRef.current?.watchedOn ?? null;
      enqueue(async () => fail(await writeTake(values, watchedOn)));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [take, mode, score, words, shownAudience, userId, itemId, itemType, itemName, imageUrl, genres],
  );

  const removeEntry = () => {
    const who = people;
    enqueue(async () => {
      const current = entryRef.current;
      if (!current) return;
      const error = await deleteMyViewing(userId, current.id);
      if (error) return fail(error);
      settle(null);
      refreshViewings();
      onCloseRef.current();
      markToast({
        text: "Taken out of your diary. It's still marked watched.",
        undo: () =>
          void logViewing({
            itemId,
            itemType,
            itemName,
            imageUrl: imageUrl ?? null,
            genres: genres ?? [],
            adult,
            watchedOn: current.watchedOn,
            place: current.place ?? "home",
            companions: toCompanions(who),
          }).then(({ error: again }) => {
            if (again) toast.error(again);
            onChangedRef.current?.(null);
            refreshViewings();
          }),
      });
    });
  };

  // ── A new log: written on Save ──────────────────────────────────────────
  const save = async () => {
    if (saving) return;
    setSaving(true);
    const previous = getStatus(itemId, itemType);
    const { viewing: made, error } = await logViewing({
      itemId,
      itemType,
      itemName,
      imageUrl: imageUrl ?? null,
      genres: genres ?? [],
      adult,
      watchedOn: day,
      place,
      companions: toCompanions(people),
    });
    if (error || !made) {
      setSaving(false);
      toast.error(error ?? "Couldn't add that to your diary. Check your connection and try again.");
      return;
    }
    const logged: LoggedViewing = { id: made.id, watchedOn: made.watchedOn, place: made.place, companions: made.companions, rewatch: made.rewatch };

    // Stars and words, only if they changed — and never when your take didn't load.
    const before = prior.current;
    const next = { score, body: words, audience: split ? before.audience : shownAudience };
    const wrote = before.exists || next.score !== null || !!next.body.trim();
    const changed = take === "ready" && wrote && (next.score !== before.score || next.body.trim() !== before.body.trim() || next.audience !== before.audience);
    let tookBefore: TakeSnapshot | null = null;
    if (changed) {
      const takeError = await writeTake(next, logged.watchedOn);
      if (takeError) toast.error("It's in your diary, but your stars and words didn't save. Add them from its page.");
      else tookBefore = before;
    }
    setSaving(false);
    setPrinted(logged);
    settle(logged);
    refreshViewings();
    void refreshPreferences();

    const undo = async () => {
      const removeError = await deleteMyViewing(userId, logged.id);
      if (removeError) {
        toast.error(removeError);
        return;
      }
      // The log marked it watched; put back whatever it was before.
      if (previous !== "watched") {
        await setStatus({ itemId, status: previous, mediaType: itemType, name: itemName, imgUrl: imageUrl ?? undefined, genres, adult, keepData: true });
      }
      if (tookBefore) {
        if (tookBefore.exists) await writeTake(tookBefore, null);
        else if (savedPublic.current !== null) {
          await deleteMyTake(userId, identity, savedPublic.current);
          savedPublic.current = null;
        }
      }
      entryRef.current = null;
      setEntry(null);
      setPrinted(null);
      onChangedRef.current?.(null);
      refreshViewings();
      await refreshPreferences();
      onCloseRef.current();
      toast.success("Taken out of your diary");
    };
    markToast({ id: `log-${itemType}-${itemId}`, text: `In your diary · ${dayWord(logged.watchedOn, todayIso())}`, undo: () => void undo() });
  };

  const finish = () => {
    onClose();
    onFinished?.();
  };

  const chip = (on: boolean) =>
    `inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${
      on ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"
    }`;
  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const otherDay = day !== today && day !== yesterday;
  const busy = saving;
  const film = useFilm({ itemType, itemId }, open && mode === "new");
  const facts = [film?.by, filmLine(film && { ...film, year: null }, false)].filter(Boolean).join(" · ");

  const title = printed ? "Your stub" : mode === "edit" ? "Your diary entry" : again ? "Watched it again" : "Log it";

  return (
    <Sheet open={open} onClose={onClose} dark={!!printed} title={title} description={mode === "edit" && !printed ? `${itemName} · saves as you go.` : undefined} back={printed ? undefined : back}>
      {printed ? (
        <StubPrint
          itemId={itemId}
          itemName={itemName}
          itemType={itemType}
          imageUrl={imageUrl}
          day={printed.watchedOn}
          place={printed.place ?? place}
          people={people.map(pickedLabel)}
          onLetsee={onLetsee}
          score={score}
          words={words}
          audience={shownAudience}
          rewatch={!!printed.rewatch}
          owner={{ username: user?.username ?? "you", avatarUrl: user?.avatar_url ?? null }}
          onPass={() => setPassing(true)}
          onPicture={() => setPicture(true)}
          onDone={finish}
        />
      ) : (
        <div className="grid gap-6">
          {mode === "new" && (
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(imageUrl, "w154")} alt="" className="aspect-2/3 w-15 shrink-0 rounded-media bg-hover object-cover shadow-lg" />
              <div className="min-w-0">
                <span className={label}>{[itemType === "tv" ? "Series" : "Film", film?.year].filter(Boolean).join(" · ")}</span>
                <p className="line-clamp-2 font-display text-3xl font-medium leading-none text-ink-0">{itemName}</p>
                {facts && <p className="mt-1 text-sm text-ink-400">{facts}</p>}
              </div>
            </div>
          )}

          <fieldset className="grid gap-2.5" disabled={busy}>
            <legend className="sr-only">When</legend>
            <div className="flex items-baseline justify-between gap-3" aria-hidden>
              <span className={label}>When</span>
              <span className="font-mono text-xs text-ink-300">{dayWord(day, today)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(day === today)} aria-pressed={day === today} onClick={() => saveDay(today)}>
                Tonight
              </button>
              <button type="button" className={chip(day === yesterday)} aria-pressed={day === yesterday} onClick={() => saveDay(yesterday)}>
                Yesterday
              </button>
              <DayChip value={day} max={today} on={otherDay} className={chip(otherDay)} onPick={saveDay} disabled={busy} />
            </div>
          </fieldset>

          <fieldset className="grid gap-2.5" disabled={busy}>
            <legend className={`${label} mb-2.5`}>Where</legend>
            <div className="flex flex-wrap gap-2">
              {PLACES.map(([value, word]) => (
                <button key={value} type="button" className={chip(place === value)} aria-pressed={place === value} onClick={() => savePlace(value)}>
                  {word}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid gap-2.5" disabled={busy}>
            <legend className={`${label} mb-2.5`}>Who with</legend>
            <div className="flex flex-wrap gap-2">
              {chips.map((p) => (
                <button key={pickedKey(p)} type="button" className={`${chip(isOn(p))} pl-1.5`} aria-pressed={isOn(p)} onClick={() => togglePerson(p)}>
                  <Avatar src={p.kind === "user" ? p.avatarUrl : null} name={pickedLabel(p)} size={30} />
                  {pickedLabel(p)}
                </button>
              ))}
              <button
                type="button"
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-dashed border-line-input px-4 text-sm font-medium text-ink-0 transition-colors hover:bg-hover"
                aria-expanded={someoneElse}
                onClick={() => setSomeoneElse((v) => !v)}
              >
                <Plus className="size-4" aria-hidden />
                {chips.length ? "Someone else" : "Someone"}
              </button>
            </div>
            {someoneElse && (
              <div className="grid gap-1.5">
                <PersonPicker
                  value={[]}
                  autoFocus
                  onChange={(next) => {
                    const added = next[next.length - 1];
                    if (added && !isOn(added)) savePeople([...people, added]);
                  }}
                  placeholder="A friend on letsee, or just their name"
                />
                <p className="text-sm text-ink-500">Someone not on letsee: type their name. Only you see it, and nothing is sent to them.</p>
              </div>
            )}
            <p className="text-sm text-ink-400 text-pretty">{withNote(onLetsee, named)}</p>
          </fieldset>

          {(mode === "new" ? myViewings !== undefined || again : entry?.rewatch !== undefined) && (
            // Worked out from the diary, never asked: it says which it will be.
            <div className="flex items-center gap-3 rounded-card border border-line bg-raised px-3.5 py-3">
              <p className="min-w-0 flex-1 leading-snug">
                <span className="block text-base font-semibold text-ink-0">Rewatch</span>
                <span className="block text-sm text-ink-400">{rewatchNote(rewatch)}</span>
              </p>
              {rewatch && (
                <span className="grid size-6.5 shrink-0 place-items-center rounded-full bg-action text-on-action" aria-hidden>
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
              )}
            </div>
          )}

          {take !== "ready" && (
            <p className="text-xs text-ink-500" role="status">
              {take === "loading" ? "Getting your stars and words…" : "Your stars and words didn't load, so they can't be changed here. Close this and try again."}
            </p>
          )}
          <fieldset disabled={take !== "ready" || busy} className="grid gap-6 disabled:opacity-60">
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className={label}>Stars</span>
                <span className={`text-sm ${score === null ? "text-ink-500" : "font-semibold text-accent"}`} aria-live="polite">
                  {score === null ? "No stars" : `${formatStars(score)} ${score <= 2 ? "star" : "stars"}`}
                </span>
              </div>
              <div className="flex min-h-12 items-center justify-between gap-3">
                <span className="-ml-0.5 inline-flex [&_svg.text-ink-0]:text-accent">
                  <StarRating
                    value={score}
                    size="xl"
                    allowClear
                    label="Your stars"
                    onChange={(next) => {
                      setScore(next);
                      saveTake({ score: next });
                    }}
                  />
                </span>
                {score !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setScore(null);
                      saveTake({ score: null });
                    }}
                    className="-mr-2.5 h-11 px-2.5 text-sm font-medium text-ink-400 hover:text-ink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-sm text-ink-500">Tap the left half of a star for a half. Stars are optional.</p>
            </div>

            <div className="grid gap-2.5">
              <label htmlFor="log-words" className={label}>
                Your take
              </label>
              <textarea
                id="log-words"
                rows={4}
                value={words}
                onChange={(e) => setWords(e.target.value)}
                onBlur={() => {
                  if (words.trim() === savedWords.current.trim()) return;
                  savedWords.current = words;
                  saveTake({ body: words });
                }}
                placeholder="What stayed with you?"
                className="min-h-29 w-full resize-none rounded-card bg-raised px-3.5 py-3 font-display text-lg leading-snug text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
              <fieldset className="grid gap-2" disabled={split}>
                <legend className={`${label} mb-2`}>Who can read it</legend>
                <div className="flex gap-1 rounded-full bg-hover p-1">
                  {AUDIENCES.map(([value, word]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={shownAudience === value}
                      onClick={() => {
                        setAudience(value);
                        if (score !== null || words.trim()) saveTake({ audience: value });
                      }}
                      className={`min-h-11 rounded-full px-2.5 text-xs leading-tight transition-colors sm:text-sm ${value === "us" ? "flex-1" : "shrink-0"} ${
                        shownAudience === value ? "bg-raised font-semibold text-ink-0 shadow-sm" : "font-medium text-ink-400 hover:text-ink-0"
                      }`}
                    >
                      {word}
                    </button>
                  ))}
                </div>
                <p className="text-sm text-ink-400" aria-live="polite">
                  {split ? "You keep a private note and a public review on this one. Change who reads which on its page." : readNote(shownAudience, onLetsee, itemName)}
                </p>
              </fieldset>
            </div>
          </fieldset>

          {mode === "new" ? (
            <div className={`${sheetFoot} grid gap-2`}>
              <p className="text-center font-mono text-xs uppercase tracking-wide text-ink-300" aria-live="polite">
                {detailsSummary({ day, today, place, people: people.map(pickedLabel), score, rewatch }).replace(/^Tonight, /, "")}
              </p>
              <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary h-13 w-full text-base disabled:opacity-60">
                {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                {saving ? "Saving…" : "Save to your diary"}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              {entry ? (
                <button type="button" onClick={removeEntry} className="h-11 rounded-full px-3 text-sm font-medium text-danger transition-colors hover:bg-hover">
                  Remove from diary
                </button>
              ) : (
                <span />
              )}
              <span className="flex items-center gap-2">
                {entry && (
                  <button type="button" onClick={() => setPicture(true)} className="btn-secondary h-11 text-sm">
                    <ImageIcon className="size-4" aria-hidden />
                    Picture
                  </button>
                )}
                <button type="button" onClick={onClose} className="btn-primary h-11 px-6 text-sm">
                  Done
                </button>
              </span>
            </div>
          )}
        </div>
      )}
      {entry && (
        <StubPicture
          open={picture}
          onClose={() => setPicture(false)}
          itemName={itemName}
          imageUrl={imageUrl}
          day={entry.watchedOn}
          place={entry.place ?? place}
          people={people.map(pickedLabel)}
          score={score}
          words={words}
          wordsPublic={shownAudience === "shelf"}
        />
      )}
      {passing && <PassSheet open onClose={() => setPassing(false)} me={userId} title={{ itemId, itemType, itemName, imageUrl: imageUrl ?? null }} />}
    </Sheet>
  );
}
