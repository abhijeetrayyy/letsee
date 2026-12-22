"use client";

import { useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { supabase } from "@/utils/supabase/client";
import Avatar from "@components/ui/Avatar";
import Link from "@components/ui/AppLink";
import { Section, Segmented, Toggle, useSaver } from "./Field";

export type PrivacyRow = {
  visibility: "public" | "followers" | "private";
  profile_show_diary: boolean;
  profile_show_ratings: boolean;
  profile_show_public_reviews: boolean;
};

const WHO: { value: PrivacyRow["visibility"]; label: string; help: string }[] = [
  { value: "private", label: "Only you", help: "Nobody else can open your profile or your diary." },
  { value: "followers", label: "Followers", help: "The people you accept. Everyone else sees your name and picture, and can ask to follow you." },
  { value: "public", label: "Everyone", help: "Anyone can open your profile and your diary." },
];

type Blocked = { id: string; username: string | null; avatar_url: string | null };

/** Who you've blocked: your own `user_blocks` rows, readable and removable under RLS. */
async function fetchBlocked(me: string): Promise<Blocked[]> {
  const { data: rows, error } = await supabase.from("user_blocks").select("blocked_id").eq("blocker_id", me);
  if (error) throw error;
  const ids = (rows ?? []).map((r) => r.blocked_id as string);
  if (!ids.length) return [];
  const { data: people } = await supabase.from("users").select("id, username, avatar_url").in("id", ids);
  const byId = new Map((people ?? []).map((p) => [p.id as string, p as Blocked]));
  return ids.map((id) => byId.get(id) ?? { id, username: null, avatar_url: null });
}

/**
 * Privacy: who sees you, what of yours they see, and who you've blocked. Each
 * choice saves the moment it's made. "Show your diary" is back with something
 * behind it: until 133 it only hid a strip on the profile, and now the database
 * answers to it, so it holds on every page and in the API.
 */
export default function PrivacySection({ me, initial, onSaved }: { me: string; initial: PrivacyRow; onSaved: (patch: Partial<PrivacyRow>) => void }) {
  const { state, run } = useSaver();
  const [values, setValues] = useState<PrivacyRow>(initial);

  const save = async (patch: Partial<PrivacyRow>) => {
    // Only what this change touched goes back if it fails: a snapshot of the
    // whole section would also undo another change that saved meanwhile.
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, values[k as keyof PrivacyRow]])) as Partial<PrivacyRow>;
    setValues((cur) => ({ ...cur, ...patch }));
    const ok = await run(async () => {
      const { data, error } = await supabase
        .from("users")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", me)
        .select("id");
      return error || !data?.length ? "That didn't save. Try again." : null;
    });
    if (ok) onSaved(patch);
    else setValues((cur) => ({ ...cur, ...before }));
  };

  const { data: blocked, mutate } = useSWR(["blocked", me], () => fetchBlocked(me), { revalidateOnFocus: false });
  const unblock = async (p: Blocked) => {
    await mutate((cur) => (cur ?? []).filter((x) => x.id !== p.id), { revalidate: false });
    const { error } = await supabase.from("user_blocks").delete().eq("blocker_id", me).eq("blocked_id", p.id);
    if (error) {
      toast.error("That didn't save. Try again.");
      void mutate();
      return;
    }
    toast.success(p.username ? `Unblocked ${p.username}` : "Unblocked");
  };

  return (
    <Section id="privacy" title="Privacy" state={state}>
      <Segmented
        name="profile-visibility"
        label="Who can see your profile and diary"
        help={WHO.find((w) => w.value === values.visibility)?.help}
        value={values.visibility}
        options={WHO}
        onChange={(visibility) => void save({ visibility })}
        disabled={state.kind === "saving"}
      />

      <div className="grid gap-1 border-t border-line pt-4">
        <Toggle
          label="Show your diary"
          help="Off, people see what you've watched, but not when, where, who with or which episodes. Whoever you logged a night with still sees that night, and a year you've shared stays shared."
          on={values.profile_show_diary}
          onChange={(on) => void save({ profile_show_diary: on })}
        />
        <Toggle
          label="Show your stars"
          help="Your ratings on your profile and in your stats. Off, visitors see what you watched but not what you thought of it."
          on={values.profile_show_ratings}
          onChange={(on) => void save({ profile_show_ratings: on })}
        />
        <Toggle
          label="Show your takes"
          help="Words you've chosen to share, on your profile and on the title's page."
          on={values.profile_show_public_reviews}
          onChange={(on) => void save({ profile_show_public_reviews: on })}
        />
      </div>

      <div className="border-t border-line pt-4">
        <h3 className="text-base font-medium text-ink-0">Blocked</h3>
        {!blocked ? (
          <div className="mt-3 h-10 rounded-control bg-hover" aria-hidden />
        ) : blocked.length === 0 ? (
          <p className="mt-1 text-sm text-ink-500">Nobody. Block someone from the menu on their profile; they won&apos;t be told.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {blocked.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Avatar src={p.avatar_url} name={p.username ?? "?"} size={32} />
                {p.username ? (
                  <Link href={`/app/profile/${encodeURIComponent(p.username)}`} className="min-w-0 flex-1 truncate text-base text-ink-0 hover:underline">
                    {p.username}
                  </Link>
                ) : (
                  <span className="min-w-0 flex-1 text-base text-ink-500">A closed account</span>
                )}
                <button
                  type="button"
                  onClick={() => void unblock(p)}
                  className="h-11 shrink-0 rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input sm:h-9 transition-colors hover:bg-hover hover:text-ink-0"
                >
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
