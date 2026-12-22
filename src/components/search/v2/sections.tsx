"use client";

import { useInView } from "@/hooks/useInView";

/** A row that runs off a phone's edge and becomes a grid on anything wider. Add the columns beside it. */
export const scroller = "no-scrollbar -mx-gutter flex snap-x scroll-px-gutter gap-3 overflow-x-auto px-gutter pb-1 sm:mx-0 sm:grid sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0";

/** A section of Find: its heading, a line under it, and one link opposite. */
export function SectionHead({ id, title, children, action }: { id: string; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 md:mb-6">
      <div>
        <h2 id={id} className="text-2xl leading-tight text-ink-0 md:text-4xl md:leading-tight">
          {title}
        </h2>
        {children && <p className="mt-1 text-sm text-ink-400 md:mt-1.5 md:text-base">{children}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Below the fold, a section asks for nothing until it is scrolled near
 * (hooks/useInView): most visits to Find are one search, and leave.
 */
export function Later({ height, children }: { /** Roughly what it will take, so the page doesn't jump. */ height: string; children: React.ReactNode }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    // Nothing to show is no section at all, not a gap where one would be.
    <div ref={ref} className="empty:hidden">
      {inView ? children : <div className={height} aria-hidden />}
    </div>
  );
}
