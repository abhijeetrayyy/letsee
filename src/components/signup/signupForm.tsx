"use client";

import Link from "next/link";
import React, { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { AuthFoot, Notice, authInput, authLabel, authLink, authPrimary } from "@components/auth/AuthShell";
import PasswordField from "@components/auth/PasswordField";

export const MIN_PASSWORD_LENGTH = 6;

type SignupFormProps = {
  onSignup: (email: string, password: string) => Promise<void>;
  loading: boolean;
  error: string;
  initialEmail?: string;
  /** The sign-in link, carrying where you were going. */
  signInHref: string;
};

function getPasswordStrength(password: string): { level: number; label: string; color: string } {
  if (password.length === 0) return { level: 0, label: "", color: "" };
  if (password.length < MIN_PASSWORD_LENGTH) return { level: 1, label: "Too short", color: "bg-danger-fill" };
  if (password.length < 10) return { level: 2, label: "Fair", color: "bg-ink-400" };
  if (/[A-Z]/.test(password) && /[0-9]/.test(password)) return { level: 4, label: "Strong", color: "bg-action" };
  return { level: 3, label: "Good", color: "bg-accent-soft" };
}

/**
 * Two fields and a button. One password field, not two: a second "confirm
 * password" is a field every new person fills before they've seen anything,
 * against a typo the show-password button already catches. The button always
 * works: a missing email or a password that's too short gets a sentence rather
 * than a grey button that says nothing.
 *
 * Your username is the first thing the next page asks (app/welcome): nothing
 * holds a name for an address that hasn't been confirmed.
 */
export default function SignupForm({ onSignup, loading, error, initialEmail = "", signInHref }: SignupFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState("");

  const canSubmit = Boolean(email.trim() && password && !loading);
  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError("");
    if (loading) return;
    if (!canSubmit) {
      setLocalError(email.trim() ? "Choose a password to go with it." : "Type your email to start.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setLocalError(`Your password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    await onSignup(email.trim(), password);
  };

  const displayError = localError || error;

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-3.5" noValidate>
      <div>
        <label htmlFor="signup-email" className={authLabel}>
          Email
        </label>
        <input
          id="signup-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={loading}
          className={authInput}
          placeholder="you@example.com"
        />
      </div>

      <div>
        <label htmlFor="signup-password" className={authLabel}>
          Password
        </label>
        <PasswordField
          id="signup-password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={MIN_PASSWORD_LENGTH}
          disabled={loading}
          aria-describedby="signup-password-help"
        />
        <div id="signup-password-help" className="mt-1.5 min-h-5">
          {password.length === 0 ? (
            <p className="text-sm text-ink-400">At least {MIN_PASSWORD_LENGTH} characters. A short phrase works well.</p>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex flex-1 gap-1" aria-hidden>
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= strength.level ? strength.color : "bg-hover"}`} />
                ))}
              </div>
              <p className={`text-xs ${strength.level <= 1 ? "text-danger" : strength.level === 2 ? "text-ink-300" : "text-accent"}`}>{strength.label}</p>
            </div>
          )}
        </div>
      </div>

      {displayError && <Notice tone="error">{displayError}</Notice>}

      <p className="pb-4 text-sm leading-normal text-ink-500 lg:pb-0">Next, you choose a username. Who can see your diary is yours to set, in Settings.</p>

      <AuthFoot
        other={
          <>
            Already on letsee?
            <Link href={signInHref} className={authLink}>
              Sign in
            </Link>
          </>
        }
      >
        <button type="submit" disabled={loading} aria-busy={loading || undefined} className={authPrimary}>
          {loading && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
          {loading ? "Creating your account…" : "Create account"}
        </button>
      </AuthFoot>
    </form>
  );
}
