"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, Dices, EyeOff, GalleryVerticalEnd, LoaderCircle, MessageCircle, Send, X } from "lucide-react";
import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import PhoneBar from "@components/ds/PhoneBar";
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
import { Bubble, NoteEvent, PassEvent, TogetherEvent, cardAsPass } from "@components/rooms/RoomItems";
import RoomEventView from "@components/rooms/RoomEvent";
import PinnedCard from "@components/rooms/PinnedCard";
import BetweenYou from "@components/rooms/BetweenYou";
import RoomOpeners from "@components/rooms/RoomOpeners";
import Composer from "@components/rooms/Composer";
import { getPosterUrl } from "@/utils/imageUrl";
import { fetchHousehold, setHousehold } from "@/lib/db/households";
import { sendPass } from "@/lib/db/passes";
import { parseAbout, reactionOf, type EpisodeRef } from "@/lib/people/reactions";
import { pickRoomMonth } from "@/lib/people/ourMonth";
import { todayIso } from "@/utils/viewings";
import { fetchHidden, hideEvent, unhideAll, unhideEvent } from "@/lib/db/roomHidden";
import { eventRef, hiddenKey, withoutHidden } from "@/lib/rooms/hidden";
import { quoteFromParams, quoteOf, roomEventOf, type EventTitle, type Quote } from "@/lib/rooms/events";
import { pickPinned, replyChips } from "@/lib/rooms/pinned";
import { fetchRoomRequests, unrecordPass } from "@/lib/rooms/room";
import { useNotMe, wasThereKey } from "@/lib/rooms/dismissed";
import { WIDE, useWide } from "@components/rooms/useWide";

/**
 * A room with one person (docs/design/PAGES.md §2; boards People, RoomPhone).
 *
 * On a computer it fills the right of the People panel: their face and name
 * with what you can start, Between you as a card, then the timeline in a
 * centred column and the composer, scrolling inside its own part. On a phone
 * it is the page: who it is in the bar, Between you behind the pill beside
 * their name, and the composer where the tabs were.
 *
 * The timeline is messages, the films you watched together, the films you
 * passed each other, tonight's lock, an invitation to decide, a finished
 * game. Every event was authored by one of you; nothing here is visible to
 * anyone else.
 *
 * One round of reads on the way in, in the browser under the viewer's RLS:
 * the person, the room (`fetchRoom`), the thread, what they're asking of you,
 * what you hid and whether you live together. Between you reads its extras
 * once it's on screen.
 *
 * `look`: shown beside the list on /app/people without having been opened.
 * It starts at the top, with what's between you, and nothing in it is marked
 * read until the reader opens or touches it (`look` turns false).
 */
type Item =
  | { kind: "message"; at: string; message: Message }
  | { kind: "together"; at: string; together: Together }
  | { kind: "pass"; at: string; pass: Pass };

export default function RoomClient({
  username,
  embedded = false,
  look = false,
}: {
  username: string;
  /** Beside the list on /app/people: that page has its own address and its own h1. */
  embedded?: boolean;
  look?: boolean;
}) {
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
  const thread = useThread(me, other && !room?.blocked ? other : null, !look);

  if (status === "anon") {
    return (
      <Notice>
        <Link href={`/login?next=${encodeURIComponent(`/app/people/${username}`)}`} className="btn-primary min-h-11">
          Sign in to see this room
        </Link>
      </Notice>
    );
  }
  if (status === "loading" || findingPerson || (me && person === undefined)) {
    return (
      <Notice>
        <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
        <span className="sr-only">Loading</span>
      </Notice>
    );
  }
  if (!person) return <Notice>No one here is called @{username}.</Notice>;
  if (person.id === me) {
    return (
      <Notice>
        This is you.{" "}
        <Link href={`/app/profile/${encodeURIComponent(person.username)}`} className="text-ink-0 underline underline-offset-4">
          Your profile
        </Link>
      </Notice>
    );
  }
  if (room?.blocked) return <Notice>This room isn’t available.</Notice>;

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
      ready={!!room}
      thread={thread}
      refresh={() => {
        void mutate();
        void mutateRequests();
      }}
      embedded={embedded}
      look={look}
    />
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-96 flex-1 flex-col items-center justify-center gap-4 px-4 text-center text-base text-ink-400">{children}</div>;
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
  ready,
  thread,
  refresh,
  embedded,
  look,
}: {
  me: string;
  myName: string;
  myAvatar: string | null;
  person: RoomPerson;
  together: Together[];
  passes: Pass[];
  meet: MeetMoment[];
  requests: Request[];
  /** The films and passes have arrived too, so the end of the timeline is its end. */
  ready: boolean;
  thread: ReturnType<typeof useThread>;
  refresh: () => void;
  embedded: boolean;
  look: boolean;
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
  // "Say something" about a film (Activity) arrives with its name in the message, ready to finish.
  const [draft, setDraft] = useState(() => {
    const film = embedded || typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("say")?.replace(/\s+/g, " ").trim();
    return film ? `${film.slice(0, 120)}: ` : "";
  });
  const [sheet, setSheet] = useState<"pass" | "log" | null>(null);
  const wide = useWide();
  // On a phone, Between you takes the room's place while it's open.
  const [between, setBetween] = useState(false);
  const [mark, setMark] = useState<LogTitle | null>(null);
  const [logAfter, setLogAfter] = useState<EventTitle | null>(null);
  const [thankedHere, setThankedHere] = useState<Set<number>>(new Set());
  const input = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const settled = useRef(false);
  // Opened by touching it where it was being looked at: it doesn't jump away from under the pointer.
  const [looked] = useState(look);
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

  const scrollToEnd = useCallback((smooth = false) => {
    const el = scroller.current;
    // "auto" would follow the page's own smooth scrolling, and stop short of anything that arrives on the way.
    const behavior = smooth ? "smooth" : "instant";
    if (el && window.matchMedia(WIDE).matches) el.scrollTo({ top: el.scrollHeight, behavior });
    // A page is always a bar taller than the window: a room that fits stays at its top, under the name.
    else if (document.documentElement.scrollHeight - window.innerHeight > 72) window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  }, []);

  // Land at the newest thing on open; follow new messages only if already at
  // the bottom. A room that's only being looked at stays where it starts.
  useEffect(() => {
    if (loading || !ready || look) return;
    const el = scroller.current;
    const atBottom =
      el && window.matchMedia(WIDE).matches
        ? el.scrollTop + el.clientHeight >= el.scrollHeight - 160
        : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    const landing = !settled.current;
    settled.current = true;
    if (landing ? !looked : messages.length > lastCount.current && atBottom) scrollToEnd();
    lastCount.current = messages.length;
  }, [loading, ready, look, looked, messages.length, scrollToEnd]);

  const toggleBetween = (on: boolean) => {
    setBetween(on);
    requestAnimationFrame(() => (on ? window.scrollTo({ top: 0 }) : scrollToEnd()));
  };

  const submit = async (text = draft, replaceId?: string, retryAbout?: EpisodeRef | null, retryQuote?: Quote | null) => {
    if (!text.trim() || sending) return;
    const tag = replaceId ? retryAbout ?? null : about;
    const q = replaceId ? retryQuote ?? null : quote;
    if (!replaceId) {
      setDraft("");
      if (about) dropAbout();
      if (quote) dropQuote();
      cleanUrl(["say"]);
    }
    await send(text, replaceId, tag, q ? { quote: q } : null);
    requestAnimationFrame(() => scrollToEnd(true));
    input.current?.focus();
  };

  const retry = (m: Message) => {
    const r = reactionOf(m.metadata);
    void submit(r ? r.text : m.content ?? "", m.id, r, quoteOf(m.metadata));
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

  const since = oldestTogether ? `watching together since ${sinceLabel(oldestTogether)}` : "your room";
  const profile = `/app/profile/${encodeURIComponent(person.username)}`;
  // A pass or an invitation that's one of the last things in the room is already there, with its buttons.
  const pinnedPass = pinned?.kind === "pass" ? pinned.pass : null;
  const inSight = timeline.slice(-4).some((i) =>
    pinnedPass
      ? i.kind === "pass"
        ? i.pass.id === pinnedPass.id
        : i.kind === "message" && passForCard.get(i.message.id)?.id === pinnedPass.id
      : pinned?.kind === "decide" && i.kind === "message" && i.message.id === pinned.messageId,
  );

  const openMark = (p: Pass) => setMark({ itemId: p.itemId, itemType: p.itemType, itemName: p.itemName, imageUrl: p.imageUrl });
  const pill = "inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors";
  const quiet = `${pill} text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover`;

  const betweenProps = {
    me,
    person,
    together,
    passes: openPasses,
    meet,
    livesHere,
    onHousehold: () => void toggleHousehold(),
    onPicture: () => setMonthPicture(true),
    pictureOf: ourMonth ? ourMonth.label.split(" ")[0] : null,
  };

  const Name = embedded ? "h2" : "h1";

  return (
    <div className="flex min-h-dvh flex-col lg:min-h-0 lg:flex-1">
      {/* On a phone, who this is sits in the bar beside its back button: one header, as the board has it. */}
      {!embedded && (
        <PhoneBar>
          <div className="flex w-[calc(100vw-5rem)] items-center gap-2">
            <Link href={profile} className="flex min-w-0 flex-1 items-center gap-2">
              <Avatar src={person.avatarUrl} name={person.username} size={36} />
              <span className="min-w-0">
                <h1 className="truncate font-sans text-base font-semibold leading-tight tracking-normal text-ink-0">{person.username}</h1>
                <span className="line-clamp-2 text-xs leading-tight text-ink-500">{since}</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={() => toggleBetween(!between)}
              aria-pressed={between}
              className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors ${between ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong"}`}
            >
              <BetweenMark />
              Between you
            </button>
          </div>
        </PhoneBar>
      )}

      <header className="sticky top-shell-bar z-20 hidden flex-wrap items-center gap-x-5 gap-y-4 border-b border-line bg-page px-8 py-4 md:flex lg:static lg:bg-transparent lg:py-6">
        {!embedded && (
          <Link href="/app/people/rooms" aria-label="Back to your rooms" className="-ml-3 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-400 transition-colors hover:bg-hover hover:text-ink-0 lg:hidden">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        )}
        <Link href={profile} className="flex min-w-0 flex-1 basis-55 items-center gap-5">
          <Avatar src={person.avatarUrl} name={person.username} size={64} />
          <span className="min-w-0">
            <Name className="truncate text-4xl leading-tight text-ink-0">{person.username}</Name>
            <span className="block truncate text-sm text-ink-500">{since}</span>
          </span>
        </Link>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => toggleBetween(!between)} aria-pressed={between} className={`${between ? `${pill} bg-inverse text-ink-900` : quiet} lg:hidden`}>
            <BetweenMark />
            Between you
          </button>
          <button type="button" onClick={() => input.current?.focus()} className={`${quiet} max-lg:hidden`}>
            <MessageCircle className="size-4" aria-hidden />
            Message
          </button>
          <button type="button" onClick={() => setSheet("pass")} aria-haspopup="dialog" className={quiet}>
            <Send className="size-4" aria-hidden />
            Pass a film
          </button>
          <Link href={tonightHref([person.username])} className={`${pill} bg-inverse font-semibold text-ink-900 hover:bg-inverse-2`}>
            <GalleryVerticalEnd className="size-4" aria-hidden />
            Decide tonight
          </Link>
          <Link href="/app/play" className={quiet}>
            <Dices className="size-4" aria-hidden />
            Play
          </Link>
        </div>
      </header>

      {between && (
        <div className="px-4 pb-10 pt-5 md:px-8 lg:hidden">
          <BetweenYou as="page" {...betweenProps} />
          <button type="button" onClick={() => toggleBetween(false)} className="btn-secondary mt-6 h-12 w-full text-base">
            Back to the room
          </button>
        </div>
      )}

      <div ref={scroller} className={`flex-1 flex-col lg:flex lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain ${between ? "hidden" : "flex"}`}>
        <div className="hidden px-8 pt-7 lg:block">{wide && <BetweenYou as="card" {...betweenProps} />}</div>

        <div className="flex flex-1 flex-col px-4 pb-6 pt-4 md:px-8 lg:pb-9 lg:pt-8 xl:px-20">
          {pinned && !inSight && (
            <div className="mb-5">
              <PinnedCard
                pinned={pinned}
                person={person}
                onLogAfter={setLogAfter}
                onWatchLater={openMark}
                onThank={(p) => void thank(p)}
                thanked={pinnedPass ? thanked(pinnedPass) : false}
                onAnswered={refresh}
              />
            </div>
          )}

          <section aria-label="Timeline" className="flex flex-1 flex-col">
            {hasMore && (
              <button type="button" onClick={() => void loadOlder()} className="btn-ghost mx-auto mb-2 min-h-11 text-sm">
                Earlier
              </button>
            )}
            {loading || !ready ? (
              <div className="flex flex-1 items-center justify-center py-16">
                <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
                <span className="sr-only">Loading</span>
              </div>
            ) : items.length === 0 ? (
              <RoomOpeners
                me={me}
                person={person}
                onSay={(film) => {
                  setDraft((d) => d || `${film}: `);
                  requestAnimationFrame(() => input.current?.focus());
                }}
              />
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
                <ol className="flex flex-col">
                  {timeline.map((item, i) => {
                    const day = dayLabel(item.at);
                    const before = timeline[i - 1];
                    const next = timeline[i + 1];
                    const showDay = !before || dayLabel(before.at) !== day;
                    const hiddenHere = isHidden(item);
                    const nextDay = !!next && dayLabel(next.at) !== day;
                    const follows = continues(before, item);
                    const runEnds = nextDay || !next || !continues(item, next);
                    const event = item.kind === "message" ? roomEventOf(item.message) : null;
                    const mine = item.kind === "message" && item.message.sender_id === me;
                    const isNote = item.kind === "message" && !!reactionOf(item.message.metadata);
                    const joined = !showDay && sameShow(before, item);
                    return (
                      <li
                        key={`${item.kind}-${item.kind === "message" ? item.message.id : item.kind === "pass" ? item.pass.id : item.together.viewingId}`}
                        className={`group relative ${i === 0 ? "" : joined ? "pt-1" : follows && !showDay ? "pt-1" : "pt-4 lg:pt-4.5"} ${hiddenHere ? "opacity-50" : ""}`}
                      >
                        {showDay && (
                          <p className="mb-4 flex items-center gap-2.5 font-mono text-xs uppercase tracking-wider text-ink-500 lg:mb-4.5 lg:gap-3">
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
                          className={`pointer-events-none absolute bottom-0 z-10 flex size-8 items-center justify-center rounded-full text-ink-500 opacity-0 transition-opacity hover:bg-hover hover:text-ink-0 focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 ${mine && !event && !isNote ? "left-0" : "-right-1 lg:-right-10"}`}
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
                            onWatchLater={openMark}
                            onThank={(p) => void thank(p)}
                            onUnsend={mine ? (p) => void unsendPass(p, item.message.id) : null}
                          />
                        ) : item.kind === "message" && event ? (
                          <RoomEventView event={event} fromMe={mine} at={item.at} me={meWho} them={them} />
                        ) : item.kind === "message" ? (
                          isNote ? (
                            <NoteEvent message={item.message} mine={mine} them={them} joined={joined} several={joined || (!nextDay && sameShow(item, next))} showTime={runEnds} onRetry={retry} />
                          ) : (
                            <Bubble message={item.message} mine={mine} them={them} showTime={runEnds} onRetry={retry} />
                          )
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
                          <PassEvent pass={item.pass} person={them} me={meWho} thanked={thanked(item.pass)} onWatchLater={openMark} onThank={(p) => void thank(p)} onUnsend={null} />
                        )}
                      </li>
                    );
                  })}
                </ol>
              </>
            )}

            {chips.length > 0 && (
              <div role="group" aria-label={`Reply to ${person.username}`} className="mt-4.5 flex flex-wrap items-center justify-end gap-2">
                <span aria-hidden className="w-full text-right font-mono text-xs uppercase tracking-wider text-ink-500 lg:mr-1 lg:w-auto">
                  Reply to {person.username}
                </span>
                {chips.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => void quickReply(c)}
                    disabled={sending}
                    className="h-11 rounded-full bg-raised px-4 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover disabled:opacity-60 lg:h-10"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </section>

          {credits && !creditsGone && !seenCredits(person.id, credits) && (
            <AfterTheCredits
              title={credits}
              name={person.username}
              onSay={() => {
                setDraft((d) => d || `${credits.itemName}: `);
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
        </div>
      </div>

      <div className={`lg:contents ${between ? "hidden" : "contents"}`}>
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
        />
      </div>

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
      {ourMonth && <OurMonthPicture open={monthPicture} onClose={() => setMonthPicture(false)} month={ourMonth} me={myName} them={person.username} />}
    </div>
  );
}

/** Two circles that overlap: what you share. */
function BetweenMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className="size-4">
      <circle cx="9" cy="12" r="6" />
      <circle cx="15" cy="12" r="6" />
    </svg>
  );
}

/** Two plain messages from one person within five minutes: one run, with one time and one face. */
function continues(a: Item | undefined, b: Item): boolean {
  const plain = (i: Item) => i.kind === "message" && i.message.message_type !== "cardmix" && !roomEventOf(i.message) && !reactionOf(i.message.metadata);
  if (!a || a.kind !== "message" || b.kind !== "message" || !plain(a) || !plain(b)) return false;
  return a.message.sender_id === b.message.sender_id && new Date(b.at).getTime() - new Date(a.at).getTime() <= 5 * 60_000;
}

/** Two notes in a row on one show, by one person: they share its heading. */
function sameShow(a: Item | undefined, b: Item | undefined): boolean {
  if (a?.kind !== "message" || b?.kind !== "message" || a.message.sender_id !== b.message.sender_id) return false;
  const show = reactionOf(a.message.metadata)?.show_id;
  return !!show && show === reactionOf(b.message.metadata)?.show_id;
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
    <div className="mt-5 flex items-start gap-3 rounded-card border border-line bg-raised px-3.5 py-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(title.imageUrl, "w92")} alt="" loading="lazy" className="aspect-2/3 w-10 shrink-0 rounded-media bg-hover object-cover" />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink-400">
          You and {name} both watched <strong className="font-semibold text-ink-0">{title.itemName}</strong> this week.
        </p>
        <button type="button" onClick={onSay} className="btn-secondary mt-2 h-11 text-sm">
          Say something
        </button>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Not now" className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
