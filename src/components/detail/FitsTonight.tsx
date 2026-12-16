"use client";

import { useMounted } from "@/hooks/useMounted";

const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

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

export default function FitsTonight({ runtime }: { runtime: number | null | undefined }) {
  const mounted = useMounted();
  if (!runtime || runtime <= 0) return null;
  if (!mounted) return <div aria-hidden className="h-32 rounded-card bg-raised" />;

  const { start, end, midnight, latestStart, fits } = fitTonight(runtime, new Date());
  const span = Math.max(end.getTime(), midnight.getTime()) - start.getTime();
  const filled = ((end.getTime() - start.getTime()) / span) * 100;
  const tick = ((midnight.getTime() - start.getTime()) / span) * 100;
  const slack = (latestStart.getTime() - start.getTime()) / 60000;

  return (
    <section aria-labelledby="tonight-h" className="rounded-card bg-raised p-5 ring-1 ring-inset ring-line">
      <h2 id="tonight-h" className="text-base font-medium text-ink-0">
        Does it fit tonight?
      </h2>
      <p className="mt-2 flex items-baseline justify-between gap-3 font-mono text-sm tabular-nums">
        <span className="text-ink-300">Start {clock(start)}</span>
        <span className="text-ink-0">done {clock(end)}</span>
      </p>
      <div aria-hidden className="relative mt-2 h-2 rounded-full bg-raised-2">
        <div className="h-full rounded-full bg-action" style={{ width: `${Math.min(100, filled)}%` }} />
        {tick > 0 && tick < 100 && <span className="absolute -top-1 h-4 w-px bg-ink-400" style={{ left: `${tick}%` }} />}
      </div>
      <p className="mt-3 text-sm text-ink-400">
        {fits
          ? slack > 30
            ? `Start by ${clock(latestStart)} to be done by midnight.`
            : "Start now and you're done before midnight."
          : `Start now and it runs past midnight, to ${clock(end)}.`}
      </p>
    </section>
  );
}
