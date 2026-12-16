"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * A page that broke (SYSTEM.md §8, ErrorState): what happened, and the one
 * thing to try. Inside the shell, so the bars stay and every tab still works.
 *
 * The error's own message never reaches the screen — it is written for a
 * developer, and in production a server error's is a placeholder anyway. The
 * digest is the one detail worth keeping: small, for anyone who writes in
 * about it. Signing in is offered only when the error is about being signed
 * in.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname();

  useEffect(() => {
    console.error("App error boundary:", error);
  }, [error]);

  // Supabase's "Auth session missing!", "JWT expired", a route's "Not authenticated".
  const signedOut = /\b(?:auth|jwt|session (?:expired|missing)|not authenticated|unauthenticated|unauthori[sz]ed|sign(?:ed)? in|log(?:ged)? in)\b/i.test(
    error?.message ?? "",
  );

  return (
    <div className="mx-auto flex w-full max-w-read flex-col gap-6 px-4 py-16 sm:py-24">
      <div>
        <h1 className="text-4xl leading-tight text-ink-0">{signedOut ? "You're signed out" : "This page didn't load"}</h1>
        <p className="mt-2 text-base leading-relaxed text-ink-400">
          {signedOut
            ? "Sign in again and you'll come straight back here."
            : "Something went wrong on the way. Try again, and if it keeps happening, start again from Home."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {signedOut ? (
          <>
            <Link href={`/login?next=${encodeURIComponent(pathname || "/app")}`} className="btn-primary min-h-11">
              Sign in
            </Link>
            <button type="button" onClick={() => reset()} className="btn-secondary min-h-11">
              Try again
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => reset()} className="btn-primary min-h-11">
              Try again
            </button>
            <Link href="/app" className="btn-secondary min-h-11">
              Go home
            </Link>
          </>
        )}
      </div>
      {error?.digest && <p className="font-mono text-xs text-ink-500">Reference {error.digest}</p>}
    </div>
  );
}
