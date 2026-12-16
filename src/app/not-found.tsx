import Link from "next/link";

/**
 * An address with nothing at it (SYSTEM.md §8, EmptyState): say so plainly,
 * then offer the two places to go from here — Home, or Find for whatever the
 * link was meant to open.
 */
export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-read flex-col gap-6 px-4 py-16 sm:py-24">
      <div>
        <h1 className="text-4xl leading-tight text-ink-0">There&apos;s nothing here</h1>
        <p className="mt-2 text-base leading-relaxed text-ink-400">
          The link may be old, or the page has moved. Start from Home, or look for it in Find.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/app" className="btn-primary min-h-11">
          Go home
        </Link>
        <Link href="/app/search" className="btn-secondary min-h-11">
          Go to Find
        </Link>
      </div>
    </div>
  );
}
