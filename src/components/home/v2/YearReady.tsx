"use client";

import { useState } from "react";
import useSWR from "swr";
import { ChevronRight, X } from "lucide-react";
import Link from "@components/ui/AppLink";
import { supabase } from "@/utils/supabase/client";
import { readyYear } from "@/lib/profile/yearWindow";
import { card } from "./parts";

/** Below this the year page says there isn't enough yet (utils/yearInReview.ts). */
const ENOUGH = 3;
const HIDDEN = "letsee:year-ready-hidden";

/**
 * "Your 2026 is ready", on the owner's Home from 15 December to 15 January
 * only (lib/profile/yearWindow.ts): one row under Today's game (Home board). It costs one head-only count of the year's
 * viewings, made only inside that window, so a quiet year is never offered a
 * story it doesn't have. Hidden for good, per year, with the cross.
 */
export default function YearReady({ me, username }: { me: string; username: string | null }) {
  const [year] = useState(() => readyYear(new Date()));
  const [hidden, setHidden] = useState(() => year !== null && readHidden() === year);
  const { data: count } = useSWR(year !== null && !hidden && username ? ["year-ready", me, year] : null, async () => {
    const { count: n } = await supabase
      .from("viewings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", me)
      .gte("watched_on", `${year}-01-01`)
      .lte("watched_on", `${year}-12-31`);
    return n ?? 0;
  }, { revalidateOnFocus: false });

  if (year === null || hidden || !username || (count ?? 0) < ENOUGH) return null;

  const hide = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(HIDDEN, String(year));
    } catch {
      // Hidden for this visit only.
    }
  };

  return (
    <div className={`flex items-center ${card} pr-1`}>
      <Link href={`/app/profile/${encodeURIComponent(username)}/year/${year}`} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-card py-3.5 pl-4 pr-2 transition-colors hover:bg-hover">
        <span aria-hidden className="grid size-11 shrink-0 grid-cols-3 place-content-center gap-0.75 rounded-control bg-inverse p-2">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className="aspect-square rounded-xs bg-action" />
          ))}
        </span>
        <span className="min-w-0 flex-1 text-sm text-ink-400">
          <strong className="font-semibold text-ink-0">Your {year} is ready.</strong> The year as a story, and your film of the year to choose.
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
      </Link>
      <button type="button" onClick={hide} aria-label={`Hide your ${year} from Home`} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function readHidden(): number | null {
  try {
    const v = Number(window.localStorage.getItem(HIDDEN));
    return Number.isInteger(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
