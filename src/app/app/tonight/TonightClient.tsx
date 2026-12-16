"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import useSWR from "swr";
import Link from "@components/ui/AppLink";
import DecideSetup from "@components/tonight/DecideSetup";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { readWith } from "@/lib/people/tonight";
import { swrFetcher } from "@/utils/swrFetcher";

function Inner() {
  const { user, ready } = useAuth();
  const me = user?.id ?? null;
  const pathname = usePathname();
  const params = useSearchParams();
  const wanted = readWith(params.get("with"));
  // `?club=slug`: decide with a group room's members.
  const clubSlug = params.get("club");
  const { data: clubData, error: clubError } = useSWR<{ club: { slug: string; name: string; join_policy?: string }; members: { userId: string; username: string; avatarUrl: string | null }[]; isMember: boolean }>(
    me && clubSlug ? `/api/clubs/${encodeURIComponent(clubSlug)}` : null,
    swrFetcher,
    { revalidateOnFocus: false },
  );
  const club = clubData?.club && clubData.isMember ? { slug: clubData.club.slug, name: clubData.club.name, admitted: clubData.club.join_policy === "request", members: clubData.members } : null;

  if (!ready || (me && clubSlug && clubData === undefined && !clubError)) {
    return <div aria-hidden className="h-64 rounded-card bg-raised" />;
  }
  if (!me) {
    const next = `${pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    return (
      <div className="flex flex-col items-start gap-4 rounded-card border border-line-strong bg-raised p-5">
        <p className="text-base text-ink-0">Sign in to decide together.</p>
        <p className="text-sm text-ink-400">Decide tonight works from what you and your people saved, and the services you have, so it needs to know who you are.</p>
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-primary min-h-11">
          Sign in
        </Link>
      </div>
    );
  }
  return <DecideSetup me={me} prefill={wanted} club={club} />;
}

export default function TonightClient() {
  return (
    <Suspense fallback={<div aria-hidden className="h-64 rounded-card bg-raised" />}>
      <Inner />
    </Suspense>
  );
}
