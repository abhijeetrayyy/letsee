"use client";

import { useState } from "react";
import useSWR from "swr";
import { Bell, ChevronDown } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import { ago } from "@components/rooms/time";
import { fetchNotifications, markNotificationsRead, type NotificationItem } from "@/lib/db/notifications";
import { getNotificationText, type NotificationLike } from "@/lib/notifications/text";

/** Requests have their place above; one is listed here only until it's been seen, so the tab's dot always has a way to clear. */
const ASKED = new Set(["follow_request", "co_log_invite"]);
/** A message is new until its room is opened, never from here. */
const notAMessage = (n: NotificationItem) => String(n.notification_type) !== "dm_received";

/**
 * What happened that isn't a conversation — replies, a title arriving on your
 * service, a new episode, a new follower, someone watching what you passed
 * them. Folded, with a green dot when something in it is new;
 * opening it is seeing it, so that is when it's marked read, and the People
 * tab's dot clears with it. It sits on the page that tab opens (People →
 * Everyone), so the dot always leads to what it's about: near
 * the top when it opened with something new (`place="top"`), at the end when
 * it didn't. Where it is is settled once, so reading it doesn't move it.
 */
export default function Lately({ me, place }: { me: string; place: "top" | "end" }) {
  const { data, mutate } = useSWR(["lately", me], () => fetchNotifications(me, 1, 20), { revalidateOnFocus: false });
  const [open, setOpen] = useState(false);
  const items = (data?.data ?? []).filter((n) => notAMessage(n) && (!n.is_read || !ASKED.has(String(n.notification_type)))).slice(0, 10);
  const fresh = items.some((n) => !n.is_read);
  const [openedFresh, setOpenedFresh] = useState<boolean | null>(null);
  if (data && openedFresh === null) setOpenedFresh(fresh);
  if (!items.length || openedFresh !== (place === "top")) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (!next || !data?.unreadCount) return;
    void markNotificationsRead(me).then((error) => {
      if (!error) window.dispatchEvent(new Event("letsee:messages-read"));
    });
  };

  return (
    <section aria-label="Lately" className={place === "top" ? "rounded-card bg-page px-3 max-lg:border max-lg:border-line max-lg:bg-raised" : "border-t border-line pt-3"}>
      <h2>
        <button
          type="button"
          onClick={() => {
            // Folding it again is done with it: what was new isn't any more.
            if (open) void mutate();
            toggle();
          }}
          aria-expanded={open}
          className="-mx-1 flex min-h-11 w-[calc(100%+0.5rem)] items-center gap-2 rounded-control px-2 text-left font-sans text-sm font-medium tracking-normal text-ink-300 transition-colors hover:bg-hover hover:text-ink-0"
        >
          <Bell className="size-4 text-ink-500" aria-hidden />
          Lately
          {fresh && !open && (
            <span className="size-2 rounded-full bg-action">
              <span className="sr-only">Something new</span>
            </span>
          )}
          <ChevronDown className={`ml-auto size-4 text-ink-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      {open && (
        <ul className="divide-y divide-line">
          {items.map((n) => {
            const words = getNotificationText(n as unknown as NotificationLike);
            const line = (
              <span className="flex items-start gap-3 py-3">
                {n.actor?.username ? (
                  <Avatar src={n.actor.avatar_url} name={n.actor.username} size={28} />
                ) : (
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink-600" aria-hidden />
                )}
                <span className="min-w-0 flex-1 text-sm leading-snug text-ink-300">
                  {words.text}
                  {words.detail && <span className="mt-0.5 block truncate text-ink-500">{words.detail}</span>}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">{ago(n.created_at)}</span>
                {!n.is_read && (
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-action">
                    <span className="sr-only">New</span>
                  </span>
                )}
              </span>
            );
            return (
              <li key={n.id}>
                {words.href ? (
                  <Link href={words.href} className="-mx-2 block rounded-control px-2 transition-colors hover:bg-hover">
                    {line}
                  </Link>
                ) : (
                  line
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
