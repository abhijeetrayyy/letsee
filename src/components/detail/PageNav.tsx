"use client";

import { useEffect, useState } from "react";

/**
 * On this page (Main, Person, Series boards): the sections as one row of links
 * under the hero, the one you're reading in bold with a line under it, and a
 * trailing slot for the series page's shield switch.
 *
 * The links are plain anchors, so they work without the script; the script
 * only moves the line as you scroll. `sticky` keeps the row under the bar
 * while you read, which is what makes the line worth having: a page that sets
 * it also gives its sections room for both bars (`scroll-mt`).
 *
 * Phones have no such row on any board: there the page is one thumb's scroll,
 * and what the slot holds goes to the bar (ds/PhoneBar).
 */
export default function PageNav({ links, trailing, sticky = false }: { links: { id: string; label: string }[]; trailing?: React.ReactNode; sticky?: boolean }) {
  const ids = links.map((l) => l.id).join(" ");
  const [at, setAt] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      // The last section whose top has reached the upper third of the window.
      const line = window.innerHeight / 3;
      // At the very end of the page the last one counts, however short it is;
      // of two side by side, the one named first.
      const end = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let best: { id: string; top: number } | null = null;
      for (const id of ids.split(" ")) {
        const el = id ? document.getElementById(id) : null;
        if (!el || el.getClientRects().length === 0) continue;
        const top = el.getBoundingClientRect().top;
        if ((end || top <= line) && (!best || top > best.top + 8)) best = { id, top };
      }
      setAt(best?.id ?? null);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    soon();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
    };
  }, [ids]);

  if (links.length === 0 && !trailing) return null;
  const current = at ?? links[0]?.id;
  return (
    <nav aria-label="On this page" className={`hidden border-b border-line bg-page md:block ${sticky ? "sticky top-shell-bar z-20" : ""}`}>
      <div className="mx-auto flex max-w-app items-center gap-7 px-gutter">
        <div className="no-scrollbar flex min-w-0 flex-1 gap-7 overflow-x-auto">
          {links.map((l) => {
            const on = l.id === current;
            return (
              <a
                key={l.id}
                href={`#${l.id}`}
                aria-current={on ? "true" : undefined}
                className={`inline-grid h-14 shrink-0 place-items-center border-y-2 border-t-transparent text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-focus ${
                  on ? "border-b-ink-0 font-semibold text-ink-0" : "border-b-transparent text-ink-400 hover:text-ink-0"
                }`}
              >
                <span className="col-start-1 row-start-1">{l.label}</span>
                {/* Holds the bold width, so nothing moves when the line does. */}
                <span aria-hidden className="invisible col-start-1 row-start-1 h-0 overflow-hidden font-semibold">
                  {l.label}
                </span>
              </a>
            );
          })}
        </div>
        {trailing}
      </div>
    </nav>
  );
}
