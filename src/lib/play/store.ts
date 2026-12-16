import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * A round in progress, kept on the device (`localStorage`), so a reload or a
 * second visit later in the day carries on where you were. Nothing about a
 * round in progress goes to the server; only the finished score does
 * (lib/play/results.ts), and only once.
 *
 * Keys are `play:<game>:<yyyy-mm-dd>[:<room>]`. Rounds older than a fortnight
 * are cleared on the next write: nothing here is kept for its own sake.
 */

const EVENT = "letsee:play-store";
const KEEP_DAYS = 14;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function prune() {
  try {
    const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      const day = key?.startsWith("play:") ? /:(\d{4}-\d{2}-\d{2})(?::|$)/.exec(key)?.[1] : null;
      if (key && day && day < cutoff) window.localStorage.removeItem(key);
    }
  } catch {
    // Private mode or a full disk: the round just won't survive a reload.
  }
}

export function writeStored(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // As above.
  }
  prune();
  window.dispatchEvent(new CustomEvent(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

/**
 * A stored value and its setter. `fallback` must be a stable reference (a
 * module constant): it is what an empty key reads as.
 */
export function useStored<T>(key: string | null, fallback: T): [T, (next: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => (key ? read(key) : null), () => null);
  const value = useMemo(() => {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }, [raw, fallback]);
  const set = useCallback((next: T) => {
    if (key) writeStored(key, next);
  }, [key]);
  return [value, set];
}
