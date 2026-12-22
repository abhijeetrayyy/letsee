"use client";

/** On or off, as the boards draw it (LogSearch, MarkSheet): green with the knob at the right when it's on. */
export default function Switch({ on, onChange, labelledBy }: { on: boolean; onChange: () => void; labelledBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      onClick={onChange}
      className="grid h-12 w-16 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span aria-hidden className={`flex h-8 w-13 items-center rounded-full p-0.75 transition-colors ${on ? "justify-end bg-action" : "justify-start bg-line-strong"}`}>
        <span className="size-6.5 rounded-full bg-raised shadow-sm" />
      </span>
    </button>
  );
}
