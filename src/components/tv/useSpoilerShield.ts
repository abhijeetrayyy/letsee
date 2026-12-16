"use client";

import { useCallback, useSyncExternalStore } from "react";
import useSWR from "swr";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";

/**
 * The spoiler shield: one setting, on by default, read here by every title and
 * episode surface (docs/design/BUILD_PLAN.md, phase 1).
 *
 * The stored value is `users.spoiler_shield` (migration 129), read from the
 * browser under the users table's self policies — no route, no server work.
 * Signed out, it's on. Until the column exists in production the read errors;
 * that is treated as on, quietly, so this ships ahead of the migration.
 *
 * On top of the stored value sits a per-visit choice: the switch on a series
 * page turns the shield off (or on) for this visit without touching the
 * setting, the way EpisodeSpoilerGate's "Show anyway" reveals one episode.
 * It lives in a module store, so every surface on the page and the next page
 * you open agree until the tab closes. Settings is where the default changes.
 */

let visit: boolean | null = null;
const listeners = new Set<() => void>();
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
function setVisit(on: boolean | null) {
  visit = on;
  listeners.forEach((l) => l());
}

export const shieldKey = (me: string) => ["spoiler-shield", me] as const;

export async function fetchShield(me: string): Promise<boolean> {
  const { data, error } = await supabase.from("users").select("spoiler_shield").eq("id", me).maybeSingle();
  // A missing column (before 129 is applied), a failed read, a missing row:
  // all on. Hiding too much is recoverable in one tap; a spoiler is not.
  if (error || !data) return true;
  return (data as { spoiler_shield?: boolean | null }).spoiler_shield !== false;
}

export function useSpoilerShield(): {
  /** Whether the shield is up right now, on this page. */
  on: boolean;
  /** False until the stored value is known for a signed-in reader. Hold spoilers back until then. */
  ready: boolean;
  /** True when this visit differs from the stored setting. */
  overridden: boolean;
  /** Flip it for this visit only. */
  toggleForVisit: () => void;
} {
  const { user, ready: authReady } = useAuth();
  const me = user?.id ?? null;
  const { data: stored } = useSWR(me ? shieldKey(me) : null, () => fetchShield(me!), { revalidateOnFocus: false });
  const local = useSyncExternalStore(subscribe, () => visit, () => null);
  const base = me ? (stored ?? true) : true;
  const on = local ?? base;
  const ready = authReady && (!me || stored !== undefined);
  const toggleForVisit = useCallback(() => {
    const next = !on;
    setVisit(next === base ? null : next);
  }, [on, base]);
  return { on, ready, overridden: local !== null && local !== base, toggleForVisit };
}
