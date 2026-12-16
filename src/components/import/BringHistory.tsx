"use client";

import { useSearchParams } from "next/navigation";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import ImportFlow, { isSource } from "./ImportFlow";

/**
 * Bring your history (board BringHistory): the second first-run step, and
 * `/app/import` on its own — Settings' "Bring in" rows open it at their
 * service (`?from=letterboxd`), and `/tv-time` redirects here.
 *
 * What it says comes with an import is what the importer does
 * (utils/importApply.ts): one viewing per date in the file, every later one a
 * rewatch; the same title on the same day kept once; nothing overwritten.
 */
const COMES = [
  { dt: "Ratings", dd: "Kept as they were. Half stars stay half stars, and IMDb's ten points become five stars, halves kept." },
  { dt: "Dates", dd: "Each viewing keeps its own day. A title the file gives no date gets one entry, on the day you bring it in." },
  { dt: "Rewatches", dd: "Each date becomes its own night in your diary, so a film you've seen three times has three stubs." },
  { dt: "Doubles", dd: "The same title on the same day, in two files or twice in one, is kept once. Nothing you already have is overwritten." },
] as const;

export default function BringHistory({ onDone, heading = "h1" }: { onDone?: () => void; heading?: "h1" | "h2" }) {
  const { status } = useAuth();
  const from = useSearchParams().get("from");
  const H = heading;
  // Back here after joining, at the same service (a TV Time link stays a TV Time link).
  const here = encodeURIComponent(`/app/import${isSource(from) ? `?from=${from}` : ""}`);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <H className="text-4xl leading-tight text-ink-0">Bring your history</H>
        <p className="text-base leading-relaxed text-ink-400">
          Your diary doesn&apos;t have to start today. Bring what you&apos;ve logged somewhere else; ratings, dates and rewatches come with it, and the reviews you wrote come in as private notes.
        </p>
      </header>

      {status === "anon" ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-line-strong bg-raised p-6">
          <p className="text-base text-ink-0">Make an account first, then bring the file. It takes a minute.</p>
          <p className="text-sm text-ink-500">From Letterboxd, TV Time, IMDb, Trakt, Simkl or Netflix.</p>
          <div className="flex flex-wrap gap-2.5">
            <Link href={`/signup?next=${here}`} className="btn-primary min-h-11">
              Join letsee
            </Link>
            <Link href={`/login?next=${here}`} className="btn-secondary min-h-11">
              Sign in
            </Link>
          </div>
        </div>
      ) : status === "loading" ? (
        <div className="grid gap-2 sm:grid-cols-2" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-card bg-raised" />
          ))}
        </div>
      ) : (
        <ImportFlow onDone={onDone} initialSource={isSource(from) ? from : null} />
      )}

      <p className="text-sm leading-relaxed text-ink-500">
        No TV Time file? Its data is gone, and nobody can get it back. Start with what you&apos;re watching now; Home helps you fill in the rest, one series at a time.
      </p>

      {/* The other half of the promise: leaving is as easy as arriving. */}
      {status === "ok" && (
        <p className="text-sm text-ink-500">
          Leaving is as easy.{" "}
          <Link href="/app/settings#your-data" className="font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
            Export everything you&apos;ve logged
          </Link>
          , from Settings, whenever you like.
        </p>
      )}

      <section aria-labelledby="bh-what" className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 id="bh-what" className="text-2xl text-ink-0">
          What comes with it
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {COMES.map((c) => (
            <div key={c.dt} className="rounded-card bg-raised p-4 ring-1 ring-inset ring-line">
              <dt className="font-mono text-xs uppercase tracking-wider text-ink-500">{c.dt}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-ink-300">{c.dd}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
