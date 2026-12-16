"use client";

import { useState } from "react";
import useSWR from "swr";
import { Eye, Pencil, Send, SlidersHorizontal, UserPlus } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import Faces from "@components/ds/Faces";
import LazyFold from "@components/ds/LazyFold";
import PassSheet from "@components/ds/PassSheet";
import Rail from "@components/ds/Rail";
import { FollowerBtnClient } from "@components/profile/profileBtn";
import Connections from "@components/profile/Connections";
import ProfileActionsDropdown from "@components/profile/ProfileActionsDropdown";
import ProfileFavourites, { ProfileFour } from "@components/profile/v2/ProfileFavourites";
import IdentitySlots from "@components/profile/IdentitySlots";
import WatchedGrid from "@components/profile/WatchedGrid";
import ProfileTvProgress from "@components/profile/ProfileTvProgress";
import StatsSection from "@components/profile/StatsSection";
import ProfileSets, { setsKey } from "@components/profile/ProfileSets";
import ProfileLists, { fetchProfileLists, profileListsKey } from "@components/profile/v2/ProfileLists";
import WatchingNow, { type Started } from "@components/profile/v2/WatchingNow";
import StubStrip from "@components/profile/v2/StubStrip";
import YearEntry, { fetchYearPublic, yearPublicKey } from "@components/profile/v2/YearEntry";
import ProfileTakes, { fetchShelf, takesKey } from "@components/profile/v2/ProfileTakes";
import ProfileLater from "@components/profile/v2/ProfileLater";
import { audienceOf, followersLine, previewLine, totalsLine, yearEntry } from "@components/profile/v2/profileLogic";
import type { UserStats } from "@/utils/userStats";
import { fetchRoom, fetchRoomList } from "@/lib/db/rooms";
import { fetchSets } from "@/lib/db/sets";
import { stars } from "@/lib/people/moments";
import { sinceLabel, watchedLabel } from "@components/rooms/time";
import { getPosterUrl } from "@/utils/imageUrl";
import { titlePath } from "@/utils/urls";

/**
 * A profile, in the board's order (board Profile, BUILD_PLAN.md phase 7):
 *
 *   the band — who this is, and their favourite four, on a dark band;
 *   watching now, the diary as a strip of stubs, the year (yours, or theirs
 *   when they published it), sets, lists, takes, and — yours only — Later;
 *   then the rest of the record folded away, and the totals in one quiet
 *   line at the very end. Never a count above the fold.
 *
 * "View as others" turns your own profile into what someone else sees, from
 * the settings the rest of the app already honours (`users.visibility` and
 * RLS behind it, `profile_show_diary`, `profile_show_public_reviews`): no
 * Later, no private takes, no edit controls.
 *
 * The server passes the band and the shelf; everything else is read here
 * under the viewer's own RLS.
 */
export type ProfileV2Data = {
  user: {
    id: string;
    username: string;
    avatarUrl: string | null;
    tagline: string | null;
    about: string | null;
    createdAt: string;
    visibility: string;
    /** `profile_show_diary`: whether visitors are shown the diary strip. */
    showDiary: boolean;
    /** `profile_show_public_reviews`: whether visitors are shown takes. */
    showReviews: boolean;
  };
  isOwner: boolean;
  viewerId: string | null;
  canView: boolean;
  isFollowing: boolean;
  four: { position: number; item_id: string; item_type: string; image_url: string | null; item_name: string }[];
  /** Started: watching, on hold, or dropped (the shelf). */
  watching: Started[];
  stats: UserStats;
  /** The newest few followers, for the owner's band only. */
  followers: { username: string; avatarUrl: string | null }[];
  followersCount: number;
  followingCount: number;
};

const quiet =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-page/40 px-5 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const primary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-action px-5 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover";

export default function ProfileV2({ data }: { data: ProfileV2Data }) {
  const { user, isOwner, viewerId, canView } = data;
  const [asOthers, setAsOthers] = useState(false);
  /** Your own profile, in your own view. */
  const mine = isOwner && !asOthers;
  const visitor = !!viewerId && !isOwner;
  const person = { id: user.id, username: user.username, avatarUrl: user.avatarUrl };
  const audience = audienceOf({ visibility: user.visibility, showDiary: user.showDiary, showReviews: user.showReviews });
  // What this viewer may see: everything when it's yours; otherwise what the
  // profile lets them (RLS already decided `canView`), or — previewing your
  // own — what everyone else would.
  const open = asOthers ? audience.who !== "nobody" : canView;
  const diaryOpen = mine || (open && audience.diary);
  const takesShown = mine || (open && audience.takes);
  const [passing, setPassing] = useState(false);
  const [year] = useState(() => yearEntry(new Date()).year);

  const { data: rooms } = useSWR(visitor ? ["rooms", viewerId] : null, () => fetchRoomList(viewerId!), { revalidateOnFocus: false });
  const hasRoom = !!rooms?.rooms.some((r) => r.person.id === user.id);
  const { data: between } = useSWR(visitor && canView ? ["room", viewerId, user.id] : null, () => fetchRoom(viewerId!, user.id), { revalidateOnFocus: false });
  const sharesAnything = !!between && (between.together.length > 0 || between.meet.length > 0);
  // The same reads their sections make (same keys), so the page nav knows
  // which sections exist without asking twice.
  const { data: sets } = useSWR(open ? setsKey(user.id) : null, () => fetchSets(user.id), { revalidateOnFocus: false });
  const { data: lists } = useSWR(open ? profileListsKey(user.id) : null, () => fetchProfileLists(user.id), { revalidateOnFocus: false });
  const { data: takes } = useSWR(takesShown ? takesKey(user.id) : null, () => fetchShelf(user.id), { revalidateOnFocus: false });
  const { data: yearPublic } = useSWR(isOwner && asOthers ? yearPublicKey(user.id, year) : null, () => fetchYearPublic(user.id, year), { revalidateOnFocus: false });

  const nav = [
    { id: "watching", label: "Watching now", on: data.watching.length > 0 || mine },
    { id: "diary", label: "Diary", on: open },
    { id: "year", label: `Your ${year}`, on: mine },
    { id: "sets", label: "Sets", on: !!sets?.length },
    { id: "lists", label: "Lists", on: mine || !!lists?.length },
    { id: "takes", label: "Takes", on: mine || (takesShown && !!takes?.length) },
    { id: "later", label: "Later", on: mine },
  ].filter((n) => n.on);

  // Their colour: the first of their four, or what they're watching — the
  // same picture the band already shows, so no extra request.
  const bannerSource = data.four[0]?.image_url ?? data.watching.find((w) => (w.status ?? "watching") === "watching")?.image_url ?? null;
  const banner = bannerSource ? getPosterUrl(bannerSource, "w342") : null;
  const lead = user.about?.trim() || user.tagline?.trim() || null;
  const followedBy = mine ? followersLine(data.followers.map((f) => f.username), data.followersCount) : null;
  const totals = open ? totalsLine(data.stats, mine) : null;

  return (
    <div className="flex w-full flex-col pb-16">
      {/* The band: who this is, and their four, on a dark band lit by the
          first of them (SYSTEM.md §1.5). z-10 keeps Block and Report's menu
          above what follows. */}
      <section aria-label={user.username} data-theme="dark" className="relative isolate z-10 bg-page text-ink-0">
        {banner && (
          <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={banner} alt="" decoding="async" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40" style={{ filter: "blur(64px) saturate(1.4)" }} />
            <div className="absolute inset-0 bg-linear-to-b from-page/40 via-page/70 to-page" />
          </div>
        )}
        <div className="mx-auto flex w-full max-w-app flex-col gap-10 px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14 lg:flex-row lg:items-start lg:gap-14 lg:px-8">
          <div className="flex min-w-0 flex-col gap-5 lg:w-2/5 lg:pt-2">
            <div className="flex items-center gap-4">
              <span className="shrink-0 rounded-full ring-1 ring-line-input">
                <Avatar src={user.avatarUrl} name={user.username} size={84} />
              </span>
              <div className="min-w-0">
                <h1 className="break-words text-5xl leading-none text-ink-0 sm:text-6xl">{user.username}</h1>
                <p className="mt-2 font-mono text-xs uppercase tracking-wider text-ink-500">@{user.username}</p>
              </div>
            </div>
            {lead && <p className="max-w-read font-display text-2xl italic leading-snug text-ink-0">{lead}</p>}
            {user.about?.trim() && user.tagline?.trim() && <p className="-mt-2 text-sm text-ink-400">{user.tagline}</p>}
            {followedBy ? (
              <Link href="/app/people" className="flex min-h-11 items-center gap-3 text-sm text-ink-400 hover:text-ink-0">
                <Faces people={data.followers} size={28} max={4} />
                {followedBy}
              </Link>
            ) : mine ? (
              // A new person: where their people will be, and how to bring the first one in (board States, A).
              <Link href="/app/people/find" className="flex min-h-11 items-center gap-2 text-sm text-ink-400 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                <UserPlus className="size-4" aria-hidden />
                Find the people you watch with
              </Link>
            ) : null}
            <div className="flex flex-wrap gap-2.5">
              {mine ? (
                <>
                  <Link href="/app/settings#profile" className={quiet}>
                    <Pencil className="size-4" aria-hidden />
                    Edit profile
                  </Link>
                  <button type="button" onClick={() => setAsOthers(true)} className={quiet}>
                    <Eye className="size-4" aria-hidden />
                    View as others
                  </button>
                  <Link href="/app/settings" aria-label="Settings" className={`${quiet} w-11 px-0`}>
                    <SlidersHorizontal className="size-4" aria-hidden />
                  </Link>
                </>
              ) : asOthers ? (
                // What a visitor would see here, inert: a preview, not a button to press.
                <>
                  <span aria-disabled className={`${primary} pointer-events-none`}>
                    <UserPlus className="size-4" aria-hidden />
                    Follow
                  </span>
                  <span aria-disabled className={`${quiet} pointer-events-none`}>
                    <Send className="size-4" aria-hidden />
                    Pass something to {user.username}
                  </span>
                </>
              ) : viewerId ? (
                <>
                  <FollowerBtnClient profileId={user.id} currentUserId={viewerId} initialStatus={data.isFollowing ? "following" : "follow"} profileVisibility={user.visibility} />
                  {hasRoom ? (
                    <Link href={`/app/people/${encodeURIComponent(user.username)}`} className={quiet}>
                      Open your room
                    </Link>
                  ) : (
                    <button type="button" onClick={() => setPassing(true)} className={quiet}>
                      <Send className="size-4" aria-hidden />
                      Pass something to {user.username}
                    </button>
                  )}
                  {/* Block and report stay one tap away (RETHINK.md §8, People: keep). */}
                  <ProfileActionsDropdown profileId={user.id} currentUserId={viewerId} username={user.username} />
                </>
              ) : (
                <Link href={`/login?next=${encodeURIComponent(`/app/profile/${user.username}`)}`} className={primary}>
                  Sign in to follow
                </Link>
              )}
            </div>
          </div>
          {open && (data.four.length > 0 || mine) && (
            <div className="min-w-0 lg:flex-1">
              <ProfileFour userId={user.id} isOwner={mine} four={data.four} />
            </div>
          )}
        </div>
      </section>

      {asOthers && (
        <div role="status" className="bg-inverse text-ink-900">
          <div className="mx-auto flex w-full max-w-app flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
            <Eye className="size-5 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1 basis-64 text-sm">{previewLine(audience, !!yearPublic)}</p>
            <button type="button" onClick={() => setAsOthers(false)} className={primary}>
              Back to your view
            </button>
          </div>
        </div>
      )}

      {visitor && <PassSheet open={passing} onClose={() => setPassing(false)} me={viewerId!} to={person} />}

      {open && nav.length > 1 && (
        <nav aria-label="On this page" className="border-b border-line">
          <div className="no-scrollbar mx-auto flex w-full max-w-app gap-6 overflow-x-auto px-4 text-sm sm:px-6 lg:px-8">
            {nav.map((n) => (
              <a key={n.id} href={`#${n.id}`} className="inline-flex h-12 shrink-0 items-center whitespace-nowrap text-ink-400 hover:text-ink-0">
                {n.label}
              </a>
            ))}
          </div>
        </nav>
      )}

      <div className="mx-auto flex w-full max-w-app flex-col gap-16 px-4 pt-10 sm:px-6 sm:pt-12 lg:px-8">
        {!open ? (
          <p className="rounded-card border border-line-strong px-5 py-6 text-base text-ink-400">
            {asOthers
              ? "Your profile is private: everyone else sees your name and nothing more. Change it in Settings, under Privacy."
              : `${user.username} shares their films with the people they accept. Follow to ask.`}
          </p>
        ) : (
          <>
            <WatchingNow items={data.watching} userId={user.id} username={user.username} mine={mine} quick={visitor} />

            {sharesAnything && between && <BetweenYou between={between} username={user.username} />}

            <StubStrip userId={user.id} username={user.username} mine={mine} open={diaryOpen} audience={audience} />
            <YearEntry userId={user.id} username={user.username} mine={mine} diaryOpen={diaryOpen} />
            <ProfileSets userId={user.id} username={user.username} isOwner={mine} />
            <ProfileLists userId={user.id} username={user.username} isOwner={mine} />
            <ProfileTakes userId={user.id} username={user.username} mine={mine} shown={takesShown} />
            {mine && <ProfileLater me={user.id} />}

            {/* The rest of the record, folded: nothing here loads until it's opened. */}
            <section aria-label="More" className="flex flex-col gap-3">
              <LazyFold id="watched" title="Everything watched" hint="Films and series">
                <WatchedGrid userId={user.id} isOwner={mine} preview={12} />
              </LazyFold>
              <LazyFold id="favourites" title="Favourites" hint="Everything hearted">
                <ProfileFavourites bare userId={user.id} username={user.username} isOwner={mine} viewerId={asOthers ? null : viewerId} four={data.four} />
              </LazyFold>
              <LazyFold id="picks" title="Picks" hint="People, a comfort watch, a hill">
                <IdentitySlots bare userId={user.id} isOwner={mine} username={user.username} />
              </LazyFold>
              <LazyFold id="series" title="Series progress" hint={mine ? "Where you are in each show" : "Where they are in each show"}>
                <ProfileTvProgress userId={user.id} isOwner={mine} />
              </LazyFold>
              <LazyFold id="stats" title="Numbers">
                <StatsSection userId={user.id} isOwner={mine} initialData={null} stats={data.stats} />
              </LazyFold>
            </section>
          </>
        )}

        <footer className="flex flex-col items-center gap-4 border-t border-line pt-8 text-center">
          {totals && <p className="text-sm text-ink-500">{totals}</p>}
          {open && !asOthers && (
            // Who follows them and whom they follow: one tap away, at the end, never a headline.
            <Connections
              userId={user.id}
              username={user.username}
              followers={data.followersCount}
              following={data.followingCount}
              mine={mine}
            />
          )}
          {mine && (
            <nav aria-label="Your account" className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm">
              <Link href="/app/settings" className="inline-flex min-h-11 items-center text-ink-400 hover:text-ink-0">
                Settings
              </Link>
              <Link href="/app/support" className="inline-flex min-h-11 items-center text-ink-400 hover:text-ink-0">
                Become a supporter
              </Link>
              <Link href="/app/settings#your-data" className="inline-flex min-h-11 items-center text-ink-400 hover:text-ink-0">
                Export your data
              </Link>
            </nav>
          )}
          {user.createdAt && <p className="text-xs text-ink-500">On letsee since {new Date(user.createdAt).getUTCFullYear()} · Film and series data from TMDB</p>}
        </footer>
      </div>
    </div>
  );
}

/** What's between you and them: the films you watched together, and where you agreed or split. Visitors only. */
function BetweenYou({ between, username }: { between: NonNullable<Awaited<ReturnType<typeof fetchRoom>>>; username: string }) {
  return (
    <section aria-labelledby="between" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="between" className="text-3xl leading-tight text-ink-0">
          Between you
        </h2>
        {between.together.length > 0 && (
          <p className="text-sm text-ink-500">
            {between.together.length} {between.together.length === 1 ? "film" : "films"} together since {sinceLabel(between.together[between.together.length - 1].watchedOn)}
          </p>
        )}
      </div>
      {between.together.length > 0 && (
        <Rail>
          <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">
            {between.together.slice(0, 12).map((t) => (
              <li key={t.viewingId} className="w-28 shrink-0 snap-start sm:w-32">
                <Link href={titlePath(t.itemType, t.itemId, t.itemName)} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={getPosterUrl(t.imageUrl, "w185")} alt={t.itemName} loading="lazy" className="aspect-2/3 w-full rounded-media bg-hover object-cover" />
                  <span className="mt-1.5 block truncate font-mono text-xs uppercase text-ink-500">{watchedLabel(t.watchedOn)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Rail>
      )}
      {between.meet.length > 0 && (
        <ul className="grid gap-1.5 text-sm text-ink-400">
          {between.meet.map((m) => (
            <li key={m.key}>
              {m.kind === "both" ? "You both gave " : "You split on "}
              <Link href={titlePath(m.itemType, m.itemId, m.itemName)} className="font-display text-base text-ink-0 hover:underline">
                {m.itemName}
              </Link>
              {m.kind === "both" ? ` ${stars(Math.min(m.mine, m.theirs))}.` : `: you ${stars(m.mine)}, ${username} ${stars(m.theirs)}.`}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
