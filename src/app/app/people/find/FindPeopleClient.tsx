"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";
import toast from "react-hot-toast";
import { ArrowRight, Check, Copy, MessageCircle, Search, Share } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import FollowButton from "@components/profile/FollowButton";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchRoomList } from "@/lib/db/rooms";
import { fetchMyNeighbours } from "@/lib/db/taste";
import { recentlyActive, searchUsers, sharedLoves } from "@/lib/db/search";
import { detailsFor, everyoneNewest, followedByYourPeople, type Candidate, type Details } from "@/lib/db/discover";
import { inviteSomeone } from "@components/home/v2/parts";
import { ago } from "@components/rooms/time";
import { inviteUrl } from "@/lib/people/invite";

/**
 * Find people on letsee (board FindPeople) — not actors: Search's people are
 * TMDB's cast and crew, and "Find anyone" used to send you there.
 *
 * Your invite link first, for the people you already watch with; then members
 * by username; then people whose taste is close to yours (the nightly
 * neighbours, in words, never a percentage), with the other ways round the
 * room a tap away: who just arrived, who's watching lately, who your people
 * follow. Twenty at a time. Everyone says why they're here in a few words,
 * names a film you both loved when there is one, shows their own line and the
 * four on their profile when it's public, and has Follow and Say hi.
 */
export default function FindPeopleClient() {
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const [query, setQuery] = useState("");

  // Arriving with a name (People's "Find more people"): start with it typed.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only read in the browser
    if (q) setQuery(q);
  }, []);

  const { data: rooms } = useSWR(me ? ["rooms", me] : null, () => fetchRoomList(me!), { revalidateOnFocus: false });
  const following = useMemo(() => new Set(rooms?.following ?? []), [rooms]);
  const followers = useMemo(() => new Set(rooms?.followers ?? []), [rooms]);

  if (status === "anon") {
    return (
      <div className="mx-auto w-full max-w-app px-gutter pb-16 pt-6 sm:pt-10">
        <Heading />
        <p className="mt-2 max-w-read text-base text-ink-400">Sign in to find people on letsee: friends you watch with, and people whose taste is close to yours.</p>
        <Link href="/login?next=/app/people/find" className="btn-primary mt-6 h-12 text-base">
          Sign in
        </Link>
      </div>
    );
  }

  const q = query.trim().replace(/^@/, "");
  const lists = { following, followers };

  return (
    <div className="mx-auto w-full max-w-app px-4 pb-28 pt-3 md:px-gutter md:pb-16 md:pt-10">
      <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="flex flex-col gap-5">
          <div>
            <Heading />
            <p className="mt-1.5 text-base text-ink-400 text-pretty">letsee is better with the people you already watch with.</p>
          </div>
          <InviteCard username={user?.username ?? null} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="find-username" className="text-sm font-semibold text-ink-0">
              Find by username
            </label>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-500" aria-hidden />
              <input
                id="find-username"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Anyone you know"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                className="h-12 w-full rounded-full bg-raised pl-11.5 pr-4 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
            </span>
          </div>
        </div>

        <div className="min-w-0 lg:row-span-2">
          {me && q.length >= 2 ? <Results me={me} query={q} {...lists} username={user?.username ?? null} /> : me && rooms ? <Everyone me={me} {...lists} /> : me ? <RowsSkeleton /> : null}
        </div>

        {/* The game: meet people by their four favourite films before you know who they are. */}
        <Link href="/app/people/find/four" className="group flex items-center gap-4 self-start rounded-card border border-line bg-raised p-4 transition-colors hover:bg-hover">
          <span aria-hidden className="grid size-13 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-control">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={i % 3 === 0 ? "bg-inverse" : "bg-active"} />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-ink-0">Blind four</span>
            <span className="block text-sm text-ink-500">A stranger&apos;s four favourite films. Your taste? Turn the card to meet them.</span>
          </span>
          <ArrowRight className="size-5 shrink-0 text-ink-500" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

function Heading() {
  return <h1 className="text-3xl text-ink-0 lg:text-4xl">Find your people</h1>;
}

/** Your invite link, on the one dark card (board FindPeople). */
function InviteCard({ username }: { username: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!username) return null;
  const url = inviteUrl(username);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(`Couldn't copy. The link is ${url}`);
    }
  };
  return (
    <section aria-labelledby="your-link" data-theme="dark" className="flex flex-col gap-2.5 rounded-card bg-page p-4.5 text-ink-0">
      <h2 id="your-link" className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
        Your invite link
      </h2>
      <p className="truncate font-mono text-base font-medium sm:text-lg">{url.replace(/^https?:\/\//, "")}</p>
      <p className="text-sm text-ink-400 text-pretty">Send it to the people you watch with. When they join from it, they land in a room with you.</p>
      <div className="mt-1 flex gap-2">
        <button type="button" onClick={() => void copy()} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-inverse text-base font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        <button type="button" onClick={() => void inviteSomeone(username)} className="btn-secondary h-11 px-4.5 text-base">
          <Share className="size-4" aria-hidden />
          Share
        </button>
      </div>
    </section>
  );
}

/* ── Typing: members by username ───────────────────────────────────────── */

function Results({ me, query, following, followers, username }: { me: string; query: string; following: Set<string>; followers: Set<string>; username: string | null }) {
  const [settled, setSettled] = useState(query);
  useEffect(() => {
    const t = setTimeout(() => setSettled(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const { data: found, isLoading } = useSWR(["find-people", settled.toLowerCase(), me], () => searchUsers(settled, me), { keepPreviousData: true });
  const people: Candidate[] = (found ?? []).map((p) => ({ id: p.id, username: p.username, avatarUrl: p.avatarUrl, reason: following.has(p.id) ? "You follow them" : null }));

  if (!found && isLoading) return <RowsSkeleton />;
  return (
    <section aria-labelledby="found">
      <h2 id="found" className="mb-3 text-2xl text-ink-0">
        On letsee
      </h2>
      {people.length > 0 ? (
        <PeopleList me={me} people={people} following={following} followers={followers} />
      ) : (
        <div className="rounded-card border border-line bg-raised p-5">
          <p className="text-base font-semibold text-ink-0">No one called &ldquo;{query}&rdquo; on letsee yet.</p>
          <p className="mt-1 text-sm text-ink-400">If they&apos;re a friend, send them your link. When they join, you&apos;ll find each other here.</p>
          <button
            type="button"
            onClick={() => void inviteSomeone(username)}
            className="btn-secondary mt-4 h-11 text-sm"
          >
            Send them your link
          </button>
        </div>
      )}
    </section>
  );
}

/* ── Before typing: everyone, in the order you choose ──────────────────── */

type Order = "new" | "like" | "active" | "via";

const ORDERS: { key: Order; label: string; title: string; lead: string }[] = [
  { key: "like", label: "Like you", title: "People who love what you love", lead: "Found through what you've both seen and loved. Following someone shows you their takes." },
  { key: "new", label: "Newest", title: "Everyone on letsee", lead: "Whoever just arrived comes first." },
  { key: "active", label: "Watching lately", title: "Watching lately", lead: "Who's logged something most recently." },
  { key: "via", label: "Your people follow", title: "Followed by your people", lead: "Who the people you follow follow." },
];

const PAGE = 20;

function Everyone({ me, following, followers }: { me: string; following: Set<string>; followers: Set<string> }) {
  const [picked, setPicked] = useState<Order | null>(null);
  // Taste first, unless there's nobody to match yet (it's worked out overnight): then everyone, newest first.
  const { data: like } = useSWR(["find-ranked", "like", me], () => rankedPeople(me, "like"), { revalidateOnFocus: false });
  // "Your people follow" is offered only when there's someone in it (the same read it shows).
  const { data: via } = useSWR(following.size ? ["find-ranked", "via", me] : null, () => rankedPeople(me, "via"), { revalidateOnFocus: false });
  const order = picked ?? (like ? (like.length ? "like" : "new") : null);
  if (!order) return <RowsSkeleton />;
  const now = ORDERS.find((o) => o.key === order)!;

  return (
    <section aria-labelledby="find-everyone">
      <h2 id="find-everyone" className="text-2xl text-ink-0">
        {now.title}
      </h2>
      <p className="mt-1 text-sm text-ink-400 text-pretty">{now.lead}</p>
      <div className="no-scrollbar -mx-4 my-3 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Who to show">
        {ORDERS.filter((o) => o.key !== "via" || (via?.length ?? 0) > 0).map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={order === o.key}
            onClick={() => setPicked(o.key)}
            className={`inline-flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors ${order === o.key ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {order === "new" ? (
        <Newest me={me} following={following} followers={followers} />
      ) : (
        // Remounted per order, so Show more starts again at twenty.
        <Ranked key={order} me={me} order={order} following={following} followers={followers} />
      )}
    </section>
  );
}

/** Newest first, a page at a time from the database: it grows with letsee. */
function Newest({ me, following, followers }: { me: string; following: Set<string>; followers: Set<string> }) {
  const { data, size, setSize, isValidating } = useSWRInfinite(
    (index, previous: { more: boolean } | null) => (index > 0 && !previous?.more ? null : ["find-everyone", me, index]),
    ([, who, index]) => everyoneNewest(who as string, (index as number) * PAGE, PAGE),
    { revalidateOnFocus: false, revalidateFirstPage: false },
  );
  if (!data) return <RowsSkeleton />;
  const people = data.flatMap((p) => p.people);
  const more = !!data.at(-1)?.more;
  if (!people.length) return <p className="py-4 text-base text-ink-400">Nobody else here yet. Send someone your link.</p>;
  return (
    <>
      <PeopleList me={me} people={people} following={following} followers={followers} />
      {more && <ShowMore busy={isValidating && size > data.length} onClick={() => void setSize(size + 1)} />}
    </>
  );
}

/** The other orders: a ranked list read once, shown twenty at a time. */
function Ranked({ me, order, following, followers }: { me: string; order: Exclude<Order, "new">; following: Set<string>; followers: Set<string> }) {
  const [shown, setShown] = useState(PAGE);
  const { data } = useSWR(["find-ranked", order, me], () => rankedPeople(me, order), { revalidateOnFocus: false });
  if (!data) return <RowsSkeleton />;
  if (!data.length) {
    return (
      <p className="py-4 text-base text-ink-400">
        {order === "like"
          ? "Nobody to match yet. Matches are worked out overnight from what everyone marks. Mark a few more films, and look again tomorrow."
          : order === "active"
            ? "Nobody's logged anything lately."
            : "Nobody yet. The people you follow don't follow anyone you don't."}
      </p>
    );
  }
  return (
    <>
      {/* "Most like you" already says what you share; the others look for a film you both loved. */}
      <PeopleList me={me} people={data.slice(0, shown)} following={following} followers={followers} loves={order !== "like"} />
      {data.length > shown && <ShowMore busy={false} onClick={() => setShown((n) => n + PAGE)} />}
    </>
  );
}

async function rankedPeople(me: string, order: Exclude<Order, "new">): Promise<Candidate[]> {
  if (order === "like") {
    const matches = await fetchMyNeighbours(60).catch(() => []);
    return matches.map((m) => {
      const shared = m.sharedTitles.slice(0, 2).map((t) => t.name);
      return { id: m.userId, username: m.username, avatarUrl: m.avatarUrl, reason: m.icebreaker || (shared.length ? `You've both seen ${shared.join(" and ")}` : null) };
    });
  }
  if (order === "active") {
    const active = await recentlyActive(me, new Set(), 60);
    return active.map((p) => ({ id: p.id, username: p.username, avatarUrl: p.avatarUrl, reason: p.lastTitle ? `Watched ${p.lastTitle} · ${ago(p.lastAt)}` : `Logged something · ${ago(p.lastAt)}` }));
  }
  return followedByYourPeople(me, new Set(), 60);
}

function ShowMore({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="btn-secondary mx-auto mt-4 flex h-11 text-sm disabled:opacity-60"
    >
      {busy ? "Loading…" : "Show more"}
    </button>
  );
}

/* ── A person ──────────────────────────────────────────────────────────── */

function PeopleList({ me, people, following, followers, loves = true }: { me: string; people: Candidate[]; following: Set<string>; followers: Set<string>; loves?: boolean }) {
  const ids = people.map((p) => p.id);
  const { data: details } = useSWR(ids.length ? ["find-details", ids.join(",")] : null, () => detailsFor(ids), { revalidateOnFocus: false });
  // A film you both loved, for whoever shows their ratings: two reads for the whole list.
  const { data: loved } = useSWR(loves && details ? ["find-loves", me, ids.join(",")] : null, () =>
    sharedLoves(
      me,
      people.map((p) => ({ id: p.id, username: p.username, avatarUrl: p.avatarUrl, showsRatings: details!.get(p.id)?.showsRatings ?? false })),
    ),
    { revalidateOnFocus: false },
  );
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-raised">
      {people.map((p) => (
        <PersonRow key={p.id} me={me} person={p} details={details?.get(p.id)} loved={loved?.get(p.id) ?? null} following={following.has(p.id)} followsYou={followers.has(p.id)} />
      ))}
    </ul>
  );
}

function PersonRow({ me, person, details, loved, following, followsYou }: { me: string; person: Candidate; details?: Details; loved: string | null; following: boolean; followsYou: boolean }) {
  const profile = `/app/profile/${encodeURIComponent(person.username)}`;
  const four = details?.four ?? [];
  const why = [followsYou ? "Follows you" : null, loved ? `loves ${loved} too` : person.reason].filter(Boolean).join(" · ");
  // The film you share, when it's one of the four on their profile, is the picture beside the line.
  const film = loved ? four.find((f) => f.name === loved) : null;
  return (
    <li className="flex flex-col gap-2.5 p-3.5 md:flex-row md:items-center md:gap-4 md:p-4">
      <div className="flex min-w-0 flex-1 gap-3">
        <Link href={profile} tabIndex={-1} aria-hidden className="shrink-0">
          <Avatar src={person.avatarUrl} name={person.username} size={44} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link href={profile} className="self-start text-base font-semibold leading-snug text-ink-0 hover:underline hover:decoration-line-input hover:underline-offset-4">
            {person.username}
          </Link>
          {why && (
            <p className="flex items-center gap-2 text-sm text-ink-300">
              {film && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={film.image} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-5 shrink-0 rounded-xs bg-hover object-cover" />
              )}
              <span className="min-w-0">{why}</span>
            </p>
          )}
          {details?.tagline && <p className="font-display text-base italic leading-snug text-ink-400">&ldquo;{details.tagline}&rdquo;</p>}
          {four.length > 0 && (
            <Link href={profile} aria-label={`${person.username}'s four: ${four.map((f) => f.name).join(", ")}`} className="mt-1 flex gap-1.5 self-start">
              {four.map((f) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={f.image} src={f.image} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-9 rounded-xs bg-hover object-cover" />
              ))}
            </Link>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-14 md:pl-0">
        <FollowButton targetUserId={person.id} currentUserId={me} targetVisibility={details?.visibility ?? "public"} initialStatus={following ? "following" : "follow"} emphasis="quiet" className="h-11 text-sm" />
        <Link href={`/app/people/${encodeURIComponent(person.username)}`} aria-label={`Say hi to ${person.username}`} className="btn-ghost h-11 px-3.5 text-sm text-ink-0">
          <MessageCircle className="size-4" aria-hidden />
          Say hi
        </Link>
      </div>
    </li>
  );
}

function RowsSkeleton() {
  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-raised px-3.5" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="flex items-center gap-3 py-3.5">
          <span className="size-11 shrink-0 rounded-full bg-hover" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-32 rounded-full bg-hover" />
            <span className="block h-3 w-48 rounded-full bg-hover" />
          </span>
        </li>
      ))}
    </ul>
  );
}
