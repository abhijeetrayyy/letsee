"use client";

import Link from "next/link";
import React, { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { AuthFoot, Notice, authInput, authLabel, authLink, authPrimary } from "@components/auth/AuthShell";
import PasswordField from "@components/auth/PasswordField";

type LoginFormProps = {
  email: string;
  onEmailChange: (email: string) => void;
  onLogin: (email: string, password: string) => Promise<void>;
  loading: boolean;
  error: string;
  info?: string;
  /** Under the messages: a way to act on them (send the confirmation link again). */
  extra?: React.ReactNode;
  signUpHref: string;
};

export default function LoginForm({ email, onEmailChange, onLogin, loading, error, info, extra, signUpHref }: LoginFormProps) {
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState("");

  const canSubmit = Boolean(email.trim() && password && !loading);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMissing("");
    if (loading) return;
    if (!canSubmit) {
      setMissing(email.trim() ? "Type your password to sign in." : "Type your email and password to sign in.");
      return;
    }
    await onLogin(email.trim(), password);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-3.5" noValidate>
      <div>
        <label htmlFor="login-email" className={authLabel}>
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          required
          disabled={loading}
          className={authInput}
          placeholder="you@example.com"
        />
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="login-password" className="text-sm font-semibold text-ink-0">
            Password
          </label>
          <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-sm font-medium text-accent transition-colors hover:text-accent-soft">
            Forgot password?
          </Link>
        </div>
        <PasswordField id="login-password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={loading} />
      </div>

      {info && <Notice tone="info">{info}</Notice>}
      {(missing || error) && <Notice tone="error">{missing || error}</Notice>}
      {extra}

      <AuthFoot
        other={
          <>
            New to letsee?
            <Link href={signUpHref} className={authLink}>
              Create an account
            </Link>
          </>
        }
      >
        <button type="submit" disabled={loading} aria-busy={loading || undefined} className={authPrimary}>
          {loading && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </AuthFoot>
    </form>
  );
}
