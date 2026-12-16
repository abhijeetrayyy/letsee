"use client";

import { useEffect, useState } from "react";

/**
 * A one-off value from the address, read after mount: `?cast=1` opens the cast
 * sheet, `?season=3` picks a season. The title pages are cached HTML that's
 * the same for everyone, so this can't be read on the server, and
 * `useSearchParams` would opt the whole page out of its static render.
 *
 * `clear` takes the parameter back out of the address (without a navigation),
 * so a reload or a shared link doesn't reopen what was closed.
 */
export function useQueryValue(name: string): { value: string | null; clear: () => void } {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get(name);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable after mount on a cached page
    if (v !== null) setValue(v);
  }, [name]);
  const clear = () => {
    setValue(null);
    const url = new URL(window.location.href);
    if (!url.searchParams.has(name)) return;
    url.searchParams.delete(name);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  };
  return { value, clear };
}
