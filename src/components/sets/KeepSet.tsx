"use client";

import { Check, LoaderCircle, Target } from "lucide-react";
import { useKeptSet } from "@components/sets/useKeptSet";
import type { SetRef } from "@/lib/people/sets";

/**
 * Keep as a set (docs/IDEAS_2026-10.md §2.1): a list, or a person's work in
 * one role, chosen to work through — its progress then shows where it lives
 * and on your profile. One tap on, one tap off, with Undo.
 */
export default function KeepSet({
  setRef,
  name,
  imageUrl,
  label = "Keep as a set",
  lead = false,
  className = "",
}: {
  setRef: SetRef;
  name: string;
  imageUrl: string | null;
  label?: string;
  /** The one thing to do where it stands (a person's set): the green button until it's kept. */
  lead?: boolean;
  className?: string;
}) {
  const { signedIn, kept, busy, toggle } = useKeptSet(setRef, name, imageUrl);
  if (!signedIn) return null;
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={kept}
      className={`inline-flex items-center gap-2 rounded-full text-sm transition-colors disabled:opacity-60 ${lead ? "h-11.5 px-5 font-semibold" : "h-10 px-4 font-medium"} ${className} ${
        kept ? "bg-inverse text-ink-900 hover:bg-inverse-2" : lead ? "bg-action text-on-action hover:bg-action-hover" : "text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover"
      }`}
    >
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : kept ? <Check className="size-4" aria-hidden /> : <Target className="size-4" aria-hidden />}
      {kept ? "One of your sets" : label}
    </button>
  );
}
