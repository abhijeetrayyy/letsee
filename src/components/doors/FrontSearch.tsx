"use client";

import { Search } from "lucide-react";
import { openQuickSearch } from "@components/search/QuickSearch";

/**
 * Looking something up, from the front door, signed out (board Landing).
 *
 * Plenty of people arrive wanting one answer — what is this film, where is it
 * streaming — not an account. This is the field they expect, and it opens the
 * same panel as everywhere else (spelling forgiven, titles as you type); the
 * title pages it leads to are open to everyone.
 */
export default function FrontSearch({ label = "Try a film you love" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={openQuickSearch}
      aria-label="Search for a film or series"
      className="flex h-14 w-full max-w-sheet items-center gap-3 rounded-full bg-raised px-5 text-left text-base text-ink-400 ring-1 ring-inset ring-line-input transition-colors hover:text-ink-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <Search className="size-5 shrink-0" aria-hidden />
      {label}
    </button>
  );
}
