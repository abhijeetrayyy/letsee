"use client";

import { use } from "react";
import useSWR from "swr";
import { LoaderCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import PeoplePanel from "@components/rooms/PeoplePanel";
import RoomsList from "@components/rooms/RoomsList";
import { useWide } from "@components/rooms/useWide";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { swrFetcher } from "@/utils/swrFetcher";
import GroupRoom, { type GroupData } from "./GroupRoom";

/**
 * A group room at its own address (GroupRoom): the whole page on a phone, the
 * People panel with your rooms beside it on a computer. Anyone may open it;
 * what only its members may see is read as them. `/app/clubs/:slug` redirects here.
 */
export default function GroupRoomPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { user, status } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const wide = useWide();
  const { data, isLoading, mutate } = useSWR<GroupData>(`/api/clubs/${slug}`, swrFetcher);

  return (
    <PeoplePanel label={data?.club?.name ?? "A group"} aside={wide && me ? <RoomsList me={me} username={user?.username ?? null} open={`g:${slug}`} heading="p" /> : status === "anon" ? <AboutPeople slug={slug} /> : null}>
      {data?.club ? (
        <GroupRoom key={data.club.id} data={data} refresh={() => void mutate()} />
      ) : (
        <div className="flex min-h-96 flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          {isLoading ? (
            <>
              <LoaderCircle className="size-5 animate-spin text-ink-500" aria-hidden />
              <span className="sr-only">Loading</span>
            </>
          ) : (
            <>
              <h1 className="text-2xl text-ink-0">That group doesn&apos;t exist</h1>
              <Link href="/app/people/rooms" className="btn-secondary h-11 text-sm">
                Back to People
              </Link>
            </>
          )}
        </div>
      )}
    </PeoplePanel>
  );
}

/** Signed out there are no rooms to list: what a room is, and the way in. */
function AboutPeople({ slug }: { slug: string }) {
  return (
    <div className="flex flex-col gap-3 p-6">
      <p className="font-display text-4xl font-medium leading-tight tracking-tight text-ink-0">People</p>
      <p className="text-sm text-ink-400 text-pretty">A room is where the people you watch with vote on the next film, pass each other films and talk about them after.</p>
      <Link href={`/login?next=${encodeURIComponent(`/app/people/g/${slug}`)}`} className="btn-secondary mt-1 h-11 self-start text-sm">
        Sign in
      </Link>
    </div>
  );
}
