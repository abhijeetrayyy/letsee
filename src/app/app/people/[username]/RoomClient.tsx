"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, EyeOff, LoaderCircle, Maximize2, X } from "lucide-react";
import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchBothWatched, fetchRoom, findPerson, type BothWatched, type MeetMoment, type Pass, type Request, type RoomPerson, type Together } from "@/lib/db/rooms";
import PassSheet from "@components/ds/PassSheet";
import LogTogetherSheet from "@components/ds/LogTogetherSheet";
import LogSheet from "@components/ds/LogSheet";
import MarkSheet from "@components/ds/MarkSheet";
import OurMonthPicture from "@components/ds/OurMonthPicture";
import type { LogTitle } from "@components/ds/LogItButton";
import { tonightHref } from "@/lib/people/tonight";
import { useThread, type Message } from "@components/rooms/useThread";
import { dayLabel, sinceLabel } from "@components/rooms/time";
import { Bubble, PassEvent, TogetherEvent, cardAsPass } from "@components/rooms/RoomItems";
import RoomEventView from "@components/rooms/RoomEvent";
import PinnedCard from "@components/rooms/PinnedCard";
import BetweenYou from "@components/rooms/BetweenYou";
import Composer from "@components/rooms/Composer";
import { getPosterUrl } from "@/utils/imageUrl";
import { fetchHousehold, setHousehold } from "@/lib/db/households";
import { sendPass } from "@/lib/db/passes";
import { parseAbout, reactionOf, type EpisodeRef } from "@/lib/people/reactions";
import { pickRoomMonth, roomMonthLine } from "@/lib/people/ourMonth";
import { todayIso } from "@/utils/viewings";
import { fetchHidden, hideEvent, unhideAll, unhideEvent } from "@/lib/db/roomHidden";
import { eventRef, hiddenKey, withoutHidden } from "@/lib/rooms/hidden";
import { quoteFromParams, quoteOf, roomEventOf, type EventTitle, type Quote } from "@/lib/rooms/events";
import { pickPinned, replyChips } from "@/lib/rooms/pinned";
import { fetchRoomRequests, unrecordPass } from "@/lib/rooms/room";
import { useNotMe, wasThereKey } from "@/lib/rooms/dismissed";

/**
 * A room with one person (docs/design/PAGES.md §2; boards RoomPhone,
 * RoomSam, RoomAman, RoomNeha).
 *
 * The header: their face, their name, how long you've watched together, and
 * Between you. Under it, one pinned card for what matters now. Then the
 * timeline — messages, the films you watched together, the films you passed
 * each other, tonight's lock, an invitation to decide, a finished game — and
 * the composer, with Pass a film, Decide tonight, Play and Log one together
 * beside it. Every event was authored by one of you; nothing here is visible
 * to anyone else.
 *
 * One round of reads on the way in, in the browser under the viewer's RLS:
 * the person, the room (`fetchRoom`), the thread, what they're asking of you,
 * what you hid and whether you live together. Between you reads its extras
 * only when it's opened.
 *
 * `embedded`: drawn beside the list on desktop People, scrolling inside its
 * own column instead of the window.
 */
type Item =
  | { kind: "message"; at: string; message: Message }
  | { kind: "together"; at: string; together: Together }
  | { kind: "pass"; at: string; pass: Pass };

export default function RoomClient({ username, embedded = false, onClose }: { username: string; embedded?: boolean; onClose?: () => void }) {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;

  const { data: person, isLoading: findingPerson } = useSWR(me ? ["person", username.toLowerCase()] : null, () => findPerson(username), {
    revalidateOnFocus: false,
  });
  const other = person?.id ?? null;

  // Arrived by id (an old message link): settle the address on their name.
  useEffect(() => {
    if (!embedded && person?.username && person.id === username) {
      window.history.replaceState(null, "", `/app/people/${encodeURIComponent(person.username)}${window.location.search}`);
    }
  }, [person, username, embedded]);
  const { data: room, mutate } = useSWR(me && other ? ["room", me, other] : null, () => fetchRoom(me!, other!), { revalidateOnFocus: false });
  const { data: requests, mutate: mutateRequests } = useSWR(me && person ? ["room-requests", me, person.id] : null, () => fetchRoomRequests(me!, person!), { revalidateOnFocus: false });
  const thread = useThread(me, other && !room?.blocked ? other : null);

  if (status === "anon") {
    return (
      <Notice embedded={embedded}>
        <Link href={`/login?next=${encodeURIComponent(`/app/people/${username}`)}`} className="btn-primary min-h-11">
          Sign in to see this room
        </Link>
      </Notice>
    );
  }
  if (status === "loading" || findingPerson || (me && person === undefined)) {
    return (
      <Notice embedded={embedded}>
        <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
        <span className="sr-only">Loading</span>
      </Notice>
    );
  }
  if (!person) return <Notice embedded={embedded}>No one here is called @{username}.</Notice>;
  if (person.id === me) {
    return (
      <Notice embedded={embedded}>
        This is you.{" "}
        <Link href={`/app/profile/${encodeURIComponent(person.username)}`} className="text-ink-0 underline underline-offset-4">
          Your profile
        </Link>
      </Notice>
    );
  }
  if (room?.blocked) return <Notice embedded={embedded}>This room isn’t available.</Notice>;

  return (
    <Room
      me={me!}
      myName={user?.username ?? "you"}
      myAvatar={user?.avatar_url ?? null}
      person={person}
      together={room?.together ?? []}
      passes={room?.passes ?? []}
      meet={room?.meet ?? []}
      requests={requests ?? []}
      thread={thread}
      refresh={() => {
        void mutate();
        void mutateRequests();
      }}
      embedded={embedded}
      onClose={onClose}
    />
  );
}

function Notice({ children, embedded }: { children: React.ReactNode; embedded: boolean }) {
  return (
    <div className={`mx-auto flex max-w-read flex-col items-center gap-4 px-4 text-center text-base text-ink-400 ${embedded ? "py-16" : "py-24"}`}>
      {!embedded && (
        <Link href="/app/people" className="mb-4 inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-500 hover:text-ink-0">
          <ArrowLeft className="size-4" aria-hidden />
          People
        </Link>
      )}
      {children}
    </div>
  );
}

const passKey = (fromMe: boolean, type: string, id: string) => `${fromMe ? "me" : "them"}:${type}:${id}`;

function Room({
  me,
  myName,
  myAvatar,
  person,
  together,
  passes,
  meet,
  requests,
  thread,
  refresh,
  embedded,
  onClose,
}: {
  me: string;
  myName: string;
  myAvatar: string | null;
  person: RoomPerson;
  together: Together[];
  passes: Pass[];
  meet: MeetMoment[];
  requests: Request[];
  thread: ReturnType<typeof useThread>;
  refresh: () => void;
  embedded: boolean;
  onClose?: () => void;
}) {
  const { messages, loading, hasMore, sending, send, unsend, receive, loadOlder } = thread;
  const meWho = { username: myName, avatarUrl: myAvatar };
  const them = { username: person.username, avatarUrl: person.avatarUrl };

  // Arriving from Reply on one of their takes, the take is already quoted;
  // from a series' "React to S02·E04", the next message is a note on that episode.
  const [quote, setQuote] = useState<Quote | null>(() => (embedded || typeof window === "undefined" ? null : quoteFromParams(new URLSearchParams(window.location.search), person.username)));
  const [about, setAbout] = useState<EpisodeRef | null>(() => (embedded || typeof window === "undefined" ? null : parseAbout(new URLSearchParams(window.location.search))));
  const cleanUrl = (keys: string[]) => {
    if (embedded) return;
    const url = new URL(window.location.href);
    keys.forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };
  const dropAbout = () => {
    setAbout(null);
    cleanUrl(["about", "title", "poster"]);
  };
  const dropQuote = () => {
    setQuote(null);
    cleanUrl(["quote", "author", "take", "title"]);
  };
  const [draft, setDraft] = useState("");
  const [sheet, setSheet] = useState<"pass" | "log" | "between" | null>(null);
  const [mark, setMark] = useState<LogTitle | null>(null);
  const [logAfter, setLogAfter] = useState<EventTitle | null>(null);
  const [thankedHere, setThankedHere] = useState<Set<number>>(new Set());
  const input = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const settled = useRef(false);
  const lastCount = useRef(0);

  // We live together (migration 124): yours to set, seen by nobody else.
  const { data: household, mutate: mutateHousehold } = useSWR(["household", me], () => fetchHousehold(me), { revalidateOnFocus: false });
  const livesHere = !!household?.some((h) => h.id === person.id);
  const toggleHousehold = async () => {
    const on = !livesHere;
    void mutateHousehold((cur) => (on ? [...(cur ?? []), person] : (cur ?? []).filter((h) => h.id !== person.id)), { revalidate: false });
    if (!(await setHousehold(me, person.id, on))) {
      toast.error("That didn't save. Try again.");
      void mutateHousehold();
      return;
    }
    toast.success(on ? `You live with ${person.username}. Logging will suggest them, and series show where they are.` : "Noted. Not living together.");
  };

  // Our month (docs/IDEAS_2026-10.md §3.3): from what the room already read.
  const ourMonth = useMemo(() => pickRoomMonth(together, passes, todayIso()), [together, passes]);
  const [monthPicture, setMonthPicture] = useState(false);
  // After the credits: a title you've both watched this week, apart.
  const { data: credits } = useSWR(["both-watched", me, person.id, together.length], () => fetchBothWatched(me, person.id, together), { revalidateOnFocus: false });
  const [creditsGone, setCreditsGone] = useState(false);

  // "Not for me" is the receiver's alone: a pass you sent that they set aside still reads as open to you.
  const openPasses = passes.filter((p) => !p.watchedAt && (p.fromMe || !p.dismissedAt));
  const oldestTogether = together.length ? together[together.length - 1].watchedOn : null;

  // A pass is sent as a title card, and 097's trigger records it as a pass
  // too. The room shows it once: the card, carrying the pass's state.
  const { items, passForCard } = useMemo(() => {
    const byKey = new Map(passes.map((p) => [passKey(p.fromMe, p.itemType, p.itemId), p]));
    const forCard = new Map<string, Pass>();
    const shown = new Set<number>();
    for (const m of messages) {
      if (m.message_type !== "cardmix" || !m.metadata?.media_id) continue;
      const key = passKey(m.sender_id === me, m.metadata.media_type === "tv" ? "tv" : "movie", m.metadata.media_id);
      const p = byKey.get(key);
      if (p && !shown.has(p.id)) {
        forCard.set(m.id, p);
        shown.add(p.id);
      }
    }
    // Events older than the oldest loaded message wait until earlier messages
    // are loaded, so the timeline never claims a gap that isn't there.
    const floor = hasMore && messages.length ? messages[0].created_at : "";
    const out: Item[] = messages.map((m) => ({ kind: "message", at: m.created_at, message: m }));
    for (const t of together) if (t.at >= floor) out.push({ kind: "together", at: t.at, together: t });
    for (const p of passes) if (p.at >= floor && !shown.has(p.id)) out.push({ kind: "pass", at: p.at, pass: p });
    return { items: out.sort((a, b) => a.at.localeCompare(b.at)), passForCard: forCard };
  }, [messages, together, passes, hasMore, me]);

  // What you hid stays hidden for you (migration 104); the other person's room is untouched.
  const { data: hidden, mutate: mutateHidden } = useSWR(["room-hidden", me], () => fetchHidden(me), { revalidateOnFocus: false });
  const [showHidden, setShowHidden] = useState(false);
  const { shown: visible, hiddenCount } = withoutHidden(items, hidden ?? new Set<string>());
  const timeline = showHidden ? items : visible;
  const isHidden = (item: Item) => {
    const r = eventRef(item);
    return !!hidden?.has(hiddenKey(r.kind, r.id));
  };
  const toggleHidden = async (item: Item) => {
    const r = eventRef(item);
    const key = hiddenKey(r.kind, r.id);
    const wasHidden = !!hidden?.has(key);
    // Each change edits the set as it is now, so two quick hides and an Undo
    // can't bring the other one back.
    const edit = (add: boolean) =>
      mutateHidden(
        (cur) => {
          const n = new Set(cur ?? []);
          if (add) n.add(key);
          else n.delete(key);
          return n;
        },
        { revalidate: false },
      );
    void edit(!wasHidden);
    const ok = wasHidden ? await unhideEvent(me, r.kind, r.id) : await hideEvent(me, r.kind, r.id);
    if (!ok) {
      void mutateHidden();
      toast.error("That didn't save. Check your connection.");
      return;
    }
    if (!wasHidden) {
      toast(
        (t) => (
          <span className="flex items-center gap-3">
            Hidden for you
            <button
              type="button"
              className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
              onClick={async () => {
                toast.dismiss(t.id);
                void edit(false);
                if (!(await unhideEvent(me, r.kind, r.id))) void mutateHidden();
              }}
            >
              Undo
            </button>
          </span>
        ),
        { duration: 6000 },
      );
    }
  };

  // The one pinned card, from what the room already read.
  const setAside = useNotMe();
  const liveRequests = useMemo(() => requests.filter((r) => r.kind !== "was-there" || !setAside.has(wasThereKey(r.viewingId))), [requests, setAside]);
  const pinned = useMemo(() => pickPinned({ me, messages, passes, requests: liveRequests }), [me, messages, passes, liveRequests]);

  // Thanked: a thank-you you sent after their pass, here or from the Mark sheet.
  const thanked = (p: Pass) =>
    thankedHere.has(p.id) ||
    messages.some((m) => m.sender_id === me && m.created_at > p.at && !!m.content && m.content.includes(p.itemName) && /thank/i.test(m.content));

  const scrollToEnd = useCallback(
    (smooth = false) => {
      const el = scroller.current;
      if (embedded && el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
      else window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    },
    [embedded],
  );

  // Land at the newest thing on open; follow new messages only if already at the bottom.
  useEffect(() => {
    if (loading) return;
    const el = scroller.current;
    const atBottom = embedded && el ? el.scrollTop + el.clientHeight >= el.scrollHeight - 160 : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    if (!settled.current || (messages.length > lastCount.current && atBottom)) {
      scrollToEnd();
      settled.current = true;
    }
    lastCount.current = messages.length;
  }, [loading, messages.length, embedded, scrollToEnd]);

  const submit = async (text = draft, replaceId?: string, retryAbout?: EpisodeRef | null, retryQuote?: Quote | null) => {
    if (!text.trim() || sending) return;
    const tag = replaceId ? retryAbout ?? null : about;
    const q = replaceId ? retryQuote ?? null : quote;
    if (!replaceId) {
      setDraft("");
      if (about) dropAbout();
      if (quote) dropQuote();
    }
    await send(text, replaceId, tag, q ? { quote: q } : null);
    requestAnimationFrame(() => scrollToEnd(true));
    input.current?.focus();
  };

  /** A quick reply: sent at once, with Undo. */
  const quickReply = async (text: string) => {
    const id = await send(text);
    requestAnimationFrame(() => scrollToEnd(true));
    if (!id) {
      toast.error("Not sent. Try again.");
      return;
    }
    toast(
      (t) => (
        <span className="flex items-center gap-3">
          Sent to {person.username}
          <button
            type="button"
            className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
            onClick={async () => {
              toast.dismiss(t.id);
              if (!(await unsend(id))) toast.error("Couldn't take it back.");
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 6000 },
    );
  };

  const thank = async (p: Pass) => {
    setThankedHere((s) => new Set(s).add(p.id));
    const id = await send(`Thank you for ${p.itemName}.`);
    if (!id) {
      setThankedHere((s) => {
        const n = new Set(s);
        n.delete(p.id);
        return n;
      });
      toast.error("Not sent. Try again.");
      return;
    }
    requestAnimationFrame(() => scrollToEnd(true));
  };

  const unsendPass = async (p: Pass, messageId: string) => {
    const ok = (await unsend(messageId)) && (await unrecordPass(me, p.id));
    if (!ok) {
      toast.error("Couldn't take it back.");
      return;
    }
    refresh();
    toast(
      (t) => (
        <span className="flex items-center gap-3">
          Taken back. {person.username} won&apos;t see it.
          <button
            type="button"
            className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
            onClick={async () => {
              toast.dismiss(t.id);
              const again = await sendPass(me, [person.id], { itemId: p.itemId, itemType: p.itemType, itemName: p.itemName, imageUrl: p.imageUrl }, p.note ?? "");
              if (again.error) toast.error(again.error);
              else {
                receive(again.sent);
                refresh();
              }
            }}
          >
            Send again
          </button>
        </span>
      ),
      { duration: 8000 },
    );
  };

  // Something to say back to the last thing they did, when it wasn't words.
  const lastItem = timeline[timeline.length - 1];
  const chips = chipsAfter(lastItem, me);

  const subline = together.length > 0 ? `${together.length} ${together.length === 1 ? "film" : "films"} together since ${sinceLabel(oldestTogether!)}` : "Nothing logged together yet";

  const header = (
    <header className={`${embedded ? "px-1" : "pt-2"} flex items-center gap-3 border-b border-line bg-page py-3`}>
      {embedded ? (
        onClose && (
          <button type="button" onClick={onClose} aria-label="Close the room" className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-hover hover:text-ink-0">
            <X className="size-5" aria-hidden />
          </button>
        )
      ) : (
        <Link href="/app/people" aria-label="Back to People" className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-hover hover:text-ink-0">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
      )}
      <Link href={`/app/profile/${encodeURIComponent(person.username)}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar src={person.avatarUrl} name={person.username} size={40} />
        <span className="min-w-0">
          <h1 className="truncate font-sans text-base font-semibold text-ink-0">{person.username}</h1>
          <span className="block truncate text-xs text-ink-500">{subline}</span>
        </span>
      </Link>
      {embedded && (
        <Link href={`/app/people/${encodeURIComponent(person.username)}`} aria-label={`Open your room with ${person.username} on its own`} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-hover hover:text-ink-0">
          <Maximize2 className="size-4" aria-hidden />
        </Link>
      )}
      <button
        type="button"
        onClick={() => setSheet("between")}
        aria-haspopup="dialog"
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover"
      >
        <Faces people={[meWho, them]} size={18} />
        Between you
      </button>
    </header>
  );

  const body = (
    <>
      {pinned && (
        <div className="pt-4">
          <PinnedCard
            pinned={pinned}
            person={person}
            onLogAfter={setLogAfter}
            onWatchLater={(p) => setMark({ itemId: p.itemId, itemType: p.itemType, itemName: p.itemName, imageUrl: p.imageUrl })}
            onThank={(p) => void thank(p)}
            thanked={pinned.kind === "pass" ? thanked(pinned.pass) : false}
            onAnswered={refresh}
          />
        </div>
      )}

      <section aria-label="Timeline" className="flex-1 pb-4 pt-4">
        {hasMore ? (
          <div className="mb-4 flex justify-center">
            <button type="button" onClick={() => void loadOlder()} className="btn-ghost min-h-11">
              Earlier
            </button>
          </div>
        ) : (
          !loading && (
            <div className="flex flex-col items-center gap-2.5 py-6 text-center">
              <Faces people={[them, meWho]} size={52} />
              <h2 className="text-2xl text-ink-0">You and {person.username}</h2>
              <p className="max-w-80 text-sm text-ink-400">Passes, notes, games and the nights you share all land here.</p>
              <button type="button" onClick={() => setSheet("between")} className="btn-secondary min-h-11">
                See what&apos;s between you
              </button>
              {ourMonth && (
                <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-sm text-ink-500">
                  <span>
                    <span className="font-medium text-ink-0">
                      {ourMonth.label.split(" ")[0]} with {person.username}
                    </span>{" "}
                    · {roomMonthLine(ourMonth)}
                  </span>
                  <button type="button" onClick={() => setMonthPicture(true)} className="btn-ghost min-h-11">
                    Picture
                  </button>
                </p>
              )}
            </div>
          )
        )}
        {loading ? (
          <div className="flex justify-center py-16">
            <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
            <span className="sr-only">Loading</span>
          </div>
        ) : items.length === 0 ? (
          <p className="pb-10 text-center text-sm leading-relaxed text-ink-500">Nothing between you yet. A film you both love is an easier opener than &ldquo;hi&rdquo;.</p>
        ) : (
          <>
            {hiddenCount > 0 && (
              <p className="mb-3 text-center text-xs text-ink-500">
                {hiddenCount} hidden for you ·{" "}
                <button type="button" onClick={() => setShowHidden((v) => !v)} className="min-h-11 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                  {showHidden ? "Hide them again" : "Show them"}
                </button>
                {showHidden && (
                  <>
                    {" · "}
                    <button
                      type="button"
                      onClick={async () => {
                        const refs = items.filter(isHidden).map(eventRef);
                        await unhideAll(me, refs);
                        // Read back what is still hidden (things not loaded here stay hidden).
                        void mutateHidden();
                        setShowHidden(false);
                      }}
                      className="min-h-11 underline decoration-line-input underline-offset-4 hover:text-ink-0"
                    >
                      Unhide these
                    </button>
                  </>
                )}
              </p>
            )}
            <ol className="grid gap-1.5">
              {timeline.map((item, i) => {
                const day = dayLabel(item.at);
                const showDay = i === 0 || dayLabel(timeline[i - 1].at) !== day;
                const next = timeline[i + 1];
                const hiddenHere = isHidden(item);
                const runEnds =
                  item.kind !== "message" ||
                  next?.kind !== "message" ||
                  next.message.sender_id !== item.message.sender_id ||
                  new Date(next.at).getTime() - new Date(item.at).getTime() > 5 * 60_000;
                const event = item.kind === "message" ? roomEventOf(item.message) : null;
                return (
                  <li key={`${item.kind}-${item.kind === "message" ? item.message.id : item.kind === "pass" ? item.pass.id : item.together.viewingId}`} className={`group relative ${hiddenHere ? "opacity-50" : ""}`}>
                    {showDay && (
                      <p className="flex items-center gap-3 py-4 font-mono text-xs uppercase tracking-wider text-ink-500">
                        <span aria-hidden className="h-px flex-1 bg-line" />
                        {day}
                        <span aria-hidden className="h-px flex-1 bg-line" />
                      </p>
                    )}
                    {/* Hide for you: on hover or focus, beside the event. */}
                    <button
                      type="button"
                      onClick={() => void toggleHidden(item)}
                      aria-label={hiddenHere ? "Unhide this" : "Hide this for you"}
                      title={hiddenHere ? "Unhide" : "Hide for you"}
                      // Invisible until hover or focus — and not tappable until then
                      // either: on a phone (no hover) it was an invisible target over
                      // the corner of every message, hiding them by accident.
                      className="pointer-events-none absolute bottom-1 left-0 z-10 flex size-8 items-center justify-center rounded-full text-ink-500 opacity-0 transition-opacity hover:bg-hover hover:text-ink-0 focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
                    >
                      <EyeOff className="size-4" aria-hidden />
                    </button>
                    {item.kind === "message" && item.message.message_type === "cardmix" && item.message.metadata?.media_id ? (
                      <PassEvent
                        pass={cardAsPass(item.message, me, passForCard.get(item.message.id))}
                        person={them}
                        me={meWho}
                        withState={passForCard.has(item.message.id)}
                        thanked={thanked(cardAsPass(item.message, me, passForCard.get(item.message.id)))}
                        onWatchLater={(p) => setMark({ itemId: p.itemId, itemType: p.itemType, itemName: p.itemName, imageUrl: p.imageUrl })}
                        onThank={(p) => void thank(p)}
                        onUnsend={item.message.sender_id === me ? (p) => void unsendPass(p, item.message.id) : null}
                      />
                    ) : item.kind === "message" && event ? (
                      <RoomEventView event={event} fromMe={item.message.sender_id === me} at={item.at} me={meWho} them={them} />
                    ) : item.kind === "message" ? (
                      <Bubble
                        message={item.message}
                        mine={item.message.sender_id === me}
                        showTime={runEnds}
                        onRetry={(m) => {
                          const r = reactionOf(m.metadata);
                          void submit(r ? r.text : m.content ?? "", m.id, r, quoteOf(m.metadata));
                        }}
                      />
                    ) : item.kind === "together" ? (
                      <TogetherEvent
                        together={item.together}
                        person={them}
                        me={meWho}
                        onQuote={(q) => {
                          setQuote(q);
                          requestAnimationFrame(() => input.current?.focus());
                        }}
                      />
                    ) : (
                      <PassEvent
                        pass={item.pass}
                        person={them}
                        me={meWho}
                        thanked={thanked(item.pass)}
                        onWatchLater={(p) => setMark({ itemId: p.itemId, itemType: p.itemType, itemName: p.itemName, imageUrl: p.imageUrl })}
                        onThank={(p) => void thank(p)}
                        onUnsend={null}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}

        {chips.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs text-ink-500">Reply to {person.username}</p>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {chips.map((c) => (
                <button key={c} type="button" onClick={() => void quickReply(c)} disabled={sending} className="btn-secondary min-h-11 shrink-0">
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {credits && !creditsGone && !seenCredits(person.id, credits) && (
        <AfterTheCredits
          title={credits}
          name={person.username}
          onSay={() => {
            setDraft((d) => d || `${credits.itemName} — `);
            requestAnimationFrame(() => input.current?.focus());
            forgetCredits(person.id, credits);
            setCreditsGone(true);
          }}
          onDismiss={() => {
            forgetCredits(person.id, credits);
            setCreditsGone(true);
          }}
        />
      )}
    </>
  );

  const composer = (
    <Composer
      name={person.username}
      draft={draft}
      onDraft={setDraft}
      onSubmit={() => void submit()}
      sending={sending}
      quote={quote}
      onDropQuote={dropQuote}
      about={about}
      onDropAbout={dropAbout}
      inputRef={input}
      onPass={() => setSheet("pass")}
      onLog={() => setSheet("log")}
      decideHref={tonightHref([person.username])}
      sticky={!embedded}
    />
  );

  const sheets = (
    <>
      <PassSheet
        open={sheet === "pass"}
        onClose={() => setSheet(null)}
        me={me}
        to={person}
        onSent={(sent) => {
          receive(sent);
          refresh();
          requestAnimationFrame(() => scrollToEnd(true));
        }}
      />
      <LogTogetherSheet open={sheet === "log"} onClose={() => setSheet(null)} person={person} onLogged={refresh} />
      {logAfter && (
        <LogSheet
          open
          onClose={() => {
            setLogAfter(null);
            refresh();
          }}
          userId={me}
          viewing={null}
          itemId={logAfter.id}
          itemType={logAfter.type}
          itemName={logAfter.name}
          imageUrl={logAfter.poster}
          prefill={{ day: todayIso(), place: "home", people: [{ kind: "user", userId: person.id, username: person.username, avatarUrl: person.avatarUrl }] }}
        />
      )}
      {mark && <MarkSheet title={mark} onClose={() => setMark(null)} />}
      <BetweenYou
        open={sheet === "between"}
        onClose={() => setSheet(null)}
        me={me}
        person={person}
        together={together}
        passes={openPasses}
        meet={meet}
        livesHere={livesHere}
        onHousehold={() => void toggleHousehold()}
      />
      {ourMonth && <OurMonthPicture open={monthPicture} onClose={() => setMonthPicture(false)} month={ourMonth} me={myName} them={person.username} />}
    </>
  );

  if (embedded) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {header}
        <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1">
          {body}
        </div>
        <div className="px-4">{composer}</div>
        {sheets}
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-read flex-col px-4">
      {header}
      {body}
      {composer}
      {sheets}
    </div>
  );
}

/** Something to say back to the last thing in the room, when it was them and it wasn't words. */
function chipsAfter(last: Item | undefined, me: string): string[] {
  if (!last) return [];
  if (last.kind === "together") return replyChips({ kind: "together", fromMe: false });
  if (last.kind === "pass") return replyChips({ kind: "pass", fromMe: last.pass.fromMe });
  const m = last.message;
  if (m.pending || m.failed) return [];
  const fromMe = m.sender_id === me;
  if (m.message_type === "cardmix" && m.metadata?.media_id) return replyChips({ kind: "pass", fromMe });
  const ev = roomEventOf(m);
  return ev ? replyChips({ kind: "event", fromMe, event: ev }) : [];
}

/** Per device: a prompt you answered or closed doesn't come back. */
const CREDITS_SEEN = "letsee:after-the-credits";
function creditsKey(other: string, t: BothWatched) {
  return `${other}:${t.itemType}:${t.itemId}`;
}
function seenCredits(other: string, t: BothWatched): boolean {
  try {
    return (JSON.parse(window.localStorage.getItem(CREDITS_SEEN) ?? "[]") as string[]).includes(creditsKey(other, t));
  } catch {
    return false;
  }
}
function forgetCredits(other: string, t: BothWatched) {
  try {
    const seen = JSON.parse(window.localStorage.getItem(CREDITS_SEEN) ?? "[]") as string[];
    window.localStorage.setItem(CREDITS_SEEN, JSON.stringify([creditsKey(other, t), ...seen].slice(0, 200)));
  } catch {
    // Shown again next visit; nothing lost.
  }
}

/**
 * After the credits (docs/IDEAS_2026-10.md §4.2): you both watched something
 * this week, apart. One line offering the conversation — found when you open
 * the room, never pushed — and gone once you answer or close it.
 */
function AfterTheCredits({ title, name, onSay, onDismiss }: { title: BothWatched; name: string; onSay: () => void; onDismiss: () => void }) {
  return (
    <div className="mb-3 flex items-start gap-3 rounded-card border border-line-strong bg-raised px-3 py-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(title.imageUrl, "w92")} alt="" loading="lazy" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink-400">
          You and {name} both watched <em className="font-display text-base not-italic text-ink-0">{title.itemName}</em> this week.
        </p>
        <button type="button" onClick={onSay} className="btn-primary mt-2 min-h-11">
          Say something
        </button>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Not now" className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
