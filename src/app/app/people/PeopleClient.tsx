"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";
import { ArrowRight, Search, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import PeopleNav from "@components/rooms/PeopleNav";
import PeoplePanel from "@components/rooms/PeoplePanel";
import RequestCard from "@components/rooms/RequestCard";
import Lately from "@components/rooms/Lately";
import InviteCard from "@components/people/InviteCard";
import PersonCard, { CardsSkeleton, QuietRow, type CardPerson } from "@components/people/PersonCard";
import YourPeople, { type Yours } from "@components/people/YourPeople";
import { inviteSomeone } from "@components/home/v2/parts";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { everyoneNewest } from "@/lib/db/discover";
import { fetchFacts, fetchMeet, type Meet, type PersonFacts } from "@/lib/db/people";
import { fetchRoomList } from "@/lib/db/rooms";
import { searchUsers } from "@/lib/db/search";
import type { Signals } from "@/lib/people/meet";
import { useNotMe, wasThereKey } from "@/lib/rooms/dismissed";

/**
 * People → Everyone (the People tab's first page).
 *
 * It opens on people: the ones you follow with the last film each of them
 * watched, then people you don't know yet with the four films they love, the
 * ones you share most with first. Down the left on a computer (above, on a
 * phone) you can look for someone by name or see one group at a time, and
 * your invite link is there for whoever isn't here.
 *
 * Nothing about a person is counted or scored, and nobody is ranked by how
 * much they watch: the order is only what you share (lib/people/meet).
 */
type Show = "all" | "following" | "followers" | "like" | "new" | "active";

const SHOWS: { key: Show; label: string; title: string; lead: string }[] = [
  { key: "all", label: "All", title: "Your people", lead: "" },
  { key: "following", label: "You follow", title: "People you follow", lead: "Their films are on Home and in Activity." },
  { key: "followers", label: "Follow you", title: "People who follow you", lead: "Say hi, or follow them back." },
  { key: "like", label: "Love what you love", title: "Love what you love", lead: "Found through your favourites and what you've both seen." },
  { key: "active", label: "Watching lately", title: "Watching lately", lead: "Whoever marked something last comes first." },
  { key: "new", label: "New on letsee", title: "New on letsee", lead: "Whoever just arrived comes first. Say hello." },
];

const PAGE = 12;
const YOURS = 6;

export default function PeopleClient() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const username = user?.username ?? null;
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");

  const arrive = useCallback((q: string | null, wanted: string | null) => {
    if (q) setQuery(q);
    if (SHOWS.some((s) => s.key === wanted)) setShow(wanted as Show);
  }, []);
  const choose = useCallback((next: Show) => {
    setShow(next);
    setQuery("");
    const url = new URL(window.location.href);
    url.searchParams.delete("q");
    if (next === "all") url.searchParams.delete("show");
    else url.searchParams.set("show", next);
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
    document.getElementById("people-main")?.scrollTo({ top: 0 });
  }, []);

  if (status === "anon") {
    return (
      <div className="mx-auto w-full max-w-app px-gutter pb-16 pt-6 sm:pt-10">
        <h1 className="mb-3 text-4xl text-ink-0 sm:text-5xl">People</h1>
        <p className="max-w-read text-base text-ink-400">See what your friends are watching, meet people who love the films you love, and pass a film to someone who should see it.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/signup" className="btn-primary h-12 text-base">
            Join letsee
          </Link>
          <Link href="/login?next=/app/people" className="btn-secondary h-12 text-base">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const q = query.trim().replace(/^@/, "");
  const search = <SearchField value={query} onChange={setQuery} />;

  return (
    <>
    <Suspense>
      <FromAddress onArrive={arrive} />
    </Suspense>
    <PeoplePanel
      label="People"
      asideLabel="Who to show"
      aside={
        <div className="flex min-h-full flex-col p-6">
          <PeopleNav current="everyone" />
          <div className="mt-6">{search}</div>
          <div className="mt-4 empty:hidden">{me && <Lately me={me} place="top" />}</div>
          <div role="group" aria-label="Who to show" className="-mx-2.5 mt-4 flex flex-col gap-0.5">
            {SHOWS.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={show === s.key && !q}
                onClick={() => choose(s.key)}
                className={`flex h-11 items-center rounded-control px-3 text-left text-sm transition-colors ${show === s.key && !q ? "bg-hover font-semibold text-ink-0" : "text-ink-300 hover:bg-hover hover:text-ink-0"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="mt-auto flex flex-col gap-3 pt-6">
            {me && <Lately me={me} place="end" />}
            <InviteCard username={username} />
            <BlindFour />
          </div>
        </div>
      }
    >
      <div id="people-main" className="px-4 pb-28 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:p-8">
        <div className="lg:hidden">
          <PeopleNav current="everyone" />
          <div className="mt-4">{search}</div>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Who to show">
            {SHOWS.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={show === s.key && !q}
                onClick={() => choose(s.key)}
                className={`inline-flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors ${show === s.key && !q ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 empty:hidden lg:hidden">{me && <Lately me={me} place="top" />}</div>
        <div className="mt-6 lg:mt-0">
          {me ? <Main me={me} username={username} show={show} query={q} onShow={choose} /> : <CardsSkeleton />}
        </div>
      </div>
    </PeoplePanel>
    </>
  );
}

/**
 * Arriving with a name typed elsewhere (`?q=`, from Start a room), or at one
 * group (`?show=followers`, from your profile) — also when this page is
 * already open. On its own so the page around it stays a static shell.
 */
function FromAddress({ onArrive }: { onArrive: (q: string | null, show: string | null) => void }) {
  const params = useSearchParams();
  const q = params.get("q");
  const show = params.get("show");
  useEffect(() => onArrive(q, show), [q, show, onArrive]);
  return null;
}

function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative block">
      <span className="sr-only">Find someone by username</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-500" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Find someone by name"
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        className="h-12 w-full rounded-full bg-raised pl-11.5 pr-11 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus lg:h-11 lg:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear" className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-ink-500 hover:text-ink-0">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </label>
  );
}

/** The game: meet people by their four favourite films before you know who they are. */
function BlindFour() {
  return (
    <Link href="/app/people/find/four" className="group flex items-center gap-3 rounded-card border border-line bg-raised p-3 transition-colors hover:bg-hover">
      <span aria-hidden className="grid size-11 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-control">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i % 3 === 0 ? "bg-inverse" : "bg-active"} />
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink-0">Blind four</span>
        <span className="block text-sm leading-snug text-ink-500">A stranger&apos;s four films. Turn the card to meet them.</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-ink-500" aria-hidden />
    </Link>
  );
}

/* ── What the page shows ───────────────────────────────────────────────── */

type Known = { me: string; following: Set<string>; followers: Set<string> };

function Main({ me, username, show, query, onShow }: { me: string; username: string | null; show: Show; query: string; onShow: (s: Show) => void }) {
  const { data: list, error, mutate } = useSWR(["rooms", me], () => fetchRoomList(me), { revalidateOnFocus: false });
  // Who to suggest is settled when the page opens: following someone fills in their button, it doesn't whisk their card away.
  const [opened, setOpened] = useState<string[] | null>(null);
  if (list && !opened) setOpened(list.following);
  const { data: meet, error: meetError } = useSWR(opened ? ["people-meet", me, opened.join(",")] : null, () => fetchMeet(me, opened!), { revalidateOnFocus: false });

  const known: Known = useMemo(() => ({ me, following: new Set(list?.following ?? []), followers: new Set(list?.followers ?? []) }), [me, list]);
  const signals = useMemo(() => new Map((meet ?? []).map((m) => [m.id, m.signals])), [meet]);

  if (error && !list) {
    return (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="text-base text-ink-400">People didn&apos;t load. Check your connection.</p>
        <button type="button" onClick={() => void mutate()} className="btn-secondary h-11 text-sm">
          Try again
        </button>
      </div>
    );
  }
  if (query.length >= 2) return <Results known={known} query={query} signals={signals} username={username} />;
  if (!list || !opened) return <CardsSkeleton />;

  if (show === "following" || show === "followers") {
    // Whoever you followed when the page opened stays on it after Unfollow, so a slip can be put right.
    const ids = show === "following" ? [...new Set([...list.following, ...opened])] : list.followers;
    return (
      <Group show={show}>
        {ids.length ? (
          <Cards known={known} people={ids.map((id) => ({ id, username: "", avatarUrl: null }))} signals={signals} order="latest" />
        ) : (
          <Nobody
            line={show === "following" ? "You don't follow anyone yet." : "Nobody follows you yet."}
            then={show === "following" ? "Follow someone and their films turn up on Home and in Activity." : "Send your link to someone you watch with, or say hi to someone here."}
            username={username}
            onMeet={() => onShow("like")}
          />
        )}
      </Group>
    );
  }
  if (show === "new") {
    return (
      <Group show="new">
        <Newest known={known} signals={signals} />
      </Group>
    );
  }
  if (meetError) return <p className="py-6 text-base text-ink-400">People didn&apos;t load. Check your connection and open this again.</p>;
  if (show === "like" || show === "active") {
    const people = !meet
      ? null
      : show === "like"
        ? meet.filter((m) => m.signals.loves.length || m.signals.seen.length)
        : meet.filter((m) => m.signals.lastAt).sort((a, b) => b.signals.lastAt!.localeCompare(a.signals.lastAt!));
    return (
      <Group show={show}>
        {!people ? (
          <CardsSkeleton />
        ) : people.length ? (
          <Cards known={known} people={people} signals={signals} />
        ) : show === "like" ? (
          <Nobody line="Nobody new to match yet." then="Tap the heart on a few films you love. Anyone who loves them too turns up here." username={username} onMeet={() => onShow("new")} />
        ) : (
          <Nobody line="Nobody you don't already follow has marked anything lately." then="Have a look at who's new." username={username} onMeet={() => onShow("new")} />
        )}
      </Group>
    );
  }
  return <All known={known} list={list} meet={meet ?? null} signals={signals} username={username} onShow={onShow} onAnswered={() => void mutate()} />;
}

function Group({ show, children }: { show: Show; children: React.ReactNode }) {
  const now = SHOWS.find((s) => s.key === show)!;
  return (
    <section aria-labelledby="people-group">
      <h2 id="people-group" className="text-2xl text-ink-0 lg:text-3xl">
        {now.title}
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-400 text-pretty">{now.lead}</p>
      {children}
    </section>
  );
}

function Nobody({ line, then, username, onMeet }: { line: string; then: string; username: string | null; onMeet: () => void }) {
  return (
    <div className="flex flex-col items-start gap-1 rounded-card border border-dashed border-line-strong p-5">
      <p className="font-display text-xl font-medium text-ink-0">{line}</p>
      <p className="max-w-read text-sm text-ink-400 text-pretty">{then}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onMeet} className="inline-flex h-11 items-center rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
          Meet people
        </button>
        <button type="button" onClick={() => void inviteSomeone(username)} className="btn-secondary h-11 text-sm">
          Send your link
        </button>
      </div>
    </div>
  );
}

/** The page as it opens: what's asked of you, your people, then people to meet. */
function All({
  known,
  list,
  meet,
  signals,
  username,
  onShow,
  onAnswered,
}: {
  known: Known;
  list: NonNullable<Awaited<ReturnType<typeof fetchRoomList>>>;
  meet: Meet[] | null;
  signals: Map<string, Signals>;
  username: string | null;
  onShow: (s: Show) => void;
  onAnswered: () => void;
}) {
  const setAside = useNotMe();
  const requests = list.requests.filter((r) => r.kind !== "was-there" || !setAside.has(wasThereKey(r.viewingId)));
  // Everyone you follow, and anyone you have a room with.
  const [ids] = useState(() => [...new Set([...list.people.map((p) => p.person.id), ...list.following])].slice(0, 60));
  const { data: facts, error } = useSWR(ids.length ? ["people-facts", ids.join(",")] : null, () => fetchFacts(ids), { revalidateOnFocus: false });
  const unread = new Set(list.rooms.filter((r) => r.unread).map((r) => r.person.id));
  const yours: Yours[] = ids
    .flatMap((id) => (facts?.get(id) ? [{ facts: facts.get(id)!, unread: unread.has(id), followsYou: known.followers.has(id) }] : []))
    .sort((a, b) => Number(b.unread) - Number(a.unread) || (b.facts.latest?.at ?? "").localeCompare(a.facts.latest?.at ?? ""));
  const strangers = meet?.filter((m) => !ids.includes(m.id)) ?? null;

  return (
    <div className="flex flex-col gap-10">
      {requests.length > 0 && (
        <section aria-labelledby="people-asks">
          <h2 id="people-asks" className="mb-3 text-2xl text-ink-0">
            Asking you
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {requests.map((r) => (
              <RequestCard key={r.kind === "follow" ? `f${r.id}` : `w${r.viewingId}`} request={r} group={null} onDone={onAnswered} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="people-yours">
        <div className="mb-3 flex items-baseline justify-between gap-4 lg:mb-4">
          <h2 id="people-yours" className="text-2xl text-ink-0 lg:text-3xl">
            Your people
          </h2>
          {yours.length > YOURS && (
            <button type="button" onClick={() => onShow("following")} className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline hover:underline-offset-4">
              See all
            </button>
          )}
        </div>
        {!ids.length ? (
          <div className="grid gap-3">
            <p className="max-w-read text-base text-ink-400 text-pretty">Nobody yet. Send your link to whoever you watch films with, or follow someone below: their films turn up on Home and in Activity.</p>
            <div className="lg:hidden">
              <InviteCard username={username} />
            </div>
          </div>
        ) : facts ? (
          <YourPeople people={yours.slice(0, YOURS)} />
        ) : error ? (
          <p className="text-sm text-ink-500">Your people didn&apos;t load. Check your connection and open this again.</p>
        ) : (
          <TilesSkeleton n={Math.min(ids.length, YOURS)} />
        )}
      </section>

      <section aria-labelledby="people-meet">
        <h2 id="people-meet" className="text-2xl text-ink-0 lg:text-3xl">
          People to meet
        </h2>
        <p className="mb-4 mt-1 text-sm text-ink-400 text-pretty">The films they love, starting with whoever shares the most with you.</p>
        {!strangers ? (
          <CardsSkeleton />
        ) : strangers.length ? (
          <Cards known={known} people={strangers} signals={signals} />
        ) : (
          <p className="text-base text-ink-400">You follow everyone here. Send your link to bring someone new.</p>
        )}
      </section>

      {/* On a computer these are down the side. */}
      <div className="grid gap-3 lg:hidden">
        <Lately me={known.me} place="end" />
        {ids.length > 0 && <InviteCard username={username} />}
        <BlindFour />
      </div>
    </div>
  );
}

function Newest({ known, signals }: { known: Known; signals: Map<string, Signals> }) {
  const { data, error, size, setSize, isValidating } = useSWRInfinite(
    (index, previous: { more: boolean } | null) => (index > 0 && !previous?.more ? null : ["find-everyone", known.me, index]),
    ([, who, index]) => everyoneNewest(who as string, (index as number) * PAGE, PAGE),
    { revalidateOnFocus: false, revalidateFirstPage: false },
  );
  if (error && !data) return <p className="text-base text-ink-400">People didn&apos;t load. Check your connection and open this again.</p>;
  if (!data) return <CardsSkeleton />;
  const people = data.flatMap((p) => p.people);
  if (!people.length) return <p className="text-base text-ink-400">Nobody else here yet. Send someone your link.</p>;
  return (
    <Cards known={known} people={people} signals={signals} all more={data.at(-1)?.more ? { busy: isValidating && size > data.length, next: () => void setSize(size + 1) } : undefined} />
  );
}

/** Typing: members by username, in place of whatever was here. */
function Results({ known, query, signals, username }: { known: Known; query: string; signals: Map<string, Signals>; username: string | null }) {
  const [settled, setSettled] = useState(query);
  useEffect(() => {
    const t = setTimeout(() => setSettled(query), 250);
    return () => clearTimeout(t);
  }, [query]);
  const { data: found, error, isLoading } = useSWR(["find-people", settled.toLowerCase(), known.me], () => searchUsers(settled, known.me), { keepPreviousData: true });
  if (!found && isLoading) return <CardsSkeleton n={2} />;
  return (
    <section aria-labelledby="people-found">
      <h2 id="people-found" aria-live="polite" className="mb-4 text-2xl text-ink-0 lg:text-3xl">
        {found?.length ? <>Matching &ldquo;{query}&rdquo;</> : <>No one called &ldquo;{query}&rdquo; yet</>}
      </h2>
      {error && !found ? (
        <p className="text-base text-ink-400">That search didn&apos;t load. Check your connection and try again.</p>
      ) : found?.length ? (
        <Cards known={known} people={found} signals={signals} all />
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p className="max-w-read text-base text-ink-400 text-pretty">If they&apos;re a friend, send them your link. When they join from it, they land in a room with you.</p>
          <button type="button" onClick={() => void inviteSomeone(username)} className="inline-flex h-11 items-center rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
            Send them your link
          </button>
        </div>
      )}
    </section>
  );
}

/**
 * People as cards, a dozen at a time; whoever has nothing to show yet comes
 * after them as a plain row, so a new arrival is still somebody to say hello
 * to without an empty card.
 */
function Cards({
  known,
  people,
  signals,
  order,
  all = false,
  more,
}: {
  known: Known;
  people: CardPerson[];
  signals: Map<string, Signals>;
  /** "latest": whoever watched something last comes first, once that's known. */
  order?: "latest";
  /** Every one of these is wanted now (a search, a page already cut): no "Show more" of its own. */
  all?: boolean;
  more?: { busy: boolean; next: () => void };
}) {
  const [shown, setShown] = useState(PAGE);
  const page = order ? people.slice(0, 100) : all ? people : people.slice(0, shown);
  const ids = page.map((p) => p.id);
  const { data: facts, error } = useSWR(ids.length ? ["people-facts", ids.join(",")] : null, () => fetchFacts(ids), { revalidateOnFocus: false, keepPreviousData: true });
  if (!facts && !error) return <CardsSkeleton n={Math.min(ids.length, 6)} />;

  const named = page.flatMap((p) => {
    const f = facts?.get(p.id);
    const person = p.username ? p : f ? { id: p.id, username: f.username, avatarUrl: f.avatarUrl } : null;
    return person ? [{ person, facts: f }] : [];
  });
  if (order) named.sort((a, b) => (b.facts?.latest?.at ?? "").localeCompare(a.facts?.latest?.at ?? ""));
  const cut = order ? named.slice(0, shown) : named;
  const empty = (f: PersonFacts | undefined) => !!f && !f.four.length && !f.loves.length && !f.recent.length;
  const cards = cut.filter((p) => !empty(p.facts));
  const quiet = cut.filter((p) => empty(p.facts));
  const next = more ?? (!all && (order ? named.length : people.length) > shown ? { busy: false, next: () => setShown((n) => n + PAGE) } : undefined);
  const rest = (p: { person: CardPerson; facts: PersonFacts | undefined }) => ({
    me: known.me,
    person: p.person,
    facts: p.facts,
    following: known.following.has(p.person.id),
    followsYou: known.followers.has(p.person.id),
  });

  return (
    <div className="flex flex-col gap-6">
      {cards.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((p) => (
            <PersonCard key={p.person.id} {...rest(p)} signals={signals.get(p.person.id) ?? null} />
          ))}
        </ul>
      )}
      {quiet.length > 0 && (
        <div>
          <h3 className="mb-2 font-mono text-xs font-medium uppercase tracking-wider text-ink-500">Nothing marked yet</h3>
          <ul className="divide-y divide-line rounded-card border border-line bg-raised">
            {quiet.map((p) => (
              <QuietRow key={p.person.id} {...rest(p)} />
            ))}
          </ul>
        </div>
      )}
      {next && (
        <button type="button" onClick={next.next} disabled={next.busy} className="btn-secondary mx-auto flex h-12 text-base disabled:opacity-60">
          {next.busy ? "Loading…" : "Show more people"}
        </button>
      )}
    </div>
  );
}

function TilesSkeleton({ n }: { n: number }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:gap-3" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="flex h-19 items-center gap-3 rounded-card border border-line bg-raised p-3 lg:bg-page">
          <span className="size-13 shrink-0 rounded-full bg-hover" />
          <span className="grid flex-1 gap-2">
            <span className="h-3.5 w-28 rounded-full bg-hover" />
            <span className="h-3 w-40 rounded-full bg-hover" />
          </span>
        </li>
      ))}
    </ul>
  );
}
