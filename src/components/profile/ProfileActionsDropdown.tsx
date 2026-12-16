"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Flag, LoaderCircle, MoreHorizontal, ShieldOff } from "lucide-react";
import toast from "react-hot-toast";
import Sheet from "@components/ds/Sheet";

/** The reasons `/api/user/report` accepts, in the words a person would use. */
const REASONS = [
  { value: "spam", label: "Spam", help: "Ads, scams, or the same thing over and over." },
  { value: "harassment", label: "Harassment", help: "Going after you or someone else." },
  { value: "inappropriate", label: "Something inappropriate", help: "A picture, name or words that shouldn't be here." },
  { value: "fake", label: "A fake account", help: "Pretending to be someone they're not." },
  { value: "other", label: "Something else", help: "Anything that doesn't fit above." },
] as const;

type Reason = (typeof REASONS)[number]["value"];

/** What failed, plainly, and what to do about it. */
function saidFor(status: number | null, doing: "block" | "report"): string {
  if (status === 401) return "You're signed out. Sign in again, then try it.";
  if (status === 429) return "That's a lot at once. Wait a moment and try again.";
  if (status === null) return "That didn't reach us. Check your connection and try again.";
  return doing === "block" ? "The block didn't go through. Try again." : "The report didn't go through. Try again.";
}

/**
 * Block and report, one tap away on someone else's profile (RETHINK.md §8,
 * People: keep). A small menu; each choice opens a sheet that says what will
 * happen before it does. Blocking is mutual (migrations 042 and 081): neither
 * of you can see the other's films, follow or message, and any follow between
 * you ends. Nobody is told. It's undone in Settings, under Privacy.
 */
export default function ProfileActionsDropdown({
  profileId,
  currentUserId,
  username,
}: {
  profileId: string;
  currentUserId: string | null;
  /** Their name, for the sheets' wording. Read from the address (/app/profile/<username>) when not given. */
  username?: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<"block" | "report" | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!currentUserId || currentUserId === profileId) return null;

  const name = username ?? nameFromPath(path);
  const who = name ? `@${name}` : "this person";
  const Who = name ? `@${name}` : "This person";

  const openSheet = (which: "block" | "report") => {
    // The menu is about to go; hold focus on its button so the sheet hands it back there.
    trigger.current?.focus();
    setOpen(false);
    setError(null);
    setReason(null);
    setSheet(which);
  };
  const close = () => {
    if (busy) return;
    setSheet(null);
    setError(null);
  };

  const send = async (url: string, body: Record<string, string>, doing: "block" | "report"): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) {
        setError(saidFor(r.status, doing));
        return false;
      }
      return true;
    } catch {
      setError(saidFor(null, doing));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    if (busy) return;
    if (await send("/api/user/block", { profileId }, "block")) {
      setSheet(null);
      toast.success(`Blocked ${who}`);
    }
  };
  const report = async () => {
    if (busy || !reason) return;
    if (await send("/api/user/report", { profileId, reason }, "report")) {
      setSheet(null);
      toast.success("Reported. Thanks for telling us.");
    }
  };

  const item = "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm text-ink-200 transition-colors hover:bg-hover hover:text-ink-0";

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More: block or report"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex size-11 items-center justify-center rounded-full text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0"
      >
        <MoreHorizontal className="size-5" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-48 rounded-card border border-line-strong bg-overlay p-1.5 shadow-lg">
          <button type="button" role="menuitem" onClick={() => openSheet("block")} className={item}>
            <ShieldOff className="size-4 text-danger" aria-hidden />
            Block
          </button>
          <button type="button" role="menuitem" onClick={() => openSheet("report")} className={item}>
            <Flag className="size-4" aria-hidden />
            Report
          </button>
        </div>
      )}

      <Sheet open={sheet === "block"} onClose={close} title={`Block ${who}?`}>
        <div className="grid gap-5">
          <ul className="grid list-disc gap-1.5 pl-5 text-base text-ink-300 marker:text-ink-500">
            <li>{Who} won&apos;t be able to see your films, ratings or diary, or follow or message you. You won&apos;t see theirs either.</li>
            <li>If either of you follows the other, that ends, along with any request to follow.</li>
            <li>They won&apos;t be told. You can unblock them in Settings, under Privacy.</li>
          </ul>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={close} className="btn-ghost min-h-11">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void block()}
              disabled={busy}
              aria-busy={busy || undefined}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-danger ring-1 ring-inset ring-line-input transition-colors hover:bg-hover disabled:opacity-60"
            >
              {busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <ShieldOff className="size-4" aria-hidden />}
              Block {who}
            </button>
          </div>
        </div>
      </Sheet>

      <Sheet open={sheet === "report"} onClose={close} title={`Report ${who}`} description="What's wrong? They won't be told you reported them.">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void report();
          }}
        >
          <fieldset className="grid gap-2">
            <legend className="sr-only">Reason</legend>
            {REASONS.map((r) => {
              const on = reason === r.value;
              return (
                <label
                  key={r.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-control px-3.5 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                    on ? "bg-raised-2 ring-2 ring-inset ring-ink-0" : "ring-1 ring-inset ring-line-input hover:bg-hover"
                  }`}
                >
                  <input type="radio" name="report-reason" value={r.value} checked={on} onChange={() => setReason(r.value)} className="mt-1 size-4 shrink-0 accent-accent" />
                  <span>
                    <span className="block text-base text-ink-0">{r.label}</span>
                    <span className="block text-sm text-ink-500">{r.help}</span>
                  </span>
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
            <button type="button" onClick={close} className="btn-ghost min-h-11">
              Cancel
            </button>
            <button type="submit" disabled={busy || !reason} aria-busy={busy || undefined} className="btn-primary h-12 disabled:opacity-60">
              {busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Flag className="size-4" aria-hidden />}
              Report
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}

/** The profile's address is its username: /app/profile/<username>/… */
function nameFromPath(path: string | null): string | null {
  const segment = path?.match(/^\/app\/profile\/([^/]+)/)?.[1];
  if (!segment) return null;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
