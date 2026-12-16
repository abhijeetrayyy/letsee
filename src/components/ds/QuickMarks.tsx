"use client";

import { useContext, useState } from "react";
import { Check, Clock, Heart, Play, Plus } from "lucide-react";
import MarkSheet from "@components/ds/MarkSheet";
import type { LogTitle } from "@components/ds/LogItButton";
import { useMounted } from "@/hooks/useMounted";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";

/**
 * Mark a title from its poster, wherever the poster is — Home, Search,
 * someone else's profile, a list — without leaving the page.
 *
 * The owner (5 Oct 2026): someone looking through another person's profile
 * should be able to say "seen it", "want to", "love it" as they go; that's
 * the fastest way to build your own. One small round button in the poster's
 * corner shows where you stand (✓ watched, ▶ watching, ◷ watch later, ♥
 * favourite) or a plus; it opens the mark sheet (ds/MarkSheet, board
 * MarkSheet): Watch later with what it's for and who with, Watching,
 * Watched… (a dated log), Favourite, and Not for me and Thank them when
 * someone passed it to you.
 *
 * Two taps and done: each mark saves at once with the short toast and Undo.
 * Favourite on something unmarked marks it watched as well, so one tap covers
 * both. Signed out, there's no button.
 */
export function QuickMarkButton({ title, className = "" }: { title: LogTitle; className?: string }) {
  const { user } = useAuth();
  const { getStatus, hasFavorite } = useContext(UserPrefrenceContext);
  const [open, setOpen] = useState(false);
  // Title rows stream in after the reader is known, so the server's HTML (no
  // reader, no button) and the browser's first render must still agree.
  const mounted = useMounted();
  if (!user || !mounted) return null;

  const status = getStatus(title.itemId, title.itemType);
  const favourite = hasFavorite(title.itemId, title.itemType);
  const [Icon, said, on] =
    status === "watched"
      ? [Check, "Watched", true]
      : status === "watching"
        ? [Play, "Watching", true]
        : status === "watchlist"
          ? [Clock, "In Watch later", true]
          : favourite
            ? [Heart, "Favourite", true]
            : [Plus, "Not marked", false];

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`Mark ${title.itemName} (${said})`}
        aria-haspopup="dialog"
        className={`flex size-8 items-center justify-center rounded-full shadow-sm ring-1 ring-inset transition-colors ${
          on ? "bg-action text-on-action ring-transparent hover:bg-action-hover" : "bg-page/85 text-ink-0 ring-line-strong hover:bg-page"
        } ${className}`}
      >
        <Icon className={`size-4 ${on && (Icon === Heart || Icon === Play) ? "fill-current" : ""}`} aria-hidden />
      </button>
      {open && <MarkSheet title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
