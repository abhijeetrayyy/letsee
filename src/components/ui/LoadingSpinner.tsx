"use client";

import React from "react";
import { LoaderCircle } from "lucide-react";

type LoadingSpinnerProps = {
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** The icon sizes (SYSTEM.md §6): 16 inside a button, 20 and 24 beside text. */
const sizeClasses = {
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
};

/**
 * The one busy mark, for a button or a row that is doing something: lucide's
 * circle in the colour of the text around it. A page that is on its way gets
 * its skeleton instead (ui/RouteSkeleton), never this with "Loading…".
 *
 * It used to be a bordered ring with a coloured arc, and callers tinted the
 * arc with `border-t-white` — invisible on the light paper theme. Border
 * classes are dropped so none of them can matter again; anything else in
 * `className` (`shrink-0`, a text colour) still applies.
 */
export function LoadingSpinner({ size = "md", className = "" }: LoadingSpinnerProps) {
  const kept = className
    .split(/\s+/)
    .filter((c) => c && !/^(?:[\w-]+:)*border(?:-|$)/.test(c))
    .join(" ");
  return (
    <span role="status" aria-label="Loading" className={`inline-flex shrink-0 ${kept}`}>
      <LoaderCircle className={`${sizeClasses[size]} animate-spin motion-reduce:animate-none`} aria-hidden />
    </span>
  );
}
