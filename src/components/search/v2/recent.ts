"use client";

import { useEffect, useState } from "react";

/** What was searched for lately, on this device only. */
const RECENT_KEY = "recent_searches";
export const MAX_RECENT = 8;

export function readRecent(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function writeRecent(terms: string[]) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(terms.slice(0, MAX_RECENT)));
  } catch {
    // Not remembered this time.
  }
}

/** Puts a term first, once. Returns the new list. */
export function addRecent(term: string): string[] {
  const next = [term, ...readRecent().filter((t) => t.toLowerCase() !== term.toLowerCase())].slice(0, MAX_RECENT);
  writeRecent(next);
  return next;
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
