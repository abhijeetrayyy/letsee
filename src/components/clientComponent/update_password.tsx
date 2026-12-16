"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { supabase } from "@/utils/supabase/client";
import AuthShell, { AuthFormSkeleton, Notice, authInput, authLink, authPrimary } from "@components/auth/AuthShell";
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
  const [showPassword, setShowPassword] = useState(false);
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
        title="Checking your link"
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
        title="That link didn't work"
        lead="Reset links run out after a while, work once, and only in the browser you asked from. Ask for a new one and open it on this device."
      >
        <Link href="/forgot-password" className={authPrimary}>
          Send me a new link
        </Link>
        <p className="mt-8 border-t border-line pt-6 text-center text-sm text-ink-400">
          Remembered it?{" "}
          <Link href="/login" className={authLink}>
            Sign in
          </Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" lead="You'll stay signed in on this device once it's set.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        <div>
          <label htmlFor="new-password" className="mb-2 block text-sm font-medium text-ink-300">
            New password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={MIN_PASSWORD_LENGTH}
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              disabled={submitting}
              className={`${authInput} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-0.5 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-500 transition-colors hover:text-ink-0"
            >
              {showPassword ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
            </button>
          </div>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <button type="submit" disabled={submitting || !password} aria-busy={submitting || undefined} className={authPrimary}>
          {submitting && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
          {submitting ? "Saving…" : "Save new password"}
        </button>
      </form>
    </AuthShell>
  );
}
