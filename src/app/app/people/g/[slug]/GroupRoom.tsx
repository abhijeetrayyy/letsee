"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { ArrowLeft, ChartNoAxesColumn, CornerDownRight, Dices, GalleryVerticalEnd, MoreHorizontal, Play, Send, Tv } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import PhoneBar from "@components/ds/PhoneBar";
import Sheet from "@components/ds/Sheet";
import { Answering, RoomFoot, footChip } from "@components/rooms/Composer";
import { ClubVoteCard, PassToGroupSheet, StartVoteSheet } from "@components/rooms/ClubVote";
import FaceGrid from "@components/rooms/FaceGrid";
import GroupTalk, { useGroupTalk } from "@components/rooms/GroupTalk";
import LastClubNight, { type NightTitle } from "@components/rooms/LastClubNight";
import SeriesTogether from "@components/rooms/SeriesTogether";
import { filmLine, useFilm } from "@components/rooms/useFilm";
import { WIDE } from "@components/rooms/useWide";
import { fetchClubVotes, isOpen, winnerOf } from "@/lib/rooms/clubVote";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchPeopleActivity } from "@/lib/db/peopleActivity";
import type { CommentRow } from "@/lib/db/comments";
import { episodeLabel } from "@/lib/logging/episodes";
import { groupWeek, names } from "@/lib/people/home";
import { getPosterUrl } from "@/utils/imageUrl";
import { profilePath, titlePath } from "@/utils/urls";

/**
 * A group room (docs/design/PAGES.md §2; board GroupRoomPhone; clubs became
 * rooms in migration 107): the people you watch with in threes and fours.
 *
 * It opens at the top, on what needs you: the group's vote for its next film,
 * pinned, with who wants what shown as faces (migration 131); the last film
 * night's stubs; a Who said it? round from the group's takes; the week's
 * pick, a series you're on together and what everyone's been watching, when
 * there are any. Then the talk, where a pass to the group lands, with the
 * composer at the foot. Who's in it, inviting and leaving are behind the dots.
 */
export type Member = { userId: string; username: string; avatarUrl: string | null; role: string };
type Pick = { id: number; item_id: string; item_type: string; title: string; image_url: string | null; note: string | null; ends_at: string };
export type GroupData = {
  club: { id: number; slug: string; name: string; description: string | null; member_count: number; series_id?: string | null; series_name?: string | null; series_image?: string | null };
  members: Member[];
  pick: Pick | null;
  isMember: boolean;
  membership?: string;
  isAdmin: boolean;
};

const eyebrow = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

export default function GroupRoom({ data, refresh }: { data: GroupData; refresh: () => void }) {
  const { user, isAuthenticated } = useAuth();
  const me = user?.id ?? null;
  const { club, pick, members, isMember } = data;
  const slug = club.slug;
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"vote" | "pass" | "about" | null>(null);
  const close = useCallback(() => setSheet(null), []);
  const [now] = useState(() => Date.now());
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<CommentRow | null>(null);
  const [aboutOn, setAboutOn] = useState(false);

  // The vote is the group's own: read only by members (131), one read.
  const { data: voting, mutate: mutateVotes } = useSWR(isMember ? ["club-votes", club.id] : null, () => fetchClubVotes(club.id), { revalidateOnFocus: false });
  const ids = members.map((m) => m.userId);
  const { data: activity } = useSWR(ids.length ? ["group-activity", slug, ids.join(",")] : null, () => fetchPeopleActivity(ids, 30), { revalidateOnFocus: false });
  const lately = useMemo(() => (activity ? groupWeek(activity.viewings).slice(0, 10) : []), [activity]);
  const nameOf = (id: string) => (id === me ? "you" : members.find((m) => m.userId === id)?.username);

  const series = club.series_id && club.series_name ? { id: club.series_id, name: club.series_name, image: club.series_image ?? null } : null;
  const talk = useGroupTalk(club.id, me, series);
  const about = series && aboutOn ? talk.place : null;

  const pending = data.membership === "pending";
  const votes = voting?.votes ?? [];
  const openVote = votes.find((v) => isOpen(v, now)) ?? null;
  // A closed vote stays pinned for a few days, with its winner; then it's last film night's.
  const shownVote = openVote ?? votes.find((v) => !isOpen(v, now) && now - new Date(v.closesAt).getTime() < 4 * 864e5) ?? null;
  const lastWon = votes.find((v) => !isOpen(v, now) && winnerOf(v));
  const lastWinner = lastWon ? winnerOf(lastWon) : null;
  const fromVote: NightTitle | null = lastWon && lastWinner ? { itemId: lastWinner.itemId, itemType: lastWinner.itemType, itemName: lastWinner.itemName, imageUrl: lastWinner.imageUrl, at: lastWon.closesAt } : null;

  const others = members.filter((m) => m.userId !== me);
  const faces = isMember && me ? [...others, ...members.filter((m) => m.userId === me)] : members;
  const more = others.length > 4 ? `${others.length - 3} more` : null;
  const line = [...others.slice(0, more ? 3 : 4).map((m) => m.username), more].filter(Boolean).join(", ");
  const who = isMember && me ? (others.length ? `${line} and you` : "Just you so far") : line || "Nobody yet";

  const toggleMembership = async () => {
    if (busy) return;
    setBusy(true);
    const joined = isMember || pending;
    const res = await fetch(`/api/clubs/${slug}/members`, { method: joined ? "DELETE" : "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      toast.error("That didn't save. Check your connection.");
      return;
    }
    setSheet(null);
    refresh();
  };

  const invite = async () => {
    const url = `${window.location.origin}/app/people/g/${slug}`;
    const text = `Come and watch with ${club.name} on letsee.`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: club.name, text, url });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied. Send it to whoever should be in it.");
    } catch {
      toast.error(`Couldn't copy. The link is ${url}`);
    }
  };

  const toEnd = () =>
    requestAnimationFrame(() => {
      const el = scroller.current;
      if (el && window.matchMedia(WIDE).matches) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      else window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
    });
  const submit = async () => {
    const body = draft;
    if (!body.trim()) return;
    if (await talk.send(body, replyTo?.id ?? null, about)) {
      setDraft("");
      setReplyTo(null);
      setAboutOn(false);
      toEnd();
    }
  };

  const pill = "inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors";
  const quiet = `${pill} text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover`;
  const canVote = isMember && !!me && !!voting?.available && !openVote;
  const play = `/app/play/who?room=${encodeURIComponent(slug)}`;
  const decide = `/app/tonight?club=${encodeURIComponent(slug)}`;
  const dots = (className: string) => (
    <button type="button" onClick={() => setSheet("about")} aria-haspopup="dialog" aria-label={`About ${club.name}`} className={`grid size-11 shrink-0 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover ${className}`}>
      <MoreHorizontal className="size-5" aria-hidden />
    </button>
  );

  return (
    <div className="flex min-h-dvh flex-col lg:min-h-0 lg:flex-1">
      {/* On a phone, which room this is sits in the bar beside its back button. Signed out, the bar is the shell's. */}
      {isAuthenticated ? (
        <PhoneBar>
          <div className="flex w-[calc(100vw-5rem)] items-center gap-2">
            <FaceGrid people={faces} size={40} />
            <span className="min-w-0 flex-1">
              <h1 className="truncate font-sans text-base font-semibold leading-tight tracking-normal text-ink-0">{club.name}</h1>
              <span className="block truncate text-xs text-ink-500">{who}</span>
            </span>
            {dots("")}
          </div>
        </PhoneBar>
      ) : (
        <div className="flex items-center gap-3 px-4 pt-5 md:hidden">
          <FaceGrid people={faces} size={48} />
          <span className="min-w-0 flex-1">
            <h1 className="text-2xl leading-tight text-ink-0">{club.name}</h1>
            <span className="block truncate text-sm text-ink-500">{who}</span>
          </span>
        </div>
      )}

      <header className="sticky top-shell-bar z-20 hidden flex-wrap items-center gap-x-5 gap-y-4 border-b border-line bg-page px-8 py-4 md:flex lg:static lg:bg-transparent lg:py-6">
        <Link href="/app/people/rooms" aria-label="Back to your rooms" className="-ml-3 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-400 transition-colors hover:bg-hover hover:text-ink-0 lg:hidden">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div className="flex min-w-0 flex-1 basis-55 items-center gap-5">
          <FaceGrid people={faces} size={64} />
          <span className="min-w-0">
            <h1 className="text-4xl leading-tight text-ink-0">{club.name}</h1>
            <span className="block truncate text-sm text-ink-500">{who}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isMember && (
            <>
              <button type="button" onClick={() => setSheet("pass")} aria-haspopup="dialog" className={quiet}>
                <Send className="size-4" aria-hidden />
                Pass a film
              </button>
              <Link href={decide} className={`${pill} bg-inverse font-semibold text-ink-900 hover:bg-inverse-2`}>
                <GalleryVerticalEnd className="size-4" aria-hidden />
                Decide tonight
              </Link>
              <Link href={play} className={quiet}>
                <Dices className="size-4" aria-hidden />
                Play
              </Link>
            </>
          )}
          {isAuthenticated && dots("ring-1 ring-inset ring-line-strong")}
        </div>
      </header>

      <div ref={scroller} className="flex flex-1 flex-col lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
        <div className="flex flex-1 flex-col gap-7 px-4 pb-7 pt-4 md:px-8 lg:gap-9 lg:py-8 xl:px-20">
          {!isMember && club.description && <p className="font-display text-xl leading-snug text-ink-300 text-pretty">{club.description}</p>}

          {shownVote && me && <ClubVoteCard vote={shownVote} members={members} me={me} canManage={shownVote.startedBy === me || data.isAdmin} onChanged={() => void mutateVotes()} />}

          {isMember && <LastClubNight clubId={club.id} members={members} me={me} fromVote={fromVote} />}

          {isMember && (
            <Link href={play} data-theme="dark" className="group flex flex-col gap-3 rounded-card bg-page p-4 text-ink-0 lg:flex-row lg:items-center lg:gap-6 lg:p-5.5">
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-xs uppercase tracking-wider text-ink-500">Play · Who said it?</span>
                <span className="mt-1.5 block font-display text-2xl font-medium leading-tight text-pretty">Five lines from this room&apos;s takes. Guess who wrote each.</span>
              </span>
              <span className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-inverse px-6 text-base font-semibold text-ink-900 transition-colors group-hover:bg-inverse-2">
                <Play className="size-3.5 fill-current" aria-hidden />
                Play a round
              </span>
            </Link>
          )}

          {pick && <WeekPick pick={pick} now={now} />}

          {/* A room for a series (migration 126): where everyone is, and talk that waits for you. */}
          {series && <SeriesTogether clubId={club.id} series={series} members={members} isAdmin={data.isAdmin && isMember} onChanged={refresh} />}

          {lately.length > 0 && (
            <section aria-labelledby="group-lately">
              <h2 id="group-lately" className={`mb-2.5 ${eyebrow}`}>
                What everyone&apos;s been watching
              </h2>
              <ul className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 md:-mx-8 md:px-8 lg:mx-0 lg:px-0">
                {lately.map((g) => (
                  <li key={`${g.itemType}:${g.itemId}`} className="w-22 shrink-0">
                    <Link href={titlePath(g.itemType, g.itemId, g.itemName)} className="group block" aria-label={`${g.itemName}, watched by ${names(g.userIds.map(nameOf).filter((n): n is string => !!n))}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getPosterUrl(g.imageUrl, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                      <span className="mt-1.5 line-clamp-2 text-xs leading-snug text-ink-500">{names(g.userIds.map(nameOf).filter((n): n is string => !!n))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label="Talk" className="flex flex-col">
            <GroupTalk
              talk={talk}
              me={isMember ? me : null}
              onReply={(c) => {
                setReplyTo(c);
                requestAnimationFrame(() => input.current?.focus());
              }}
            />
          </section>
        </div>
      </div>

      {isMember && me ? (
        <RoomFoot
          label={about ? `Your note on ${series!.name} ${episodeLabel(about)}` : replyTo ? `Answer ${replyTo.users?.username ?? "them"}` : `Message ${club.name}`}
          placeholder={about ? `Your note on ${episodeLabel(about)}` : replyTo ? `Answer ${replyTo.users?.username ?? "them"}` : `Message ${club.name}`}
          draft={draft}
          onDraft={setDraft}
          onSubmit={() => void submit()}
          sending={talk.sending}
          inputRef={input}
          chips={
            <>
              <button type="button" onClick={() => setSheet("pass")} className={footChip}>
                <Send className="size-4" aria-hidden />
                Pass a film
              </button>
              {canVote && (
                <button type="button" onClick={() => setSheet("vote")} className={footChip}>
                  <ChartNoAxesColumn className="size-4" aria-hidden />
                  Start a vote
                </button>
              )}
              <Link href={play} className={footChip}>
                <Dices className="size-4" aria-hidden />
                Play
              </Link>
              <Link href={decide} className={footChip}>
                <GalleryVerticalEnd className="size-4" aria-hidden />
                Decide tonight
              </Link>
              {series && talk.place && !about && (
                <button type="button" onClick={() => setAboutOn(true)} className={footChip}>
                  <Tv className="size-4" aria-hidden />
                  About {episodeLabel(talk.place)}
                </button>
              )}
            </>
          }
          above={
            about ? (
              <Answering icon={Tv} onDrop={() => setAboutOn(false)} dropLabel="Not about an episode">
                <span className="font-medium text-ink-0">
                  About {series!.name} {episodeLabel(about)}
                </span>{" "}
                · it stays closed for each of them until they&apos;ve watched it
              </Answering>
            ) : replyTo ? (
              <Answering icon={CornerDownRight} onDrop={() => setReplyTo(null)} dropLabel="Don't answer it">
                <span className="font-medium text-ink-0">Answering {replyTo.user_id === me ? "yourself" : replyTo.users?.username ?? "them"}</span>
                {!replyTo.episode && <span className="line-clamp-1">{replyTo.body}</span>}
              </Answering>
            ) : null
          }
        />
      ) : (
        <div className="room-composer sticky bottom-0 z-20 flex flex-col items-center gap-2 border-t border-line bg-raised px-4 pt-3 lg:static">
          {isAuthenticated ? (
            <button type="button" onClick={() => void toggleMembership()} disabled={busy} className={`${pending ? "btn-secondary" : "btn-primary"} h-13 w-full max-w-80 text-base disabled:opacity-60`}>
              {busy ? "One moment…" : pending ? "Asked to join. Take it back" : `Join ${club.name}`}
            </button>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(`/app/people/g/${slug}`)}`} className="btn-primary h-13 w-full max-w-80 text-base">
              Sign in to join
            </Link>
          )}
        </div>
      )}

      {me && isMember && (
        <>
          <StartVoteSheet open={sheet === "vote"} onClose={close} clubId={club.id} me={me} onStarted={() => void mutateVotes()} />
          <PassToGroupSheet
            open={sheet === "pass"}
            onClose={close}
            club={{ id: club.id, name: club.name }}
            me={me}
            voteOpen={!!openVote}
            onSent={() => {
              void mutateVotes();
              void talk.read().then(toEnd);
            }}
          />
        </>
      )}
      <Sheet open={sheet === "about"} onClose={close} title={club.name} description={club.description ?? undefined}>
        <div className="grid gap-5">
          <section aria-labelledby="members">
            <h3 id="members" className={`mb-1 ${eyebrow}`}>
              In the room
            </h3>
            <ul className="divide-y divide-line">
              {members.map((m) => (
                <li key={m.userId}>
                  <Link href={profilePath(m.username)} className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors hover:bg-hover">
                    <Avatar src={m.avatarUrl} name={m.username} size={40} />
                    <span className="min-w-0 flex-1 truncate text-base font-semibold text-ink-0">
                      {m.username}
                      {m.userId === me && <span className="font-normal text-ink-500"> · you</span>}
                    </span>
                    {m.role !== "member" && <span className="text-sm text-ink-500">{m.role === "owner" ? "Started it" : "Organiser"}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          {!series && data.isAdmin && isMember && <SeriesTogether clubId={club.id} series={null} members={members} isAdmin onChanged={refresh} />}
          {isMember && (
            <div className="grid gap-2">
              <button type="button" onClick={() => void invite()} className="btn-secondary h-12 text-base">
                <Send className="size-4" aria-hidden />
                Invite someone
              </button>
              <button type="button" onClick={() => void toggleMembership()} disabled={busy} className="btn-ghost h-12 text-base text-danger disabled:opacity-60">
                Leave the group
              </button>
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}

/** The week's pick, set by an organiser: everyone watches it before it ends. */
function WeekPick({ pick, now }: { pick: Pick; now: number }) {
  const line = filmLine(useFilm({ itemType: pick.item_type, itemId: String(pick.item_id) }));
  const days = Math.ceil((new Date(pick.ends_at).getTime() - now) / 864e5);
  return (
    <Link href={titlePath(pick.item_type, pick.item_id, pick.title)} className="group flex items-center gap-3.5 rounded-card border border-line bg-raised p-3.5 transition-colors hover:bg-hover">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(pick.image_url, "w185")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-15 shrink-0 rounded-media bg-hover object-cover" />
      <span className="min-w-0">
        <span className={`block ${eyebrow}`}>This week&apos;s pick · {days <= 1 ? "1 day left" : `${days} days left`}</span>
        <span className="mt-0.5 block font-display text-2xl font-medium leading-tight text-ink-0">{pick.title}</span>
        {line && <span className="mt-0.5 block font-mono text-xs text-ink-500">{line}</span>}
        {pick.note && <span className="mt-1 block text-sm text-ink-400">{pick.note}</span>}
      </span>
    </Link>
  );
}
