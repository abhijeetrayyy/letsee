"use client";

import { useMounted } from "@/hooks/useMounted";

const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase();

/**
 * Does it fit tonight? (Main, FilmPhone boards): the runtime as clock times,
 * from this device's clock. Nothing leaves the browser; it renders after
 * mount because the server's clock isn't yours.
 */
export function fitTonight(runtime: number, now: Date) {
  const start = new Date(now);
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil(start.getMinutes() / 5) * 5);
  const end = new Date(start.getTime() + runtime * 60000);
  const midnight = new Date(start);
  midnight.setHours(24, 0, 0, 0);
  // After midnight already (small hours): the night is the one you're in.
  if (start.getHours() < 4) midnight.setTime(midnight.getTime() - 86400000);
  const latestStart = new Date(midnight.getTime() - runtime * 60000);
  return { start, end, midnight, latestStart, fits: end <= midnight };
}

/** When tonight would start: nine o'clock while it's still daytime, now once the evening has begun. Tested. */
export function eveningStart(now: Date): Date {
  const h = now.getHours();
  if (h < 4 || h >= 18) return now;
  const nine = new Date(now);
  nine.setHours(21, 0, 0, 0);
  return nine;
}

/** The whole hours between two times, each with how far along it is (0–100). */
function hourMarks(from: Date, to: Date): { at: number; label: string }[] {
  const span = to.getTime() - from.getTime();
  const first = new Date(from);
  if (first.getMinutes() > 0) first.setHours(first.getHours() + 1, 0, 0, 0);
  const out: { at: number; label: string }[] = [];
  for (let t = first.getTime(); t <= to.getTime(); t += 3600000) {
    const d = new Date(t);
    const h = d.getHours();
    const ends = out.length === 0 || h === 0;
    out.push({ at: ((t - from.getTime()) / span) * 100, label: `${h % 12 === 0 ? 12 : h % 12}${ends ? (h < 12 ? " AM" : " PM") : ""}` });
  }
  // A long film would crowd the line: every other hour is enough, and midnight stays.
  return out.length > 6 ? out.filter((m, i) => i % 2 === 0 || m.label === "12 AM") : out;
}

const PANEL = "rounded-card bg-raised p-4 ring-1 ring-inset ring-line md:p-5";

export default function FitsTonight({
  runtime,
  action,
  released = true,
  className = PANEL,
}: {
  runtime: number | null | undefined;
  /** Under it: Add to tonight's shortlist (./TonightButton). */
  action?: React.ReactNode;
  /** Not out yet: nothing to fit in tonight. */
  released?: boolean;
  /** The film page joins this card to Where to watch on a phone, so it can bring its own frame. */
  className?: string;
}) {
  const mounted = useMounted();
  if (!runtime || runtime <= 0 || !released) return null;
  if (!mounted) return <div aria-hidden className={`${className} h-32 md:h-49`} />;

  const { start, end, midnight, fits } = fitTonight(runtime, eveningStart(new Date()));
  // The line runs to midnight, or to the end of a film that goes past it.
  const to = end > midnight ? end : midnight;
  const filled = ((end.getTime() - start.getTime()) / (to.getTime() - start.getTime())) * 100;
  const marks = hourMarks(start, to);

  return (
    <section aria-labelledby="tonight-h" className={className}>
      <h2 id="tonight-h" className="font-sans text-base font-semibold text-ink-0 max-lg:sr-only">
        Does it fit tonight?
      </h2>
      <p className="flex items-center justify-between gap-2 text-sm text-ink-0 lg:mt-3">
        <span>
          <span className="lg:sr-only">Start </span>
          <span className="font-mono tabular-nums">{clock(start)}</span>
        </span>
        <span aria-hidden className="hidden h-px flex-1 bg-line-strong lg:block" />
        <span>
          <span className="lg:sr-only">done </span>
          <span className="font-mono font-medium tabular-nums">{clock(end)}</span>
        </span>
      </p>
      <div aria-hidden className="relative mt-2.5 h-2.5 overflow-hidden rounded-full bg-hover">
        <div className="h-full rounded-full bg-action" style={{ width: `${Math.min(100, filled)}%` }} />
      </div>
      <div aria-hidden className="relative mt-2 hidden h-4 font-mono text-xs text-ink-500 lg:block">
        {marks.map((m) => (
          <span key={m.at} className={`absolute top-0 whitespace-nowrap ${m.at < 4 ? "" : m.at > 96 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${m.at}%` }}>
            {m.label}
          </span>
        ))}
      </div>
      {!fits && <p className="mt-2 text-sm text-ink-400">It runs past midnight.</p>}
      {action}
    </section>
  );
}
