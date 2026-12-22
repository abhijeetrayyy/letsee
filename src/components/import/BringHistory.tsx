"use client";

import { useSearchParams } from "next/navigation";
import Link from "@components/ui/AppLink";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import ImportFlow, { SourceList, isSource } from "./ImportFlow";

/**
 * Bring your history (board BringHistory): the second first-run step, and
 * `/app/import` on its own — Settings' "Bring in" rows open it at their
 * service (`?from=letterboxd`), and `/tv-time` redirects here.
 *
 * The services are rows in one card; what comes with an import is under them on
 * a phone and beside them on a wide window when it's a page of its own.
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

export default function BringHistory({ onDone, heading = "h1", wide = false }: { onDone?: () => void; heading?: "h1" | "h2"; /** A page of its own, not a step: room for two columns. */ wide?: boolean }) {
  const { status } = useAuth();
  const from = useSearchParams().get("from");
  const H = heading;
  // Back here after joining, at the same service (a TV Time link stays a TV Time link).
  const here = encodeURIComponent(`/app/import${isSource(from) ? `?from=${from}` : ""}`);

  return (
    <div className="flex flex-col gap-5 lg:gap-8">
      <header className={wide ? "max-w-read" : undefined}>
        <H className={`leading-tight text-ink-0 ${wide ? "text-4xl sm:text-5xl" : "text-3xl"}`}>Bring your history</H>
        <p className={`text-pretty text-ink-400 ${wide ? "mt-2 text-base leading-relaxed sm:text-lg" : "mt-1.5 text-base leading-normal"}`}>
          Your diary doesn&apos;t have to start today. Bring what you&apos;ve logged somewhere else: ratings, dates and rewatches come with it.
        </p>
      </header>

      <div className={wide ? "grid items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]" : "flex flex-col gap-5"}>
        <div className="flex flex-col gap-3.5">
          {status === "anon" ? (
            <>
              <SourceList />
              <div className="flex flex-col gap-3 rounded-card bg-raised p-4 ring-1 ring-inset ring-line sm:flex-row sm:items-center sm:p-5">
                <p className="flex-1 text-base text-ink-0">Make an account first, then bring the file. It takes a minute.</p>
                <div className="flex gap-2.5">
                  <Link href={`/signup?next=${here}`} className="btn-primary min-h-11 flex-1 sm:flex-none">
                    Join letsee
                  </Link>
                  <Link href={`/login?next=${here}`} className="btn-secondary min-h-11 flex-1 sm:flex-none">
                    Sign in
                  </Link>
                </div>
              </div>
            </>
          ) : status === "loading" ? (
            <div className="divide-y divide-line overflow-hidden rounded-card bg-raised ring-1 ring-inset ring-line" aria-hidden>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex h-18 items-center gap-3.5 px-3.5">
                  <span className="size-11 rounded-control bg-hover" />
                  <span className="h-4 w-40 rounded-sm bg-hover" />
                </div>
              ))}
            </div>
          ) : (
            <ImportFlow onDone={onDone} initialSource={isSource(from) ? from : null} />
          )}

          <p className="text-pretty text-sm leading-normal text-ink-400">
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
        </div>

        <section aria-labelledby="bh-what" className="flex flex-col gap-2">
          <h2 id="bh-what" className="text-2xl leading-tight text-ink-0">
            What comes with it
          </h2>
          <dl className="divide-y divide-line border-y border-line">
            {COMES.map((c) => (
              <div key={c.dt} className="py-3">
                <dt className="text-base font-semibold leading-snug text-ink-0">{c.dt}</dt>
                <dd className="mt-0.5 text-pretty text-sm leading-normal text-ink-400">{c.dd}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
