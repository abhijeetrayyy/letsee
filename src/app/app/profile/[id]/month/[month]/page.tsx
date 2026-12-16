import { pageGuard } from "@/lib/limits/page";
import Link from "@components/ui/AppLink";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { getAuthUserId } from "@/utils/apiAuth";
import { monthBounds } from "@/utils/monthInReview";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; month: string }> };

export const metadata: Metadata = {
  title: "Month",
  robots: { index: false, follow: false },
};

/**
 * The month page became the stub book, opened at that month (BUILD_PLAN
 * phase 3). Old links and saved addresses land there.
 *
 * Its rule stays: a month at this address was only ever its owner's, so the
 * owner is sent on and anyone else is told it's theirs, as before. The stub
 * book itself opens to whoever may read the profile's diary.
 */
export default async function MonthPage(ctx: Ctx) {
  const slow = await pageGuard();
  if (slow) return slow;
  const { id, month } = await ctx.params;
  if (!monthBounds(month)) notFound();
  const username = decodeURIComponent(id ?? "");

  const supabase = await createClient();
  const [viewerId, { data: profile }] = await Promise.all([
    getAuthUserId(),
    supabase.from("users").select("id, username").eq("username", username).maybeSingle(),
  ]);
  if (!profile?.id) notFound();

  const profileHref = `/app/profile/${encodeURIComponent(profile.username as string)}`;
  if (viewerId === profile.id) redirect(`${profileHref}/stubs?month=${month}`);

  return (
    <div className="w-full min-h-screen bg-page">
      <div className="mx-auto max-w-read px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-2xl font-medium text-ink-0">Just theirs</h1>
        <p className="mt-2 text-ink-400">A month at this address is only for the person it belongs to.</p>
        <Link href={profileHref} className="mt-6 inline-flex text-sm text-accent hover:text-accent-soft">
          View their profile instead
        </Link>
      </div>
    </div>
  );
}
