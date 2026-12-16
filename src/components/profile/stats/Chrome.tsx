"use client";

import type { ReactNode } from "react";
import { SERIES } from "./palette";

/** The one card shell every chart in this section sits in. */
export function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-line-strong bg-raised p-5 sm:p-6">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="text-base font-semibold text-ink-0">{title}</h3>
          {subtitle && <p className="mt-1 text-sm leading-relaxed text-ink-500">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}

/**
 * Identity is never colour alone: two series always ship a legend, and the
 * swatch sits beside a name rather than replacing it.
 */
export function Legend({ showYou = true }: { showYou?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-400">
      {showYou && (
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-xs" style={{ backgroundColor: SERIES.you }} aria-hidden />
          You
        </span>
      )}
      <span className="inline-flex items-center gap-2">
        <span className="size-2.5 rounded-xs" style={{ backgroundColor: SERIES.crowd }} aria-hidden />
        Everyone on TMDB
      </span>
    </div>
  );
}

/**
 * A single number with its name, for a comparison that needs one (your
 * average beside TMDB's). Quiet on purpose: a small mono figure over a
 * sentence-case label, never a headline (PHILOSOPHY.md, no counts as identity).
 * `strong` is for the one that leads, shown in the full ink rather than grey.
 */
export function StatTile({
  label,
  value,
  hint,
  strong = false,
}: {
  label: string;
  value: string;
  hint?: string;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-raised-2 px-3 py-3">
      <p className={`font-mono text-lg tabular-nums ${strong ? "text-ink-0" : "text-ink-400"}`}>{value}</p>
      <p className="mt-0.5 text-xs text-ink-500">{label}</p>
      {hint && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
    </div>
  );
}

/** One row of mutually exclusive filters, above the charts they filter: a pill switch, as Connections uses. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex gap-1 rounded-full bg-hover p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`min-h-9 rounded-full px-3.5 text-sm font-medium transition-colors ${
              active ? "bg-overlay text-ink-0 shadow-sm" : "text-ink-400 hover:text-ink-0"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The hover layer. Positioned by the caller in the chart's own coordinate
 * space, and `pointer-events-none` so it can never eat the hover that spawned
 * it and flicker. A small menu surface: overlay, a hairline, one soft shadow.
 */
export function Tooltip({
  x,
  align = "center",
  children,
}: {
  x: number;
  align?: "center" | "left" | "right";
  children: ReactNode;
}) {
  return (
    <div
      className="pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-55 rounded-control border border-line-strong bg-overlay px-2.5 py-2 text-xs shadow-sm"
      style={{
        left: `${x}%`,
        transform: align === "center" ? "translateX(-50%)" : align === "right" ? "translateX(-100%)" : "none",
      }}
      role="tooltip"
    >
      {children}
    </div>
  );
}

/**
 * The colour a signed difference is written in: you ahead in the full ink,
 * the crowd ahead in grey, level in grey too. Classes, not inline colours, so
 * they follow the theme around them (palette.ts's deltaColor is for fills).
 */
export function deltaText(delta: number | null | undefined): string {
  if (delta == null || Math.abs(delta) < 0.05) return "text-ink-500";
  return delta > 0 ? "font-semibold text-ink-0" : "text-ink-500";
}
