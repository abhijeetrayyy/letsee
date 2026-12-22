"use client";

import { useEffect, useId, useInsertionEffect, useRef } from "react";
import { lockScroll } from "@/lib/ui/scrollLock";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";

/**
 * A sheet: from the bottom on a phone, a centred panel on wider screens
 * (docs/design/SYSTEM.md §8, Input and gates).
 *
 * Closes on the close button, Escape, a tap on the scrim, and the browser's
 * Back on phones is left to the caller's routing. Focus moves into the sheet
 * when it opens and returns to whatever opened it when it closes. The page
 * behind does not scroll while it is open.
 */
/**
 * Open sheets, newest last. A sheet opened from inside another (Log it → Add
 * details) sits on top; Escape closes only that one, and when it closes focus
 * goes back to the sheet beneath if what opened it is gone (a toast's button).
 */
const openSheets: HTMLElement[] = [];

export default function Sheet({
  open,
  onClose,
  title,
  description,
  back,
  lead,
  dark = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** A step inside a flow (Log it → its details): a back arrow before the title. */
  back?: { label: string; onClick: () => void };
  /** What the sheet is about, before its title: a poster (MarkSheet, PassSheet boards). */
  lead?: React.ReactNode;
  /** A sheet that is a scene rather than a form: the printed stub (StubReveal board). */
  dark?: boolean;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  const descId = useId();

  // The latest onClose, read at the moment of closing. Callers pass inline
  // functions; with onClose in the effect's dependencies, every re-render of
  // the caller re-ran it — re-locking the scroll and moving focus back to the
  // panel, out of whatever field someone was typing in.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  // What opened the sheet, read before anything inside it can take focus: a
  // field with autoFocus focuses during the commit, ahead of the effect below,
  // and the sheet then "returned" focus to its own vanished field on close.
  useInsertionEffect(() => {
    if (open) opener.current = document.activeElement;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const self = panel.current;
    // Counted, so a sheet over a sheet can close in either order (lib/ui/scrollLock).
    const unlock = lockScroll();
    if (self) openSheets.push(self);
    self?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openSheets[openSheets.length - 1] === self) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const at = self ? openSheets.indexOf(self) : -1;
      if (at >= 0) openSheets.splice(at, 1);
      unlock();
      const returnTo = opener.current as HTMLElement | null;
      if (returnTo?.isConnected) returnTo.focus?.();
      else openSheets[openSheets.length - 1]?.focus();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 animate-scrim-in bg-page/70" tabIndex={-1} />
      <div
        ref={panel}
        role="dialog"
        data-theme={dark ? "dark" : undefined}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className="relative max-h-[92dvh] w-full max-w-sheet animate-sheet-in overflow-y-auto overscroll-contain rounded-t-sheet border border-line-strong bg-overlay px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl focus:outline-none sm:rounded-sheet sm:pb-6"
      >
        <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-input sm:hidden" />
        <div className="mb-4 flex items-start justify-between gap-4">
          {back && (
            <button
              type="button"
              onClick={back.onClick}
              aria-label={back.label}
              className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-400 transition-colors hover:bg-hover hover:text-ink-0"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
          )}
          {lead && <div className="shrink-0">{lead}</div>}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-pretty text-2xl leading-tight text-ink-0">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-sm text-ink-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full bg-page text-ink-0 transition-colors hover:bg-hover"
          >
            <X className="size-4.5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
