"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import useSWR from "swr";
import { ChevronRight } from "lucide-react";
import { supabase } from "@/utils/supabase/client";
import { getPosterUrl } from "@/utils/imageUrl";
import Avatar from "@components/ui/Avatar";
import Link from "@components/ui/AppLink";
import { Card, Labeled, Section, inputClass, rowClass, rows, useSaver } from "./Field";
import { cleanUsername, usernameProblem, usernameSaveProblem } from "@/lib/people/username";

export type ProfileRow = {
  username: string;
  tagline: string;
  about: string;
  avatar_url: string;
};

const NAME_MAX = 15;
const LINE_MAX = 80;
const BIO_MAX = 400;

export function cleanName(input: string): string {
  return cleanUsername(input);
}

// One set of rules for a username, here and in welcome (lib/people/username, migration 118).
export function nameProblem(name: string): string | null {
  return usernameProblem(name);
}

/** A picture link is optional; when given it has to be a web address the page can load. */
export function urlProblem(url: string): string | null {
  if (!url) return null;
  if (!/^https:\/\/\S+$/i.test(url)) return "Use a full link starting with https://";
  if (url.length > 500) return "That link is too long.";
  return null;
}

/** "Edit profile" on your profile lands at `#profile`, with the fields already open. */
function useOpenedHere(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("hashchange", onChange);
      return () => window.removeEventListener("hashchange", onChange);
    },
    () => window.location.hash === "#profile",
    () => false,
  );
}

/** Your four, as small posters on their row. */
async function fetchFour(me: string): Promise<(string | null)[]> {
  const { data } = await supabase.from("user_favorite_display").select("image_url, position").eq("user_id", me).order("position", { ascending: true }).limit(4);
  return (data ?? []).map((r) => (r.image_url as string | null) ?? null);
}

/**
 * Profile: how you appear, as the board's card of rows (who you are, your
 * words, your four), with the fields under it once you ask to edit. Each field saves when you leave it, straight to
 * your own `users` row — not through `save_my_profile`, which keeps the old
 * value for anything left empty, so a bio could never be cleared. The name is
 * the one field that waits for a tap, because changing it changes your
 * address and every link to your profile.
 */
export default function ProfileSection({
  me,
  initial,
  onSaved,
  onRenamed,
}: {
  me: string;
  initial: ProfileRow;
  /** Keeps the page's cached copy in step, so coming back shows what was saved. */
  onSaved: (patch: Partial<ProfileRow>) => void;
  onRenamed: (name: string) => void;
}) {
  const { state, run } = useSaver();
  // What the database holds, to tell an edit from a value already saved.
  const [saved, setSaved] = useState<ProfileRow>(initial);
  const [values, setValues] = useState<ProfileRow>(initial);
  const set = (k: keyof ProfileRow, v: string) => setValues((cur) => ({ ...cur, [k]: v }));
  /**
   * A failed field keeps its own error under it until it saves: the section's
   * status is only the latest save, and a later one saving fine would
   * otherwise paper over text that never reached the database.
   */
  const [fieldError, setFieldError] = useState<Partial<Record<keyof ProfileRow, string>>>({});

  const saveField = async (k: Exclude<keyof ProfileRow, "username">) => {
    const value = values[k].trim();
    if (value === saved[k]) return;
    if (k === "avatar_url" && urlProblem(value)) return;
    const ok = await run(async () => {
      // `.select` so an update that matched no row is seen as one.
      const { data, error } = await supabase
        .from("users")
        .update({ [k]: value || null, updated_at: new Date().toISOString() })
        .eq("id", me)
        .select("id");
      return error || !data?.length ? "That didn't save. Try again." : null;
    });
    setFieldError((cur) => ({ ...cur, [k]: ok ? undefined : "This didn't save — leave the field again to retry." }));
    if (ok) {
      setSaved((cur) => ({ ...cur, [k]: value }));
      onSaved({ [k]: value });
    }
  };

  // The name: checked as you type, changed on a tap.
  const [availability, setAvailability] = useState<"unknown" | "checking" | "free" | "taken">("unknown");
  const name = values.username;
  const changed = name !== saved.username;
  const problem = changed ? nameProblem(name) : null;
  useEffect(() => {
    if (!changed || problem) return;
    let stale = false;
    const t = setTimeout(async () => {
      setAvailability("checking");
      const { data, error } = await supabase.from("users").select("id").eq("username", name).maybeSingle();
      if (!stale) setAvailability(error ? "unknown" : data && data.id !== me ? "taken" : "free");
    }, 400);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [name, changed, problem, me]);

  const rename = async () => {
    const ok = await run(async () => {
      const { data, error } = await supabase.from("users").update({ username: name, updated_at: new Date().toISOString() }).eq("id", me).select("id");
      if (error) return usernameSaveProblem(error);
      return !data?.length ? "That didn't save. Try again." : null;
    });
    if (ok) {
      setSaved((cur) => ({ ...cur, username: name }));
      setAvailability("unknown");
      onRenamed(name);
    }
  };

  const nameStatus = !changed
    ? `Your profile is at /app/profile/${saved.username}`
    : problem ?? (availability === "checking" ? "Checking…" : availability === "taken" ? "Taken." : availability === "free" ? "Free — it's yours if you want it." : "");

  const arrived = useOpenedHere();
  const [asked, setAsked] = useState<boolean | null>(null);
  const editing = asked ?? arrived;
  const { data: four } = useSWR(["settings-four", me], () => fetchFour(me), { revalidateOnFocus: false });
  const picture = urlProblem(values.avatar_url) ? "" : values.avatar_url;
  const words = saved.about || saved.tagline;
  const home = saved.username ? `/app/profile/${encodeURIComponent(saved.username)}` : "/app/welcome";

  return (
    <Section id="profile" title="Profile" state={state} plain>
      <Card className={rows}>
        <button type="button" onClick={() => setAsked(!editing)} aria-expanded={editing} aria-controls="profile-fields" className={`${rowClass} w-full py-3.5 hover:bg-hover`}>
          <Avatar src={picture || null} name={saved.username} size={52} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-display text-2xl font-medium leading-tight text-ink-0">{saved.username}</span>
            <span className="truncate text-sm text-ink-500">
              @{saved.username} · {picture ? "your picture" : "your initials are your picture"}
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium text-accent">{editing ? "Done" : "Edit"}</span>
        </button>
        {!editing && (
          <button type="button" onClick={() => setAsked(true)} className={`${rowClass} w-full hover:bg-hover`}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-medium text-ink-0">Bio</span>
              <span className="line-clamp-3 text-sm leading-snug text-ink-500">{words || "A line about what you love to watch."}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
          </button>
        )}
        {editing && (
          <div id="profile-fields" className="grid gap-5 p-4 sm:p-5">
            <Labeled id="settings-name" label="Username" help={<span aria-live="polite">{nameStatus}</span>}>
              <div className="flex gap-2">
                <input
                  id="settings-name"
                  value={name}
                  onChange={(e) => {
                    setAvailability("unknown");
                    set("username", cleanName(e.target.value));
                  }}
                  autoComplete="username"
                  maxLength={NAME_MAX + 5}
                  aria-invalid={changed && (!!problem || availability === "taken")}
                  aria-describedby="settings-name-help"
                  className={inputClass}
                />
                {changed && (
                  <button
                    type="button"
                    onClick={rename}
                    disabled={!!problem || availability !== "free" || state.kind === "saving"}
                    className="shrink-0 rounded-full bg-action px-4 text-sm font-semibold text-on-action transition-colors hover:bg-action-hover disabled:opacity-50"
                  >
                    Use this name
                  </button>
                )}
              </div>
            </Labeled>

            <Labeled id="settings-line" label="Your line" help={fieldError.tagline ?? `One line under your name. ${values.tagline.length}/${LINE_MAX}`} error={!!fieldError.tagline}>
              <input
                id="settings-line"
                value={values.tagline}
                onChange={(e) => set("tagline", e.target.value)}
                onBlur={() => void saveField("tagline")}
                maxLength={LINE_MAX}
                placeholder="Horror by night, rom-coms by day"
                aria-describedby="settings-line-help"
                className={inputClass}
              />
            </Labeled>

            <Labeled id="settings-bio" label="About you" help={fieldError.about ?? `${values.about.length}/${BIO_MAX}`} error={!!fieldError.about}>
              <textarea
                id="settings-bio"
                value={values.about}
                onChange={(e) => set("about", e.target.value)}
                onBlur={() => void saveField("about")}
                maxLength={BIO_MAX}
                rows={3}
                aria-describedby="settings-bio-help"
                className={`${inputClass} resize-y`}
              />
            </Labeled>

            <Labeled id="settings-photo" label="Picture" help={urlProblem(values.avatar_url) ?? fieldError.avatar_url ?? "A link to a square picture. Leave it empty for your initials."} error={!!urlProblem(values.avatar_url) || !!fieldError.avatar_url}>
              <input
                id="settings-photo"
                type="url"
                inputMode="url"
                value={values.avatar_url}
                onChange={(e) => set("avatar_url", e.target.value)}
                onBlur={() => void saveField("avatar_url")}
                placeholder="https://"
                aria-invalid={!!urlProblem(values.avatar_url)}
                aria-describedby="settings-photo-help"
                className={inputClass}
              />
            </Labeled>

          </div>
        )}
        <Link href={home} className={`${rowClass} hover:bg-hover`}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-base font-medium text-ink-0">Favourite four</span>
            {four && four.length === 0 && <span className="text-sm text-ink-500">Choose them on your profile</span>}
          </span>
          <span aria-hidden className="flex shrink-0 gap-1">
            {(four ?? []).map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={getPosterUrl(p, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-6.5 rounded-sm bg-hover object-cover" />
            ))}
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
        </Link>
        <Link href={`${home}#picks`} className={`${rowClass} hover:bg-hover`}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-base font-medium text-ink-0">Picks</span>
            <span className="text-sm text-ink-500">The people you&apos;d follow anywhere, a comfort watch, a hill</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-500" aria-hidden />
        </Link>
      </Card>
    </Section>
  );
}
