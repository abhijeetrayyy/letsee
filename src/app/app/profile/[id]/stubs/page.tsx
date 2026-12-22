import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@components/ui/AppLink";
import StubBook from "@components/profile/stubs/StubBook";
import { pageGuard } from "@/lib/limits/page";
import { diaryOpenTo } from "@/lib/profile/access";
import { createClient } from "@/utils/supabase/server";
import { getAuthUserId } from "@/utils/apiAuth";

export const dynamic = "force-dynamic";

type Ctx = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ year?: string; month?: string }>;
};

/** A diary is never described to a crawler, whoever's it is. */
export const metadata: Metadata = {
  title: "Stub book",
  robots: { index: false, follow: false },
};

/**
 * The stub book (board StubBook): someone's diary as ticket stubs, a year at a
 * time. It replaced the month page, which now sends `?month=yyyy-mm` here.
 *
 * The server reads only who this is and whether the viewer may open their
 * diary (the profile's own rule, lib/profile/access.ts); every stub is read in
 * the browser under RLS, so this render costs two small reads, three for a
 * followers-only profile.
 */
export default async function StubBookPage(ctx: Ctx) {
  const slow = await pageGuard();
  if (slow) return slow;
  const [{ id }, query] = await Promise.all([ctx.params, ctx.searchParams]);
  const username = decodeURIComponent(id ?? "");
  if (!username) notFound();

  const supabase = await createClient();
  const [viewerId, { data: profile }] = await Promise.all([
    getAuthUserId(),
    supabase.from("users").select("id, username, visibility, deleted_at, profile_show_diary").eq("username", username).maybeSingle(),
  ]);
  if (!profile?.id || profile.deleted_at) notFound();

  const isOwner = viewerId === profile.id;
  const visibility = String(profile.visibility ?? "public").toLowerCase().trim();
  const showDiary = profile.profile_show_diary !== false;
  let follows = false;
  if (!isOwner && viewerId && showDiary && visibility === "followers") {
    const { data } = await supabase.from("user_connections").select("id").eq("follower_id", viewerId).eq("followed_id", profile.id).maybeSingle();
    follows = !!data;
  }
  const name = profile.username as string;
  const profileHref = `/app/profile/${encodeURIComponent(name)}`;

  if (!diaryOpenTo(visibility, isOwner, follows, showDiary)) {
    return (
      <div className="w-full min-h-screen bg-page">
        <div className="mx-auto w-full max-w-app px-gutter py-10 sm:py-14">
          <h1 className="font-display text-4xl leading-tight text-ink-0">{name}&apos;s stub book</h1>
          <p className="mt-3 text-base text-ink-400">{showDiary ? `${name} shares their diary with the people they accept.` : `${name} keeps their diary to themselves.`}</p>
          <Link href={viewerId || !showDiary ? profileHref : `/login?next=${encodeURIComponent(`${profileHref}/stubs`)}`} className="btn-secondary mt-6 inline-flex min-h-11 items-center px-5 text-sm">
            {viewerId || !showDiary ? `Go to ${name}'s profile` : "Sign in"}
          </Link>
        </div>
      </div>
    );
  }

  // The year in the address, or the month's, or this one. Never one that hasn't happened.
  const thisYear = new Date().getUTCFullYear();
  const month = query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) ? query.month : null;
  const asked = Number(query.year ?? month?.slice(0, 4) ?? thisYear);
  const year = Number.isInteger(asked) && asked >= 2000 && asked <= thisYear ? asked : thisYear;

  return (
    <StubBook
      key={year}
      userId={profile.id as string}
      username={name}
      isOwner={isOwner}
      signedIn={!!viewerId}
      visibility={showDiary ? visibility : "private"}
      year={year}
      thisYear={thisYear}
      focusMonth={month?.startsWith(`${year}-`) ? month : null}
    />
  );
}
