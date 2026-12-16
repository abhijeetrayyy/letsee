"use client";

import React, { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import Sheet from "@components/ds/Sheet";

type Visibility = "public" | "followers" | "private";

/** The same three the list page offers under "Who can see it" (ListDetail). */
const WHO: { value: Visibility; label: string }[] = [
  { value: "public", label: "Anyone with the link" },
  { value: "followers", label: "People who follow you" },
  { value: "private", label: "Only you and the people you invite" },
];

const field =
  "w-full rounded-control bg-page px-3.5 py-2.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-invalid:ring-danger";

/** What went wrong, in words someone can act on. The route's own messages are for logs. */
function saidFor(status: number): string {
  if (status === 401) return "You're signed out. Sign in again, then make the list.";
  if (status === 429) return "That's a lot at once. Wait a moment and try again.";
  return "That list didn't save. Try again.";
}

/**
 * A new list, in a sheet (docs/design/SYSTEM.md §8). Name, a line about it,
 * who can see it, and Make it. Closes itself once the list exists, so it
 * doesn't look as if nothing happened.
 */
export default function CreateListModal({
  open,
  onClose,
  onSuccess,
  initialName = "",
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** A starting name, from an idea the page offered; give the modal a `key` so it takes a new one. */
  initialName?: string;
}) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameMissing, setNameMissing] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);

  // Straight into the name. A frame late, so the sheet has already noted what
  // opened it (and hands focus back there when it closes).
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => nameInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setNameMissing(true);
      nameInput.current?.focus();
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/user-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          description: description.trim() || undefined,
          visibility,
        }),
        credentials: "include",
      });
      if (!res.ok) {
        setError(saidFor(res.status));
        return;
      }
      setName("");
      setDescription("");
      setVisibility("public");
      onSuccess();
      // Done: close, so it doesn't look as if nothing happened.
      onClose();
    } catch {
      setError("That didn't reach us. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="A new list" description="Films and series you'd put together, for you or for anyone you share it with.">
      <form onSubmit={handleSubmit} noValidate className="grid gap-5">
        <div className="grid gap-1.5">
          <label htmlFor="list-name" className="text-sm font-medium text-ink-0">
            Name
          </label>
          <input
            ref={nameInput}
            id="list-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameMissing) setNameMissing(false);
            }}
            placeholder="Rainy Sunday films"
            aria-invalid={nameMissing || undefined}
            aria-describedby={nameMissing ? "list-name-missing" : undefined}
            className={`${field} min-h-11`}
          />
          {nameMissing && (
            <p id="list-name-missing" className="text-sm text-danger">
              Give it a name first.
            </p>
          )}
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="list-desc" className="text-sm font-medium text-ink-0">
            What it&apos;s for <span className="font-normal text-ink-500">· optional</span>
          </label>
          <textarea
            id="list-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A line so people know what they're looking at"
            rows={2}
            className={`${field} resize-none`}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-0">Who can see it</legend>
          {WHO.map((w) => {
            const on = visibility === w.value;
            return (
              <label
                key={w.value}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3.5 py-2.5 text-base transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                  on ? "bg-raised-2 text-ink-0 ring-2 ring-inset ring-ink-0" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover"
                }`}
              >
                <input
                  type="radio"
                  name="list-visibility"
                  value={w.value}
                  checked={on}
                  onChange={() => setVisibility(w.value)}
                  className="size-4 shrink-0 accent-accent"
                />
                {w.label}
              </label>
            );
          })}
        </fieldset>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost min-h-11">
            Cancel
          </button>
          <button type="submit" disabled={loading} aria-busy={loading || undefined} className="btn-primary h-12 disabled:opacity-60">
            {loading && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            Make the list
          </button>
        </div>
      </form>
    </Sheet>
  );
}
