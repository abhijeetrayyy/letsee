"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { lockScroll } from "@/lib/ui/scrollLock";
import { createPortal } from "react-dom";
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { useMounted } from "@/hooks/useMounted";

export type LightboxImage = {
  /** Full-size source. */
  src: string;
  alt?: string;
};

type LightboxProps = {
  images: LightboxImage[];
  /** Index to open at; null closes the lightbox. */
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
};

/** A round control over the picture: on the dark palette, a solid disc with a hairline. */
const CONTROL =
  "flex items-center justify-center rounded-full bg-overlay text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover";

/**
 * Full-screen image viewer with keyboard nav and click-to-zoom.
 *
 * Zoom is a simple 1x/2x toggle with drag-to-pan rather than pinch handling —
 * it covers "let me actually look at this" without pulling in a gesture
 * library, and double-tap maps to the same toggle on touch.
 *
 * Always on the dark palette (`data-theme="dark"`): it is portalled to <body>,
 * outside whatever dark band opened it, and on the light palette its controls
 * were near-black on the black behind the picture. Close takes focus when it
 * opens, Tab stays inside, and focus goes back to the thumbnail afterwards.
 */
export default function Lightbox({ images, index, onClose, onIndexChange }: LightboxProps) {
  const mounted = useMounted();
  const [zoomed, setZoomed] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ x: number; y: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const isOpen = index !== null && index >= 0 && index < images.length;

  // Reset zoom whenever the visible image changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets zoom and pan when the visible image changes
    setZoomed(false);
    setOffset({ x: 0, y: 0 });
  }, [index]);

  const go = useCallback(
    (delta: number) => {
      if (index === null) return;
      const next = (index + delta + images.length) % images.length;
      onIndexChange(next);
    },
    [index, images.length, onIndexChange],
  );

  // The latest handlers, read when a key is pressed. Callers pass inline
  // functions, so with them in the effect below every render re-ran it, and
  // moving focus there would have pulled it back to Close on every Next.
  const latest = useRef({ onClose, go });
  useEffect(() => {
    latest.current = { onClose, go };
  });

  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") latest.current.onClose();
      if (e.key === "ArrowRight") latest.current.go(1);
      if (e.key === "ArrowLeft") latest.current.go(-1);
    };
    window.addEventListener("keydown", onKey);
    const unlock = lockScroll();
    // After the portal has rendered.
    const frame = requestAnimationFrame(() => closeButton.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      unlock();
      if (opener?.isConnected) opener.focus?.();
    };
  }, [isOpen]);

  if (!mounted || !isOpen) return null;

  const current = images[index];

  /** Focus guards: tabbing off either end comes back in at the other. */
  const wrapTo = (end: "first" | "last") => () => {
    const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>("button");
    if (!buttons?.length) return;
    (end === "first" ? buttons[0] : buttons[buttons.length - 1]).focus();
  };

  const content = (
    <div
      ref={dialog}
      data-theme="dark"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-page/95"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
    >
      <span tabIndex={0} aria-hidden onFocus={wrapTo("last")} />

      {/* Controls */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
            setOffset({ x: 0, y: 0 });
          }}
          className={`${CONTROL} size-11`}
          aria-label={zoomed ? "Zoom out" : "Zoom in"}
        >
          {zoomed ? <ZoomOut className="size-5" aria-hidden /> : <ZoomIn className="size-5" aria-hidden />}
        </button>
        <button
          ref={closeButton}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={`${CONTROL} size-11`}
          aria-label="Close"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
            className={`${CONTROL} absolute left-2 z-10 size-11 sm:left-4`}
            aria-label="Previous image"
          >
            <ChevronLeft className="size-6" aria-hidden />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
            className={`${CONTROL} absolute right-2 z-10 size-11 sm:right-4`}
            aria-label="Next image"
          >
            <ChevronRight className="size-6" aria-hidden />
          </button>
        </>
      )}

      {/* Image */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current.src}
        alt={current.alt ?? ""}
        draggable={false}
        onClick={(e) => {
          e.stopPropagation();
          setZoomed((z) => !z);
          setOffset({ x: 0, y: 0 });
        }}
        onMouseDown={(e) => {
          if (!zoomed) return;
          e.preventDefault();
          setDragging({ x: e.clientX - offset.x, y: e.clientY - offset.y });
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setOffset({ x: e.clientX - dragging.x, y: e.clientY - dragging.y });
        }}
        onMouseUp={() => setDragging(null)}
        onMouseLeave={() => setDragging(null)}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoomed ? 2 : 1})`,
          cursor: zoomed ? (dragging ? "grabbing" : "grab") : "zoom-in",
        }}
        className="max-h-[88vh] max-w-full select-none rounded-media object-contain transition-transform duration-200"
      />

      {images.length > 1 && (
        <p aria-live="polite" className="absolute bottom-4 font-mono text-xs tabular-nums text-ink-400">
          {index + 1} of {images.length}
        </p>
      )}

      <span tabIndex={0} aria-hidden onFocus={wrapTo("first")} />
    </div>
  );

  return createPortal(content, document.body);
}
