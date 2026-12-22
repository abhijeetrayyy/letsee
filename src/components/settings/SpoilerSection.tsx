"use client";

import useSWR from "swr";
import { supabase } from "@/utils/supabase/client";
import { fetchShield, shieldKey } from "@components/tv/useSpoilerShield";
import { Section, Toggle, useSaver } from "./Field";

/**
 * The spoiler shield's one switch (migration 129). Saves the moment it's
 * flipped, like the privacy switches, into the same SWR entry the title pages
 * read, so a series page open in this tab follows at once.
 */
export default function SpoilerSection({ me }: { me: string }) {
  const { state, run } = useSaver();
  const { data: on, mutate } = useSWR(shieldKey(me), () => fetchShield(me), { revalidateOnFocus: false });

  const save = async (next: boolean) => {
    const before = on ?? true;
    await mutate(next, { revalidate: false });
    const ok = await run(async () => {
      const { data, error } = await supabase
        .from("users")
        .update({ spoiler_shield: next, updated_at: new Date().toISOString() })
        .eq("id", me)
        .select("id");
      return error || !data?.length ? "That didn't save. Try again." : null;
    });
    if (!ok) await mutate(before, { revalidate: false });
  };

  return (
    <Section id="spoilers" title="Spoiler shield" state={state}>
      <Toggle
        name="Spoiler shield"
        label={on === false ? "Off: everything shows" : "On: nothing past where you are"}
        help="Hides what's past your place in a series: episode titles, stills and synopses, how many episodes someone is in, your people's notes, and trailers for seasons ahead. You can still lift it on any page."
        on={on ?? true}
        disabled={on === undefined || state.kind === "saving"}
        onChange={(next) => void save(next)}
      />
    </Section>
  );
}
