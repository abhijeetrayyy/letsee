"use client";

import { useState } from "react";

type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<AvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 64,
  xl: 128,
};

function initialsOf(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type AvatarProps = {
  /** Image URL, if any. Falsy, empty, or a URL that fails to load all fall back to initials. */
  src?: string | null;
  /** Username or display name — used for initials and the fallback color. */
  name: string;
  size?: AvatarSize | number;
  className?: string;
};

/**
 * Single shared avatar renderer — a person's face. Never shows a broken-image
 * icon: a missing or failing `src` falls back to their initials on a quiet
 * graphite disc with a hairline ring.
 *
 * No colour per person. The first redesign pass tried one; on a screen people
 * open every night it read as a toy. Faces carry identity better than any
 * colour (docs/design/SYSTEM.md §1.4), so the fallback is deliberately plain
 * and the product asks for a photo instead.
 */
export default function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const px = typeof size === "number" ? size : SIZE_PX[size];
  const trimmedSrc = src?.trim();
  const showImage = !!trimmedSrc && !failed;

  // The initials are always there and the picture lies over them, so a slow or
  // broken address is a face with initials, never an empty disc: a picture
  // that fails before the page wakes up never tells React it failed. A span,
  // not a div: faces sit inside sentences, and a <p> can't hold a block.
  return (
    <span
      role="img"
      aria-label={name}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-hover align-middle font-semibold text-ink-0 ring-1 ring-line-strong ${className}`}
      style={{
        width: px,
        height: px,
        fontSize: Math.max(10, Math.round(px * (px < 28 ? 0.46 : 0.38))),
      }}
    >
      {/* Two letters don't fit a small face, and overlap into noise in a group. */}
      <span aria-hidden>{px < 28 ? initialsOf(name).slice(0, 1) : initialsOf(name)}</span>
      {showImage && (
        // People paste any address as their picture: it isn't told which page was open.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={trimmedSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  );
}
