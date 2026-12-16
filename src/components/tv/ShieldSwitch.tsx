"use client";

import { Shield, ShieldOff } from "lucide-react";

/**
 * The spoiler shield's switch on a title page (Series, SeriesPhone boards).
 * It lifts or raises the shield for this visit; the default lives in
 * Settings → Spoilers, and the title says so.
 */
export default function ShieldSwitch({ on, overridden, onToggle }: { on: boolean; overridden: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={overridden ? "Changed for this visit. Your default is in Settings, under Spoilers." : "For this visit. Change the default in Settings, under Spoilers."}
      className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors ${
        on ? "bg-action text-on-action hover:bg-action-hover" : "text-ink-200 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
      }`}
    >
      {on ? <Shield className="size-4" aria-hidden /> : <ShieldOff className="size-4" aria-hidden />}
      Spoiler shield
      <span className="font-mono text-xs uppercase">{on ? "On" : "Off"}</span>
    </button>
  );
}
