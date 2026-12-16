"use client";

import { UserPlus } from "lucide-react";
import Link from "@components/ui/AppLink";

/**
 * The People tab's switch (boards People, PeoplePhone): **Rooms** — the
 * people you have, requests first — and **Activity**, what everyone's been
 * logging. Finding someone new is a door beside it, not a third tab.
 */
export default function PeopleNav({ current }: { current: "yours" | "find" | "activity" }) {
  const item = (on: boolean) =>
    `inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors sm:flex-none ${
      on ? "bg-inverse text-ink-900" : "text-ink-300 hover:text-ink-0"
    }`;
  return (
    <nav aria-label="People" className="mb-8 flex items-center gap-3">
      <div className="flex flex-1 gap-1 rounded-full p-1 ring-1 ring-inset ring-line-strong sm:flex-none">
        <Link href="/app/people" prefetch aria-current={current === "yours" ? "page" : undefined} className={item(current === "yours")}>
          Rooms
        </Link>
        <Link href="/app/people/activity" prefetch aria-current={current === "activity" ? "page" : undefined} className={item(current === "activity")}>
          Activity
        </Link>
      </div>
      <Link
        href="/app/people/find"
        aria-current={current === "find" ? "page" : undefined}
        className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors ${
          current === "find" ? "bg-inverse text-ink-900" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
        }`}
      >
        <UserPlus className="size-4" aria-hidden />
        <span className="hidden sm:inline">Find people</span>
        <span className="sr-only sm:hidden">Find people</span>
      </Link>
    </nav>
  );
}
