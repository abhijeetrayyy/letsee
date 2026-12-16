"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * "Not me" on an "I was there" request: set aside on this device, with Undo.
 * The person who named you isn't told, and nothing is written — the request
 * would lapse from People after thirty days anyway, and the viewing is
 * theirs to edit, not yours. Read by People and by the room alike.
 */
const KEY = "letsee:not-me";
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as string[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: string[]) {
  cache = next.slice(0, 200);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const EMPTY: string[] = [];

export const wasThereKey = (viewingId: number) => `was-there:${viewingId}`;

export function notMe(viewingId: number) {
  const k = wasThereKey(viewingId);
  write([k, ...read().filter((x) => x !== k)]);
}

export function undoNotMe(viewingId: number) {
  const k = wasThereKey(viewingId);
  write(read().filter((x) => x !== k));
}

/** The requests you said "Not me" to, live across the page. */
export function useNotMe(): Set<string> {
  const list = useSyncExternalStore(subscribe, read, () => EMPTY);
  return useMemo(() => new Set(list), [list]);
}
