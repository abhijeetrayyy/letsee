import { Suspense } from "react";
import LoginPageClient from "./LoginPageClient";
import { AuthShellSkeleton } from "@components/auth/AuthShell";

/**
 * Not for an index. robots.txt asks a crawler not to fetch this; `noindex` says
 * what to do if one arrives anyway — from a pasted link, a referrer, or a
 * crawler that ignores the file. Belt and braces on pages that are either
 * private or pure funnel.
 */
export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthShellSkeleton fields={2} />}>
      <LoginPageClient />
    </Suspense>
  );
}
