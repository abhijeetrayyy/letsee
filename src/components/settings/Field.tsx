"use client";

import { useCallback, useRef, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";

/**
 * The pieces every settings section is made of (PAGES.md §7: "sections, each
 * saving as it changes"). There is no Save button anywhere on the page: a field
 * saves when you leave it, a choice when you make it, and the section says so
 * beside its heading — quietly, and to a screen reader through a live region.
 */
export type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

export function useSaver() {
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useCallback(async (write: () => Promise<string | null>): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    setState({ kind: "saving" });
    const error = await write().catch((e: unknown) => (e instanceof Error ? e.message : "That didn't save."));
    if (error) {
      setState({ kind: "error", message: error });
      return false;
    }
    setState({ kind: "saved" });
    timer.current = setTimeout(() => setState({ kind: "idle" }), 2500);
    return true;
  }, []);
  return { state, run };
}

/**
 * One group on the page (board SettingsPhone): its name in the serif, what it
 * is about in one line, and what's in it on white cards. `plain` leaves the
 * cards to the caller, for a group that has more than one or whose rows run
 * edge to edge.
 */
export function Section({ id, title, hint, state, plain = false, children }: { id: string; title: string; hint?: string; state?: SaveState; plain?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-24 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id={`${id}-title`} className="text-2xl leading-tight text-ink-0">
          {title}
        </h2>
        {state && <Status state={state} />}
      </div>
      {hint && <p className="text-pretty px-1 text-sm leading-relaxed text-ink-500">{hint}</p>}
      {plain ? children : <Card className="grid gap-4 p-4 sm:p-5">{children}</Card>}
    </section>
  );
}

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`overflow-hidden rounded-card border border-line bg-raised ${className}`}>{children}</div>;
}

/** The rows of a card that run edge to edge, ruled between. */
export const rows = "divide-y divide-line";
export const rowClass = "flex min-h-15 items-center gap-3.5 px-4 py-2.5 text-left transition-colors sm:px-5";

/**
 * A few choices in one track, one of them on (board SettingsPhone). Native
 * radios underneath: the legend names the group and the arrow keys move
 * between them, as in any form.
 */
export function Segmented<T extends string>({
  name,
  label,
  help,
  value,
  options,
  onChange,
  disabled,
}: {
  name: string;
  label: string;
  /** What the choice that's on means. */
  help?: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="text-base font-medium text-ink-0">{label}</legend>
      {help && (
        <p className="mt-0.5 text-sm leading-snug text-ink-500" aria-live="polite">
          {help}
        </p>
      )}
      <div className="mt-3 grid auto-cols-fr grid-flow-col gap-1 rounded-card bg-hover p-1">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label
              key={o.value}
              className={`relative flex h-11 cursor-pointer items-center justify-center rounded-control px-1.5 text-center text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                on ? "bg-raised font-semibold text-ink-0 shadow-sm" : "font-medium text-ink-400 hover:text-ink-0"
              }`}
            >
              <input type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Status({ state }: { state: SaveState }) {
  return (
    <span role="status" aria-live="polite" className="flex shrink-0 items-center gap-1.5 text-xs">
      {state.kind === "saving" && (
        <>
          <LoaderCircle className="size-3.5 animate-spin text-ink-500" aria-hidden />
          <span className="text-ink-500">Saving…</span>
        </>
      )}
      {state.kind === "saved" && (
        <>
          <Check className="size-3.5 text-accent" aria-hidden />
          <span className="text-ink-400">Saved</span>
        </>
      )}
      {state.kind === "error" && <span className="text-danger">{state.message}</span>}
    </span>
  );
}

export const inputClass =
  "w-full rounded-control bg-page px-3.5 py-2.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus aria-invalid:ring-danger";

/** A label above its control, with an optional line of help under it. */
export function Labeled({ id, label, help, error = false, children }: { id: string; label: string; help?: React.ReactNode; error?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-200">
        {label}
      </label>
      {children}
      {help && (
        <p id={`${id}-help`} className={`mt-1.5 text-xs ${error ? "text-danger" : "text-ink-500"}`}>
          {help}
        </p>
      )}
    </div>
  );
}

/** An on/off row: the whole row is the switch. */
export function Toggle({ label, name, help, on, onChange, disabled }: { label: string; /** What the switch is called, when its label says how it stands. */ name?: string; help: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={name}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="-mx-2 flex items-start gap-4 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-hover disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-ink-0">{label}</span>
        <span className="mt-0.5 block text-sm leading-snug text-ink-500">{help}</span>
      </span>
      <span aria-hidden className={`mt-1 flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "bg-action" : "bg-active ring-1 ring-inset ring-line-input"}`}>
        <span className={`size-5 rounded-full bg-raised shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}
