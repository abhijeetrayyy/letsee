"use client";

import { useState } from "react";
import { authInput } from "@components/auth/AuthShell";

/** A password's box with Show and Hide in it (board SignUp): the way to check a typo without typing it twice. */
export default function PasswordField({ className = "", ...input }: Omit<React.ComponentProps<"input">, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...input} type={shown ? "text" : "password"} className={`${authInput} pr-20 ${className}`} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-controls={input.id}
        aria-pressed={shown}
        aria-label={shown ? "Hide password" : "Show password"}
        className="absolute right-0.5 top-1/2 inline-flex h-11 min-w-16 -translate-y-1/2 items-center justify-center rounded-control px-3 text-sm font-semibold text-ink-0 transition-colors hover:text-accent"
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}
