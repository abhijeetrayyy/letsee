"use client";

import { Ban, Check, CheckCheck, Clock, Heart, LoaderCircle, Pause, Play } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "@components/ui/AppLink";
import type { LogTitle } from "@components/ds/LogItButton";
import { useMarks } from "@components/ds/MarkTiles";
import type { MarkKey } from "@/lib/logging/marks";

const ICONS: Record<MarkKey, typeof Check> = { watched: Check, watching: Play, finished: CheckCheck, later: Clock, favourite: Heart };

const tile = "flex h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-card px-1 text-xs font-semibold transition-colors";
const off = "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover";

/**
 * The four marks on Find's top match (FindPhone board): Watched · Watching ·
 * Later · Favourite, each one tap on or off with Undo, dark when it's on. The
 * rules, the toasts and the reasons a tap can't do anything are the hook's
 * (ds/MarkTiles `useMarks`), the same as on every poster and title; on hold
 * and dropped are in the sheet beside Pass. Signed out, a tile leads to
 * signing in and back here.
 */
export default function MarkRow({ title }: { title: LogTitle }) {
  const { signedIn, marks, tap, busy, status } = useMarks(title);
  const pathname = usePathname() ?? "/app/search";
  const label = (m: { key: MarkKey; label: string }) => (m.key === "later" ? "Later" : m.label);

  return (
    <div role="group" aria-label={`Mark ${title.itemName}`} className="grid grid-cols-4 gap-1.5 md:gap-2">
      {marks.map((m) => {
        const Icon = m.key !== "watching" ? ICONS[m.key] : status === "on_hold" ? Pause : status === "dropped" ? Ban : Play;
        if (!signedIn) {
          return (
            <Link key={m.key} href={`/login?next=${encodeURIComponent(pathname)}`} aria-label={`${m.label}: sign in to mark it`} className={`${tile} ${off}`}>
              <Icon className="size-5" aria-hidden />
              {label(m)}
            </Link>
          );
        }
        const working = busy === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => void tap(m.key)}
            aria-label={m.disabled ? `${m.label}: ${m.disabled}` : m.label}
            aria-pressed={m.on}
            aria-disabled={!!m.disabled || undefined}
            disabled={working}
            title={m.disabled ?? undefined}
            className={`${tile} ${m.on ? "bg-inverse text-ink-900 hover:bg-inverse-2" : m.disabled ? "cursor-not-allowed text-ink-500 ring-1 ring-inset ring-line" : off}`}
          >
            {working ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Icon className={`size-5 ${m.on && (m.key === "favourite" || m.key === "watching") ? "fill-current" : ""}`} aria-hidden />}
            <span className="max-w-full truncate">{label(m)}</span>
          </button>
        );
      })}
    </div>
  );
}
