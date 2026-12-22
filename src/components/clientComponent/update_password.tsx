"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/utils/supabase/client";
import AuthShell, { AuthFoot, AuthFormSkeleton, Notice, authLabel, authLink, authPrimary } from "@components/auth/AuthShell";
import PasswordField from "@components/auth/PasswordField";
import { authMessage } from "@/lib/auth/messages";

const MIN_PASSWORD_LENGTH = 6;

type Status = "checking" | "ready" | "invalid";

/**
 * Setting a new password from the reset email.
 *
 * The link signs you in for this (Supabase swaps its code for a session as
 * the page loads, or `token_hash` is verified here). That swap only works in
 * the browser that asked for the link, so one opened elsewhere is "this link
 * didn't work", with a way to ask for another — not a spinner forever.
 */
export default function UpdatePasswordComponent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const settle = (s: Status) => {
      if (!cancelled) setStatus(s);
    };
    const tokenHash = searchParams.get("token_hash");
    if (tokenHash && searchParams.get("type") === "recovery") {
      supabase.auth
        .verifyOtp({ token_hash: tokenHash, type: "recovery" })
        .then(({ error }) => settle(error ? "invalid" : "ready"))
        .catch(() => settle("invalid"));
    } else {
      // A `?code=` is swapped by the client as it starts; give that a moment,
      // then the session either exists or the link didn't work. Started over
      // on every run (StrictMode runs this twice in development), so a
      // cancelled first run can't leave the page checking forever.
      const timer = setTimeout(() => {
        supabase.auth
          .getSession()
          .then(({ data: { session } }) => settle(session ? "ready" : "invalid"))
          .catch(() => settle("invalid"));
      }, 300);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Your password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setError(authMessage(error));
        return;
      }
      // Already signed in by the link, so straight in — not to a sign-in page
      // that would only send a signed-in person onward anyway.
      toast.success("Password changed.");
      router.replace("/app");
    } catch {
      setError(authMessage({ name: "AuthRetryableFetchError", status: 0 }));
    } finally {
      setSubmitting(false);
    }
  };

  // The page it's about to be, with its heading saying what's happening
  // meanwhile: one field and a button, so nothing moves when the link checks out.
  if (status === "checking") {
    return (
      <AuthShell
        title="Checking your link."
        lead={
          <span role="status" aria-live="polite" className="inline-flex items-center gap-2">
            <LoaderCircle className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
            It only takes a moment.
          </span>
        }
      >
        <AuthFormSkeleton fields={1} footer={false} />
      </AuthShell>
    );
  }

  if (status === "invalid") {
    return (
      <AuthShell
        title="That link didn't work."
        lead="Reset links run out after a while, work once, and only in the browser you asked from. Ask for a new one and open it on this device."
      >
        <AuthFoot
          other={
            <>
              Remembered it?
              <Link href="/login" className={authLink}>
                Sign in
              </Link>
            </>
          }
        >
          <Link href="/forgot-password" className={authPrimary}>
            Send me a new link
          </Link>
        </AuthFoot>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password." lead="You'll stay signed in on this device once it's set.">
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-3.5" noValidate>
        <div>
          <label htmlFor="new-password" className={authLabel}>
            New password
          </label>
          <PasswordField
            id="new-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={MIN_PASSWORD_LENGTH}
            disabled={submitting}
            aria-describedby="new-password-help"
          />
          <p id="new-password-help" className="mt-1.5 text-sm text-ink-400">
            At least {MIN_PASSWORD_LENGTH} characters. A short phrase works well.
          </p>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <AuthFoot>
          <button type="submit" disabled={submitting} aria-busy={submitting || undefined} className={authPrimary}>
            {submitting && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {submitting ? "Saving…" : "Save new password"}
          </button>
        </AuthFoot>
      </form>
    </AuthShell>
  );
}
