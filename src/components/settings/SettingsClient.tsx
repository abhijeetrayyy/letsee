"use client";

import { useSyncExternalStore } from "react";
import useSWR, { mutate as mutateGlobal } from "swr";
import toast from "react-hot-toast";
import { ChevronRight, Heart } from "lucide-react";
import Link from "@components/ui/AppLink";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import ServicePicker from "@components/tonight/ServicePicker";
import { currentTheme, setTheme, type Theme } from "@/lib/theme";
import ProfileSection, { type ProfileRow } from "./ProfileSection";
import PrivacySection, { type PrivacyRow } from "./PrivacySection";
import SpoilerSection from "./SpoilerSection";
import { AccountSection, DataSection } from "./DataSection";
import { Section, Segmented } from "./Field";

/**
 * Settings (docs/design/PAGES.md §7; was `/app/profile/setup` and `/app/data`).
 *
 * One page of sections, each saving as it changes — there is no Save button
 * anywhere on it (board SettingsPhone): Profile, Privacy, Spoilers, Your
 * services, Appearance, Your history (bring it in, take it out), Supporter,
 * Account: white cards of rows, a few choices as one track. Read in the
 * browser from your own row under RLS, so the page itself is static. Your
 * four and your picks are edited where they're shown, on your profile, and
 * their rows lead there rather than copying the editor.
 *
 * Left out on purpose: notification settings (notifications are in-app only,
 * and only for something a person did — there is nothing to tune), and the
 * old page's featured list, pinned review, banner link and "show your diary"
 * switch, none of which the profile reads any more.
 */
type Loaded = { email: string; profile: ProfileRow; privacy: PrivacyRow };

async function load(me: string): Promise<Loaded> {
  // The session already in the browser, not getUser(): that is a round trip
  // to the auth server just to show an address we already hold.
  const [{ data: auth }, { data: row, error }] = await Promise.all([
    supabase.auth.getSession(),
    supabase
      .from("users")
      .select("username, tagline, about, avatar_url, visibility, profile_show_diary, profile_show_ratings, profile_show_public_reviews")
      .eq("id", me)
      .maybeSingle(),
  ]);
  if (error) throw error;
  const v = String(row?.visibility ?? "public").toLowerCase();
  return {
    email: auth.session?.user?.email ?? "",
    profile: {
      username: (row?.username as string) ?? "",
      tagline: (row?.tagline as string) ?? "",
      about: (row?.about as string) ?? "",
      avatar_url: (row?.avatar_url as string) ?? "",
    },
    privacy: {
      visibility: v === "followers" || v === "private" ? v : "public",
      profile_show_diary: row?.profile_show_diary ?? true,
      profile_show_ratings: row?.profile_show_ratings ?? true,
      profile_show_public_reviews: row?.profile_show_public_reviews ?? true,
    },
  };
}

const SECTIONS = [
  ["profile", "Profile"],
  ["privacy", "Privacy"],
  ["spoilers", "Spoilers"],
  ["services", "Your services"],
  ["appearance", "Appearance"],
  ["your-data", "Your history"],
  ["supporter", "Supporter"],
  ["account", "Account"],
] as const;

export default function SettingsClient() {
  const { user, status, refresh } = useAuth();
  const me = status === "ok" ? user?.id ?? null : null;
  const { data, error, mutate } = useSWR(me ? ["settings", me] : null, () => load(me!), { revalidateOnFocus: false });

  if (status === "anon") {
    return (
      <Page>
        <p className="text-base text-ink-400">Sign in to change your profile, your privacy and what you have to watch on.</p>
        <Link href="/login?next=/app/settings" className="mt-6 inline-flex h-11 items-center rounded-full bg-action px-5 font-semibold text-on-action hover:bg-action-hover">
          Sign in
        </Link>
      </Page>
    );
  }
  // Someone who hasn't finished onboarding has no profile row yet for these
  // fields to save into; the welcome steps create it.
  if (status === "needs_profile") {
    return (
      <Page>
        <p className="text-base text-ink-400">Pick your name first — your profile and its settings start there.</p>
        <Link href="/app/welcome" className="mt-6 inline-flex h-11 items-center rounded-full bg-action px-5 font-semibold text-on-action hover:bg-action-hover">
          Finish setting up
        </Link>
      </Page>
    );
  }
  // Only when there is nothing to show: a background refetch that fails keeps
  // the page (and anything typed into it) where it is.
  if (error && !data) {
    return (
      <Page>
        <p className="text-sm text-ink-400">
          Your settings didn&apos;t load.{" "}
          <button type="button" onClick={() => void mutate()} className="font-medium text-ink-0 underline decoration-line-input underline-offset-4">
            Try again
          </button>
        </p>
      </Page>
    );
  }
  if (!me || !data) {
    return (
      <Page>
        <div className="grid gap-4" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 rounded-card bg-raised" />
          ))}
        </div>
      </Page>
    );
  }

  return (
    <Page>
      {/* A phone reads straight down (board SettingsPhone); a wide screen can jump. */}
      <nav aria-label="Settings sections" className="mb-8 hidden flex-wrap gap-2 px-1 md:flex">
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm bg-raised font-medium text-ink-0 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover"
          >
            {label}
          </a>
        ))}
      </nav>

      <div className="grid gap-7 sm:gap-10">
        <ProfileSection
          me={me}
          initial={data.profile}
          onSaved={(patch) => {
            void mutate((cur) => (cur ? { ...cur, profile: { ...cur.profile, ...patch } } : cur), { revalidate: false });
            // The bars carry your face too.
            if ("avatar_url" in patch) void refresh();
          }}
          onRenamed={(name) => {
            void mutate((cur) => (cur ? { ...cur, profile: { ...cur.profile, username: name } } : cur), { revalidate: false });
            void refresh();
            toast.success(`You're ${name} now. Old links to your profile no longer work.`);
          }}
        />
        <PrivacySection
          me={me}
          initial={data.privacy}
          onSaved={(patch) => void mutate((cur) => (cur ? { ...cur, privacy: { ...cur.privacy, ...patch } } : cur), { revalidate: false })}
        />

        <SpoilerSection me={me} />

        <Section id="services" title="Your services" hint="Where you can watch, and your region. Title pages and Decide tonight show these first.">
          <ServicePicker
            bare
            onSaved={() => {
              toast.success("Saved");
              void mutateGlobal("/api/user/providers");
            }}
          />
        </Section>

        <Section id="appearance" title="Appearance" hint="On this device. Films are always shown on a dark screen.">
          <Appearance />
        </Section>

        <DataSection />

        {/* Factual, like the page it opens (app/support): no ads, nothing about you for sale. */}
        <section id="supporter" aria-label="Supporter" className="scroll-mt-24">
          <Link href="/app/support" data-theme="dark" className="flex items-center gap-3.5 rounded-card bg-page p-4 text-ink-0 transition-colors hover:bg-raised sm:p-5">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-active">
              <Heart className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-medium">Supporter</span>
              <span className="mt-0.5 block text-sm leading-snug text-ink-400">letsee has no ads and sells nothing about you. A supporter tier would keep it running; pledging charges nothing yet.</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden />
          </Link>
        </section>

        <AccountSection email={data.email} />
      </div>
    </Page>
  );
}

/** Light or dark, for the whole app, remembered on this device. The theme lives on <html>, so it's read there after mount. */
function Appearance() {
  const theme = useSyncExternalStore(
    (onChange) => {
      const watch = new MutationObserver(onChange);
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => watch.disconnect();
    },
    currentTheme,
    () => null,
  );
  return (
    <Segmented<Theme>
      name="appearance"
      label="The look of the app"
      value={theme}
      options={[
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
      ]}
      onChange={setTheme}
    />
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-read px-3 pb-20 pt-3 sm:px-4 sm:pt-10">
      <div className="mb-6 flex items-baseline justify-between gap-3 px-1">
        <h1 className="text-3xl leading-tight text-ink-0 sm:text-4xl">Settings</h1>
        <p className="font-mono text-xs uppercase tracking-wider text-ink-500">Saves as you go</p>
      </div>
      {children}
    </div>
  );
}
