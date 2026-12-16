import { Suspense } from "react";
import SignupPageClient from "./SignupPageClient";
import { AuthShellSkeleton } from "@components/auth/AuthShell";

/**
 * Not for an index. robots.txt asks a crawler not to fetch this; `noindex` says
 * what to do if one arrives anyway — from a pasted link, a referrer, or a
 * crawler that ignores the file. Belt and braces on pages that are either
 * private or pure funnel.
 */
export const metadata = {
  title: "Create an account",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return (
    <Suspense fallback={<AuthShellSkeleton fields={2} />}>
      <SignupPageClient />
    </Suspense>
  );
}
