"use client";

import { MessageCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";

/**
 * **Reply** on a written take (board TakePhone; docs/design/PAGES.md §6):
 * opens your room with the writer, the line you are answering already quoted
 * in the composer. A reply to one person's words is a conversation with them,
 * not a comment posted for everyone. Shown signed in, and not on your own.
 *
 * On a phone it's the bar at the foot of the page, above the tabs and clear
 * of the Log button when they're there; on a computer, a pill in its place.
 */
export default function ReplyInRoom({ authorId, author, quote, title, take }: { authorId: string; author: string; quote: string; title: string | null; take: number }) {
  const { user, status } = useAuth();
  if (status !== "ok" || !user || user.id === authorId) return null;
  const line = quote.replace(/\s+/g, " ").trim();
  const params = new URLSearchParams({ quote: line.length > 140 ? `${line.slice(0, 137)}…` : line, author, take: String(take) });
  if (title) params.set("title", title);
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-raised px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 md:static md:border-0 md:bg-transparent md:p-0 max-md:[body:has(.tab-bar)_&]:bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] max-md:[body:has(.tab-bar)_&]:pb-3 max-md:[body:has(.tab-bar)_&]:pr-22">
      <Link href={`/app/people/${encodeURIComponent(author)}?${params}`} className="btn-primary h-13 w-full px-5 text-base md:w-auto">
        <MessageCircle className="size-4.5 shrink-0" aria-hidden />
        <span className="truncate">Reply in your room with {author}</span>
      </Link>
    </div>
  );
}
