"use client";

import { Shield, ShieldOff } from "lucide-react";

const HINT = "For this visit. Change the default in Settings, under Spoilers.";
const CHANGED = "Changed for this visit. Your default is in Settings, under Spoilers.";

/**
 * The spoiler shield's switch on a title page (Series board: a white pill at
 * the end of the section row, its state in a small tag). It lifts or raises
 * the shield for this visit; the default lives in Settings → Spoilers, and the
 * title says so.
 */
export default function ShieldSwitch({ on, overridden, onToggle }: { on: boolean; overridden: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={overridden ? CHANGED : HINT}
      className="inline-flex h-9 shrink-0 items-center gap-2.5 rounded-full bg-raised pl-3.5 pr-1.5 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover"
    >
      <Shield className="size-4" aria-hidden />
      Spoiler shield
      <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${on ? "bg-action text-on-action" : "bg-active text-ink-300"}`}>{on ? "On" : "Off"}</span>
    </button>
  );
}

/** The same switch in the phone's bar (SeriesPhone board, through ds/PhoneBar). Signed out the bar is fuller, so only its mark shows. */
export function ShieldBarButton({ on, onToggle, compact = false }: { on: boolean; onToggle: () => void; compact?: boolean }) {
  const Icon = on ? Shield : ShieldOff;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label="Spoiler shield"
      className={`bar-disc flex h-11 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium text-ink-0 transition-colors hover:bg-hover ${compact ? "w-11" : "px-3.5"}`}
    >
      <Icon className={`size-4 ${on ? "text-accent" : "text-ink-400"}`} aria-hidden />
      {!compact && (on ? "Shield on" : "Shield off")}
    </button>
  );
}
