"use client";

import { useRef, useState } from "react";
import { getPosterUrl } from "@/utils/imageUrl";
import type { DeckCard } from "@/lib/rooms/events";

/**
 * The card you swipe (board DecideSwipe): the poster, edge to edge, with its
 * words over the fade, and the next two waiting behind it.
 *
 * It can be dragged: right for yes, left for no. It leans with the finger and
 * says which way it's going; let go past a quarter of its width (or flick it)
 * and it goes, let go sooner and it settles back. The buttons under it do the
 * same without it, and are the only way under reduced motion. Up and down
 * stays the page's own scroll.
 *
 * Give it a `key` per card: a new card starts at rest.
 */
const FLICK = 0.6;

export default function SwipeCard({
  card,
  next,
  label,
  disabled,
  onAnswer,
  children,
}: {
  card: DeckCard;
  /** The cards behind, nearest first. */
  next: DeckCard[];
  label: string;
  disabled: boolean;
  /** Resolves false when the answer didn't save, and the card comes back. */
  onAnswer: (verdict: "in" | "out") => Promise<boolean>;
  children: React.ReactNode;
}) {
  const [x, setX] = useState(0);
  const [held, setHeld] = useState(false);
  const from = useRef<{ x: number; y: number; at: number; id: number; width: number; dragging: boolean } | null>(null);
  const moved = useRef(false);

  const down = (e: React.PointerEvent<HTMLElement>) => {
    moved.current = false;
    if (disabled || !e.isPrimary || e.button !== 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    from.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, id: e.pointerId, width: e.currentTarget.offsetWidth, dragging: false };
  };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const f = from.current;
    if (!f || e.pointerId !== f.id) return;
    const dx = e.clientX - f.x;
    if (!f.dragging) {
      // A drag is sideways first; anything else is a tap or a scroll.
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - f.y)) return;
      f.dragging = true;
      moved.current = true;
      setHeld(true);
      e.currentTarget.setPointerCapture(f.id);
    }
    setX(dx);
  };
  const up = async (e: React.PointerEvent<HTMLElement>, cancelled = false) => {
    const f = from.current;
    from.current = null;
    if (!f?.dragging) return;
    setHeld(false);
    const dx = e.clientX - f.x;
    const speed = dx / Math.max(1, e.timeStamp - f.at);
    const goes = !cancelled && (Math.abs(dx) > f.width / 4 || (Math.abs(dx) > 40 && Math.abs(speed) > FLICK));
    if (!goes) {
      setX(0);
      return;
    }
    setX(Math.sign(dx) * window.innerWidth);
    const saved = onAnswer(dx > 0 ? "in" : "out");
    if (!(await saved)) setX(0);
  };

  const lean = Math.max(-1, Math.min(1, x / 120));
  return (
    <div className="relative mx-auto h-[min(30.5rem,calc(100dvh-21rem))] min-h-80 w-full max-w-80">
      {next[1] && <Behind card={next[1]} className="translate-y-12 scale-90 brightness-50" />}
      {next[0] && <Behind card={next[0]} className="translate-y-6 scale-95 brightness-75" />}
      <article
        aria-label={label}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => void up(e)}
        onPointerCancel={(e) => void up(e, true)}
        // A drag that ends over the title isn't a tap on it.
        onClickCapture={(e) => {
          if (moved.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDragStart={(e) => e.preventDefault()}
        className={`absolute inset-0 touch-pan-y select-none overflow-hidden rounded-2xl bg-raised shadow-2xl ${held ? "cursor-grabbing" : "transition-transform duration-300 ease-out motion-safe:cursor-grab motion-reduce:transition-none"}`}
        style={x ? { transform: `translateX(${x}px) rotate(${lean * 6}deg)` } : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={getPosterUrl(card.poster, "w500")} alt="" decoding="async" draggable={false} className="size-full bg-hover object-cover" />
        <span aria-hidden className="absolute inset-0 bg-linear-to-t from-page via-page/80 via-30% to-transparent to-60%" />
        <span
          aria-hidden
          className={`absolute top-5 rounded-full px-4 py-1.5 text-base font-semibold transition-opacity ${x > 0 ? "left-5 bg-action text-on-action" : "right-5 bg-inverse text-ink-900"}`}
          style={{ opacity: Math.min(1, Math.abs(x) / 90) }}
        >
          {x > 0 ? "Yes" : "No"}
        </span>
        <div className="absolute inset-x-4 bottom-4 flex flex-col gap-2">{children}</div>
      </article>
    </div>
  );
}

function Behind({ card, className }: { card: DeckCard; className: string }) {
  return (
    <span aria-hidden className={`absolute inset-0 overflow-hidden rounded-2xl bg-raised ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getPosterUrl(card.poster, "w342")} alt="" decoding="async" className="size-full object-cover" />
    </span>
  );
}
