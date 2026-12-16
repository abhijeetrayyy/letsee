"use client";

import useSWR from "swr";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, Loader2, Search, Share2 } from "lucide-react";
import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import { findPerson } from "@/lib/db/rooms";
import { forgetInviter, inviteUrl, readInviter } from "@/lib/people/invite";
import { FollowerBtnClient } from "@components/profile/profileBtn";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import Avatar from "@components/ui/Avatar";
import FollowButton, { type FollowStatus } from "@components/profile/FollowButton";
import { fetchMyNeighbours } from "@/lib/db/taste";
import { fetchRecipients, type Recipients } from "@/lib/db/recipients";
import LogTogetherSheet from "@components/ds/LogTogetherSheet";
import FourPicker from "@components/signup/FourPicker";
import BringHistory from "@components/import/BringHistory";
import { fetchFourMates } from "@components/signup/people";
import { safeNext } from "@/lib/auth/next";
import { USERNAME_MAX, cleanUsername, usernameProblem, usernameSaveProblem } from "@/lib/people/username";

/**
 * First run (boards Welcome, PickFour, BringHistory, FindPeople): a name if
 * you haven't one — it's your profile's address, and the one thing needed —
 * then hello, and three short steps, each skippable: your four, your
 * history, your people. Then Home.
 *
 * "Skip" at the top of each step goes on to the next; "Skip all three" on
 * the hello goes straight in. Where you were is remembered for the visit, so
 * a reload doesn't start you again.
 */
const STEPS = ["name", "hello", "four", "history", "people"] as const;
type Step = (typeof STEPS)[number];
/** The three that are counted: "Step 1 of 3". */
const COUNTED: Step[] = ["four", "history", "people"];
const STEP_STORE = "letsee:welcome-step";

function rememberStep(step: Step) {
  try {
    window.sessionStorage.setItem(STEP_STORE, step);
  } catch {
    // Not remembered; a reload starts after the name.
  }
}

function savedStep(): Step | null {
  try {
    const s = window.sessionStorage.getItem(STEP_STORE);
    return STEPS.includes(s as Step) && s !== "name" ? (s as Step) : null;
  } catch {
    return null;
  }
}

export default function WelcomePage() {
  const router = useRouter();
  const { user, status, refresh } = useAuth();
  const [step, setStep] = useState<Step>("name");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (status === "anon") router.replace("/login?next=/app/welcome");
    // Someone with a name is past the first step: back where they were, or hello.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session resolves after mount
    if (status === "ok" && user?.username) setStep((s) => (s === "name" ? savedStep() ?? "hello" : s));
  }, [status, user?.username, router]);

  const go = useCallback((next: Step) => {
    setStep(next);
    rememberStep(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  /**
   * Into the app. Checks the name really saved first: without one every page
   * sends you back here, which would look like a button that does nothing.
   * A full page load rather than router.push, so the middleware and the
   * providers see the new profile on the way in.
   */
  const finish = useCallback(async () => {
    setLeaving(true);
    const { data: auth } = await supabase.auth.getUser();
    let name = user?.username ?? "";
    if (auth?.user) {
      const { data: profile } = await supabase.from("users").select("username").eq("id", auth.user.id).maybeSingle();
      if (!profile?.username) {
        toast.error("Choose a username first. It's your profile's address.");
        setLeaving(false);
        go("name");
        return;
      }
      name = profile.username;
    }
    try {
      window.sessionStorage.removeItem(STEP_STORE);
    } catch {
      // Nothing to forget.
    }
    // Sent here with somewhere to go next (an invitation, a shared link): there.
    const next = safeNext(new URLSearchParams(window.location.search).get("next"), "");
    if (next) {
      forgetInviter();
      window.location.assign(next);
      return;
    }
    // Invited by someone: straight into your room with them.
    const inviter = readInviter();
    if (inviter && inviter.toLowerCase() !== name.toLowerCase()) {
      forgetInviter();
      window.location.assign(`/app/people/${encodeURIComponent(inviter)}`);
      return;
    }
    window.location.assign("/app");
  }, [user?.username, go]);

  const counted = COUNTED.indexOf(step);
  const after = (s: Step) => (s === "four" ? "history" : s === "history" ? "people" : null);
  const before = (s: Step): Step => (s === "people" ? "history" : s === "history" ? "four" : "hello");
  const skip = () => {
    const n = after(step);
    if (n) go(n);
    else void finish();
  };

  return (
    <div className="min-h-screen w-full bg-page text-ink-0">
      {step === "hello" ? (
        <StepHello name={user?.username ?? null} onNext={() => go("four")} onSkip={() => void finish()} leaving={leaving} />
      ) : (
        <div className="mx-auto max-w-read px-4 pb-16 pt-6 sm:pt-10">
          {counted >= 0 && <Progress index={counted} onBack={() => go(before(step))} onSkip={skip} leaving={leaving} />}

          {step === "name" && (
            <StepName
              onDone={async () => {
                await refresh();
                go("hello");
              }}
            />
          )}
          {step === "four" && (
            <section className="flex flex-col gap-6">
              <Heading title="Your favourite four" lead="Four films or series that say something about you. They top your profile, and they're how people find others who love what you love." />
              <FourPicker userId={user?.id ?? null} onDone={() => go("history")} />
            </section>
          )}
          {step === "history" && (
            <section className="flex flex-col gap-8">
              <Suspense fallback={null}>
                <BringHistory heading="h1" onDone={() => go("people")} />
              </Suspense>
              <Actions primary="Continue" onPrimary={() => go("people")} secondary="Skip for now" onSecondary={() => go("people")} />
            </section>
          )}
          {step === "people" && <StepPeople username={user?.username ?? null} onFinish={() => void finish()} leaving={leaving} />}
        </div>
      )}
    </div>
  );
}

/* ── Frame ─────────────────────────────────────────────────────────────── */

function Progress({ index, onBack, onSkip, leaving }: { index: number; onBack: () => void; onSkip: () => void; leaving: boolean }) {
  return (
    <div className="mb-8 flex items-center gap-3">
      <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-300 transition-colors hover:bg-hover hover:text-ink-0">
        <ArrowLeft className="size-5" aria-hidden />
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-xs uppercase tracking-wider text-ink-500">
          Step {index + 1} of {COUNTED.length}
        </p>
        <div className="mt-1.5 flex gap-1.5" aria-hidden>
          {COUNTED.map((s, i) => (
            <span key={s} className={`h-1 flex-1 rounded-full transition-colors ${i <= index ? "bg-action" : "bg-active"}`} />
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={onSkip}
        disabled={leaving}
        className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium text-ink-300 underline decoration-line-input underline-offset-4 transition-colors hover:text-ink-0 disabled:opacity-50"
      >
        Skip
      </button>
    </div>
  );
}

function Heading({ title, lead }: { title: string; lead: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-4xl leading-tight text-ink-0">{title}</h1>
      <p className="mt-2 text-base leading-relaxed text-ink-400">{lead}</p>
    </div>
  );
}

/** The step's way on, and a way past it the same size beside it. */
function Actions({
  primary,
  onPrimary,
  disabled = false,
  busy = false,
  secondary,
  onSecondary,
}: {
  primary: string;
  onPrimary: () => void;
  disabled?: boolean;
  busy?: boolean;
  secondary?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="mt-2 flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
      <button
        type="button"
        onClick={onPrimary}
        disabled={disabled || busy}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-action px-7 font-semibold text-on-action transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-40 sm:min-w-44"
      >
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {primary}
      </button>
      {secondary && onSecondary && (
        <button
          type="button"
          onClick={onSecondary}
          disabled={busy}
          className="inline-flex h-12 items-center justify-center rounded-full px-7 font-semibold text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover disabled:opacity-50 sm:min-w-32"
        >
          {secondary}
        </button>
      )}
    </div>
  );
}

/* ── Hello (board Welcome) ─────────────────────────────────────────────── */

const THREE = [
  { title: "Your four", body: "Four films or series that say something about you. They top your profile." },
  { title: "Your history", body: "Bring Letterboxd, TV Time or IMDb, so your diary starts full." },
  { title: "Your people", body: "Find the people you watch with, and send your link to the ones who aren't here yet." },
] as const;

function StepHello({ name, onNext, onSkip, leaving }: { name: string | null; onNext: () => void; onSkip: () => void; leaving: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header data-theme="dark" className="bg-page text-ink-0">
        <div className="mx-auto flex max-w-read flex-col gap-3 px-4 pb-12 pt-14 sm:pt-20">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-400">Welcome to letsee</p>
          <h1 className="text-5xl leading-tight sm:text-6xl">{name ? `Hi ${name}.` : "Hello."}</h1>
          <p className="text-lg leading-relaxed text-ink-400">Your diary is ready. Three short steps make it feel like yours.</p>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-read flex-1 flex-col gap-6 px-4 pb-16 pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-mono text-xs font-normal uppercase tracking-wider text-ink-500">Next, three short steps</h2>
          <span className="text-sm text-ink-500">Skip any of them</span>
        </div>
        <ol className="flex flex-col gap-3">
          {THREE.map((t, i) => (
            <li key={t.title} className="flex gap-4 rounded-card bg-raised p-4 ring-1 ring-inset ring-line">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-inverse font-mono text-sm font-semibold text-ink-900">
                {i + 1}
              </span>
              <span className="min-w-0">
                <strong className="block text-base font-semibold text-ink-0">{t.title}</strong>
                <span className="mt-0.5 block text-sm leading-relaxed text-ink-400">{t.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="text-sm text-ink-500">Skipped something? Your four waits on your profile, your history in Settings, and your people in People.</p>
        <div className="mt-auto flex flex-col gap-3 pt-4 sm:flex-row-reverse sm:justify-start">
          <button type="button" onClick={onNext} className="inline-flex h-12 items-center justify-center rounded-full bg-action px-7 font-semibold text-on-action transition-colors hover:bg-action-hover sm:min-w-44">
            Continue
          </button>
          <button
            type="button"
            onClick={onSkip}
            disabled={leaving}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0 disabled:opacity-50"
          >
            {leaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Skip all three for now
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── A username (the one thing needed) ─────────────────────────────────── */

function StepName({ onDone }: { onDone: () => void }) {
  const [typed, setTyped] = useState("");
  const [availability, setAvailability] = useState<"unknown" | "checking" | "free" | "taken">("unknown");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const name = cleanUsername(typed);
  const problem = usernameProblem(name);

  // Checked as you type. A check that fails says nothing rather than "free":
  // the save itself is the real check, and says if someone has it.
  useEffect(() => {
    if (problem) return;
    let stale = false;
    const t = setTimeout(async () => {
      setAvailability("checking");
      const { data, error } = await supabase.from("users").select("id").eq("username", name).maybeSingle();
      if (!stale) setAvailability(error ? "unknown" : data ? "taken" : "free");
    }, 400);
    return () => {
      stale = true;
      clearTimeout(t);
      setAvailability("unknown");
    };
  }, [name, problem]);

  const save = async () => {
    if (problem || availability === "taken" || saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) {
        setError("You've been signed out. Sign in again to carry on.");
        return;
      }
      /**
       * Through save_my_profile: it creates your profile row (nothing does at
       * sign-up) and returns it, and a name only counts once it's come back —
       * advancing on a write that changed nothing was the old trap where every
       * page sent you back here.
       */
      const { data: rows, error: err } = await supabase.rpc("save_my_profile", { p_username: name });
      const saved = Array.isArray(rows) ? rows[0] : rows;
      if (err) {
        setError(usernameSaveProblem(err));
        if (err.code === "23505") setAvailability("taken");
        return;
      }
      if (saved?.username !== name) {
        setError("That didn't save. Try again.");
        return;
      }
      onDone();
    } catch {
      setError("Couldn't reach letsee. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const hint = typed && problem
    ? { tone: "text-danger", text: problem }
    : availability === "checking"
      ? { tone: "text-ink-500", text: "Checking…" }
      : availability === "free"
        ? { tone: "text-accent", text: `@${name} is yours if you want it.` }
        : availability === "taken"
          ? { tone: "text-danger", text: `@${name} is taken. Try another.` }
          : { tone: "text-ink-500", text: "Lowercase letters, numbers and _ — 2 to 15 of them." };

  return (
    <section>
      <Heading title="Choose a username" lead="It's how people find you, and your profile's address. You can change it later in Settings." />
      <form
        className="mt-7"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor="welcome-username" className="mb-2 block text-sm font-medium text-ink-300">
          Username
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden>
            @
          </span>
          <input
            id="welcome-username"
            autoFocus
            value={name}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="moviefan"
            maxLength={USERNAME_MAX}
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            aria-describedby="welcome-username-hint"
            className="w-full rounded-xl bg-overlay/60 py-3 pl-9 pr-4 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
        </div>
        <p id="welcome-username-hint" aria-live="polite" className={`mt-2 min-h-5 text-sm ${error ? "text-danger" : hint.tone}`}>
          {error || hint.text}
        </p>
        <Actions primary="Continue" onPrimary={() => void save()} disabled={!!problem || availability === "taken"} busy={saving} />
      </form>
    </section>
  );
}

/* ── Your people (board FindPeople) ────────────────────────────────────── */

/** The person whose invitation brought you here, first, with Follow. */
function InvitedBy() {
  const { user } = useAuth();
  const [name] = useState(() => readInviter());
  // A private profile takes a follow request rather than a follow, so the button needs to know.
  const { data: person } = useSWR(name ? ["invite-person-visibility", name.toLowerCase()] : null, async () => {
    const found = await findPerson(name!);
    if (!found) return null;
    const { data } = await supabase.from("users").select("visibility").eq("id", found.id).maybeSingle();
    return { ...found, visibility: String(data?.visibility ?? "public").toLowerCase() };
  }, { revalidateOnFocus: false });
  if (!person || !user || person.id === user.id) return null;
  return (
    <div className="mt-7 flex flex-wrap items-center gap-3 rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong">
      <Avatar src={person.avatarUrl} name={person.username} size="lg" />
      <p className="min-w-0 flex-1 text-sm text-ink-300">
        <span className="font-semibold text-ink-0">{person.username}</span> invited you. When you finish, you&apos;ll go straight to them.
      </p>
      <FollowerBtnClient profileId={person.id} currentUserId={user.id} initialStatus="follow" profileVisibility={person.visibility} />
    </div>
  );
}

function StepPeople({ username, onFinish, leaving }: { username: string | null; onFinish: () => void; leaving: boolean }) {
  const { user } = useAuth();
  const me = user?.id ?? null;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Recipients | null>(null);
  const [followed, setFollowed] = useState<string[]>([]);
  const q = query.trim();

  // People who hearted one of your four: what you love, as the reason.
  const { data: mates } = useSWR(me ? ["welcome-mates", me] : null, () => fetchFourMates(me!).catch(() => []), { revalidateOnFocus: false });
  // Taste neighbours are worked out overnight, so a brand-new account often
  // has none yet — and then this simply isn't shown.
  const { data: matches } = useSWR(me && mates && !mates.length ? ["welcome-neighbours", me] : null, () => fetchMyNeighbours(3).catch(() => []), { revalidateOnFocus: false });

  useEffect(() => {
    if (!me || q.length < 2) return;
    let stale = false;
    const t = setTimeout(async () => {
      const r = await fetchRecipients(me, q).catch(() => null);
      if (!stale) setFound(r);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [me, q]);

  const people = q.length >= 2 && found ? [...found.connections, ...found.others].slice(0, 6) : [];
  const onFollow = (name: string) => (s: FollowStatus) => setFollowed((cur) => (s === "follow" ? cur.filter((n) => n !== name) : cur.includes(name) ? cur : [...cur, name]));
  const statusLine = !followed.length
    ? "Follow anyone you like, or no one yet."
    : followed.length === 1
      ? `You're following ${followed[0]}.`
      : `You're following ${followed.slice(0, -1).join(", ")} and ${followed[followed.length - 1]}.`;
  /**
   * The thesis question, asked where people already are (docs/IDEAS_2026-10.md
   * §1.3): who you watch with. Find them, follow them, and log one film you
   * watched together — the first night in your diary, and the first room.
   */
  const [together, setTogether] = useState<{ id: string; username: string; avatarUrl: string | null } | null>(null);

  return (
    <section className="flex flex-col gap-8">
      <Heading title="Your people" lead="letsee is better with the people you already watch with. Who sees your diary is yours to choose, in Settings." />

      <InvitedBy />

      {username && <InviteLink username={username} />}

      <div>
        <label htmlFor="welcome-find" className="block text-sm font-medium text-ink-300">
          Find by username
        </label>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
          <input
            id="welcome-find"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Anyone you know"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-12 w-full rounded-full bg-raised pl-11 pr-3 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
        </div>
        {q.length >= 2 && found &&
          (people.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">No one by that name yet. Send them your link instead.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <Avatar src={p.avatarUrl} name={p.username} size={36} />
                  <span className="min-w-0 flex-1 truncate text-base text-ink-0">{p.username}</span>
                  <button
                    type="button"
                    onClick={() => setTogether({ id: p.id, username: p.username, avatarUrl: p.avatarUrl })}
                    className="inline-flex h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
                  >
                    Log one together
                  </button>
                  <FollowButton targetUserId={p.id} currentUserId={me} initialStatus={"following" in p && p.following ? "following" : "follow"} size="sm" onStatusChange={onFollow(p.username)} />
                </li>
              ))}
            </ul>
          ))}
      </div>

      {mates && mates.length > 0 && (
        <section aria-labelledby="fp-match" className="flex flex-col gap-2">
          <h2 id="fp-match" className="text-2xl text-ink-0">
            People who love what you love
          </h2>
          <p className="text-sm text-ink-500">Found through your favourite four. Following someone shows you their takes.</p>
          <ul className="mt-1 divide-y divide-line">
            {mates.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <Avatar src={m.avatarUrl} name={m.username} size={40} />
                <div className="min-w-0 flex-1">
                  <Link href={`/app/profile/${encodeURIComponent(m.username)}`} className="block truncate font-semibold text-ink-0 hover:underline">
                    {m.username}
                  </Link>
                  <p className="truncate text-sm text-ink-500">{m.why}</p>
                  {m.tagline && <p className="truncate font-display text-sm italic text-ink-400">{m.tagline}</p>}
                </div>
                <FollowButton targetUserId={m.id} currentUserId={me} initialStatus={m.following ? "following" : "follow"} size="sm" onStatusChange={onFollow(m.username)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {matches && matches.length > 0 && (
        <section aria-labelledby="fp-taste" className="flex flex-col gap-2">
          <h2 id="fp-taste" className="text-2xl text-ink-0">
            People with your taste
          </h2>
          <ul className="divide-y divide-line">
            {matches.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 py-3">
                <Avatar src={m.avatarUrl} name={m.username} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink-0">{m.username}</p>
                  <p className="truncate text-sm text-ink-500">{m.icebreaker}</p>
                </div>
                <FollowButton targetUserId={m.userId} currentUserId={me} initialStatus="follow" size="sm" onStatusChange={onFollow(m.username)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-sm text-ink-500">More people any time, in People.</p>

      <div className="flex flex-col gap-2">
        <p className="text-sm text-ink-400" aria-live="polite">
          {statusLine}
        </p>
        <Actions primary="Done" onPrimary={onFinish} busy={leaving} />
      </div>
      {/* The sheet says "Logged with …" itself; closing it is all that's left. */}
      {together && <LogTogetherSheet open onClose={() => setTogether(null)} person={together} onLogged={() => setTogether(null)} />}
    </section>
  );
}

/**
 * Your invite link (board FindPeople), shown as an address you can read,
 * with Copy and Share. Whoever joins from it meets you first, with Follow,
 * and lands in your room (lib/people/invite, InviteDoor).
 */
function InviteLink({ username }: { username: string }) {
  const [url] = useState(() => inviteUrl(username));
  const [copied, setCopied] = useState(false);
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.share === "function");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      toast.error(`Couldn't copy. The link is ${url}`);
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: "letsee", text: `I keep the films I watch on letsee (I'm ${username}). Come and watch with me.`, url });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") void copy();
    }
  };
  return (
    <section aria-labelledby="fp-invite" className="flex flex-col gap-3 rounded-card bg-raised p-5 ring-1 ring-inset ring-line-strong">
      <h2 id="fp-invite" className="font-mono text-xs font-normal uppercase tracking-wider text-ink-500">
        Your invite link
      </h2>
      <p className="break-all font-mono text-sm text-ink-0">{url.replace(/^https?:\/\//, "")}</p>
      <p className="text-sm leading-relaxed text-ink-400">Send it to the people you watch with. When they join from it, you&apos;re the first person they see, and your room is where they land.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy()} className="inline-flex h-11 items-center gap-2 rounded-full bg-inverse px-5 text-sm font-semibold text-ink-900">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {canShare && (
          <button type="button" onClick={() => void share()} className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium text-ink-0 ring-1 ring-inset ring-line-input hover:bg-hover">
            <Share2 className="size-4" aria-hidden />
            Share
          </button>
        )}
      </div>
    </section>
  );
}
