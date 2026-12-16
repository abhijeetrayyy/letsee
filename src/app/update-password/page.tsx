import { Suspense } from "react";
import UpdatePasswordComponent from "@components/clientComponent/update_password";
import { AuthShellSkeleton } from "@components/auth/AuthShell";

/**
 * Not for an index. robots.txt asks a crawler not to fetch this; `noindex` says
 * what to do if one arrives anyway — from a pasted link, a referrer, or a
 * crawler that ignores the file. Belt and braces on pages that are either
 * private or pure funnel.
 */
export const metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default function UpdatePasswordPage() {
  return (
    <Suspense fallback={<AuthShellSkeleton fields={1} footer={false} />}>
      <UpdatePasswordComponent />
    </Suspense>
  );
}
