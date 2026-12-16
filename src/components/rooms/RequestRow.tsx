"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { acceptCoLog } from "@/lib/db/viewings";
import { acceptFollowRequest, rejectFollowRequest } from "@/utils/followerAction";
import type { Request } from "@/lib/db/rooms";
import { notMe, undoNotMe, useNotMe, wasThereKey } from "@/lib/rooms/dismissed";
import { watchedLabel } from "@components/rooms/time";

/**
 * Answering someone who's asking something of you: a follow request
 * (**Accept** / **Not now**), or "I was there" — they named you on a viewing,
 * and saying yes puts it in your diary too, linked to theirs
 * (`accept_co_log`, which sets `viewing_companions.linked_viewing_id`).
 * **Not me** sets it aside on this device, with Undo; they aren't told.
 *
 * Shared by People's Requests, Home's *Waiting on you* and the pinned card in
 * a room, so the same request answers the same way everywhere.
 */
export function useRequestActions(request: Request, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string | null>, ok: string) => {
    setBusy(true);
    const error = await fn();
    setBusy(false);
    if (error) toast.error(error);
    else {
      toast.success(ok);
      onDone();
    }
  };
  const name = request.person.username;
  const accept = () =>
    request.kind === "follow"
      ? run(async () => (await acceptFollowRequest(request.id)).error?.message ?? null, `${name} follows you now`)
      : run(async () => (await acceptCoLog(request.viewingId)).error, "In your diary too, on the same day");
  const decline = () => {
    if (request.kind === "follow") {
      void run(async () => (await rejectFollowRequest(request.id)).error?.message ?? null, "Not now. They aren't told.");
      return;
    }
    const id = request.viewingId;
    notMe(id);
    onDone();
    toast(
      (t) => (
        <span className="flex items-center gap-3">
          Set aside. {name} isn&apos;t told.
          <button
            type="button"
            className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
            onClick={() => {
              toast.dismiss(t.id);
              undoNotMe(id);
              onDone();
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 6000 },
    );
  };
  return {
    busy,
    accept,
    decline,
    acceptLabel: request.kind === "follow" ? "Accept" : "I was there",
    declineLabel: request.kind === "follow" ? "Not now" : "Not me",
  };
}

/** What they're asking, as a sentence. */
export function RequestText({ request }: { request: Request }) {
  const name = <span className="font-semibold text-ink-0">{request.person.username}</span>;
  if (request.kind === "follow") return <>{name} wants to follow you</>;
  return (
    <>
      {name} says you watched{" "}
      {request.itemName ? <em className="font-display not-italic text-ink-300">{request.itemName}</em> : "something"} together
      <span className="text-ink-500"> · {watchedLabel(request.watchedOn)}</span>
    </>
  );
}

export default function RequestRow({ request, onDone }: { request: Request; onDone: () => void }) {
  const { busy, accept, decline, acceptLabel, declineLabel } = useRequestActions(request, onDone);
  const setAside = useNotMe();
  if (request.kind === "was-there" && setAside.has(wasThereKey(request.viewingId))) return null;
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5">
      <Link href={`/app/people/${encodeURIComponent(request.person.username)}`} className="shrink-0" aria-label={`Your room with ${request.person.username}`}>
        <Avatar src={request.person.avatarUrl} name={request.person.username} size={40} />
      </Link>
      <p className="min-w-0 flex-1 basis-48 text-sm text-ink-400">
        <RequestText request={request} />
      </p>
      <span className="flex gap-1.5">
        <button type="button" disabled={busy} className="btn-primary min-h-11" onClick={() => void accept()}>
          {acceptLabel}
        </button>
        <button type="button" disabled={busy} className="btn-ghost min-h-11" onClick={decline}>
          {declineLabel}
        </button>
      </span>
    </li>
  );
}
