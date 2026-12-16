import React from "react";

type SkeletonCardProps = {
  variant?: "poster" | "wide" | "avatar";
  className?: string;
};

/**
 * A card on its way, in the shape it will arrive in: static `bg-hover` blocks
 * with the real radii (a poster's `rounded-media`, a face's circle), so the
 * card fills in where the eye already is. Nothing pulses (SYSTEM.md §5, §8).
 */
export default function SkeletonCard({ variant = "poster", className = "" }: SkeletonCardProps) {
  const base = "bg-hover";

  if (variant === "poster") {
    // ds/TitleCard: the poster, then a title line and a meta line under it.
    return (
      <div aria-hidden className={`flex flex-col gap-2 ${className}`}>
        <div className={`${base} aspect-2/3 w-full rounded-media`} />
        <div className="space-y-1.5">
          <div className={`${base} h-3.5 w-3/4 rounded-sm`} />
          <div className={`${base} h-3 w-1/2 rounded-sm`} />
        </div>
      </div>
    );
  }

  if (variant === "wide") {
    return (
      <div aria-hidden className={`flex gap-4 ${className}`}>
        <div className={`${base} h-36 w-24 shrink-0 rounded-media`} />
        <div className="flex-1 space-y-3 py-1">
          <div className={`${base} h-5 w-2/3 rounded-sm`} />
          <div className={`${base} h-4 w-full rounded-sm`} />
          <div className={`${base} h-4 w-1/2 rounded-sm`} />
        </div>
      </div>
    );
  }

  if (variant === "avatar") {
    return (
      <div aria-hidden className={`flex items-center gap-3 ${className}`}>
        <div className={`${base} size-10 shrink-0 rounded-full`} />
        <div className="space-y-2">
          <div className={`${base} h-4 w-24 rounded-sm`} />
          <div className={`${base} h-3 w-16 rounded-sm`} />
        </div>
      </div>
    );
  }

  return <div aria-hidden className={`${base} h-48 w-full rounded-card ${className}`} />;
}
