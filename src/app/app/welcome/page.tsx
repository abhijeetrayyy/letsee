"use client";

import useSWR from "swr";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronLeft, Copy, File, Loader2, MessageCircle, Search, Share, Users } from "lucide-react";
import toast from "react-hot-toast";
import Link from "@components/ui/AppLink";
import { findPerson } from "@/lib/db/rooms";
import { forgetInviter, inviteUrl, readInviter } from "@/lib/people/invite";
import { FollowerBtnClient } from "@components/profile/profileBtn";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import Avatar from "@components/ui/Avatar";
import FollowButton, { type FollowStatus } from "@components/profile/FollowButton";
import { fetchFacts, fetchMeet } from "@/lib/db/people";
import { cardFilms, whyThem } from "@/lib/people/meet";
import { fetchRecipients, type Recipients } from "@/lib/db/recipients";
import LogTogetherSheet from "@components/ds/LogTogetherSheet";
import FourPicker from "@components/signup/FourPicker";
import StepFoot, { footButton } from "@components/signup/StepFoot";
import BringHistory from "@components/import/BringHistory";
import { fetchFourMates } from "@components/signup/people";
import { TITLES, art } from "@components/doors/wall";
import { getPosterUrl } from "@/utils/imageUrl";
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
 *
 * Each step has its bar at the top (back, where you are, Skip) and its one
 * green button at the foot of the screen (signup/StepFoot).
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

  const bar = counted >= 0 ? <Progress index={counted} onBack={() => go(before(step))} onSkip={skip} leaving={leaving} /> : null;

  if (step === "hello") return <StepHello name={user?.username ?? null} onNext={() => go("four")} onSkip={() => void finish()} leaving={leaving} />;
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-read flex-col bg-page px-4 text-ink-0 md:min-h-[calc(100dvh-var(--spacing-shell-bar))] md:pt-6">
      {step === "name" && (
        <StepName
          onDone={async () => {
            await refresh();
            go("hello");
          }}
        />
      )}
      {step === "four" && (
        <FourPicker
          userId={user?.id ?? null}
          onDone={() => go("history")}
          top={
            <>
              {bar}
              <Title>Your favourite four</Title>
            </>
          }
        />
      )}
      {step === "history" && (
        <>
          {bar}
          <div className="pb-7">
            <Suspense fallback={null}>
              <BringHistory heading="h1" onDone={() => go("people")} />
            </Suspense>
          </div>
          <StepFoot>
            <button type="button" onClick={() => go("people")} className={footButton}>
              Continue
              <ArrowRight className="size-4.5" aria-hidden />
            </button>
            <button type="button" onClick={() => go("people")} className={quietWay}>
              Skip for now
            </button>
          </StepFoot>
        </>
      )}
      {step === "people" && (
        <>
          {bar}
          <StepPeople username={user?.username ?? null} onFinish={() => void finish()} leaving={leaving} />
        </>
      )}
    </div>
  );
}

/* ── Frame ─────────────────────────────────────────────────────────────── */

/** The way past a step, under its button. */
const quietWay = "inline-flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-ink-400 transition-colors hover:text-ink-0 disabled:opacity-50";

function Progress({ index, onBack, onSkip, leaving }: { index: number; onBack: () => void; onSkip: () => void; leaving: boolean }) {
  return (
    <div className="-mx-2.5 flex h-14 shrink-0 items-center">
      <button type="button" onClick={onBack} aria-label="Back" className="grid size-11 shrink-0 place-items-center rounded-full text-ink-0 transition-colors hover:bg-hover">
        <ChevronLeft className="size-5.5" aria-hidden />
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2.5">
        <span className="flex gap-1" aria-hidden>
          {COUNTED.map((s, i) => (
            <span key={s} className={`h-1 w-6 rounded-full transition-colors ${i <= index ? "bg-inverse" : "bg-line-strong"}`} />
          ))}
        </span>
        <p className="font-mono text-xs uppercase tracking-wider text-ink-500">
          Step {index + 1} of {COUNTED.length}
        </p>
      </div>
      <button type="button" onClick={onSkip} disabled={leaving} className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-2.5 text-sm font-medium text-ink-400 transition-colors hover:bg-hover hover:text-ink-0 disabled:opacity-50">
        Skip
      </button>
    </div>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="text-3xl leading-tight text-ink-0">{children}</h1>;
}

function Lead({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 text-pretty text-base leading-normal text-ink-400">{children}</p>;
}

/* ── Hello (board Welcome) ─────────────────────────────────────────────── */

const THREE = [
  {
    title: "Your four",
    body: "Four films or series that say something about you. They top your profile.",
    mark: (
      <span aria-hidden className="flex shrink-0 gap-0.75">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className="h-4.75 w-3.25 rounded-xs border border-dashed border-line-input" />
        ))}
      </span>
    ),
  },
  { title: "Your history", body: "Bring Letterboxd, TV Time or IMDb, so your diary starts full.", mark: <File className="size-4.5 shrink-0 text-ink-500" aria-hidden /> },
  { title: "Your people", body: "Find the people you watch with, or send them your link.", mark: <Users className="size-4.5 shrink-0 text-ink-500" aria-hidden /> },
];

function StepHello({ name, onNext, onSkip, leaving }: { name: string | null; onNext: () => void; onSkip: () => void; leaving: boolean }) {
  return (
    <div className="flex min-h-dvh w-full flex-col bg-page text-ink-0">
      <header data-theme="dark" data-film-top className="relative isolate flex min-h-69 shrink-0 flex-col justify-end overflow-hidden bg-page text-ink-0 md:min-h-105">
        <picture>
          <source media="(min-width: 48rem)" srcSet={art(TITLES.pastLives.wide, "w1280")} />
          {/* Past Lives: two old friends on the steps of a lit carousel. */}
          <img src={art(TITLES.pastLives.wide, "w780")} alt="" decoding="async" className="img-fade absolute inset-0 -z-10 h-full w-full object-cover object-[50%_35%]" />
        </picture>
        <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-page from-4% via-page/70 via-42% to-page/5 to-85%" />
        <div className="mx-auto flex w-full max-w-read flex-col gap-1 px-4 pb-4.5 pt-24 md:pb-10">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-400">Welcome to letsee</p>
          <h1 className="text-6xl leading-none sm:text-7xl">{name ? `Hi ${name}.` : "Hello."}</h1>
          <p className="mt-1 text-pretty text-base leading-normal text-ink-400 sm:mt-2 sm:text-lg">Your diary is ready. Three short steps make it feel like yours.</p>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-read flex-1 flex-col px-4">
        <div className="flex flex-col gap-3 pb-6 pt-5.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">Next, three short steps</h2>
            <span className="shrink-0 text-sm text-ink-500">Skip any of them</span>
          </div>
          <ol className="flex flex-col gap-2.5">
            {THREE.map((t, i) => (
              <li key={t.title} className="flex items-start gap-3.5 rounded-card bg-raised p-3.5 ring-1 ring-inset ring-line">
                <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-sm font-medium ${i === 0 ? "bg-inverse text-ink-900" : "bg-active text-ink-0"}`}>
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center justify-between gap-2">
                    <strong className="text-lg font-semibold leading-snug text-ink-0">{t.title}</strong>
                    {t.mark}
                  </span>
                  <span className="text-pretty text-sm leading-normal text-ink-400">{t.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="text-pretty text-sm text-ink-500">Skipped something? Your four waits on your profile, your history in Settings, and your people in People.</p>
        </div>
        <StepFoot>
          <button type="button" onClick={onNext} className={footButton}>
            Continue
            <ArrowRight className="size-4.5" aria-hidden />
          </button>
          <button type="button" onClick={onSkip} disabled={leaving} className={quietWay}>
            {leaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Skip all three for now
          </button>
        </StepFoot>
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
    <form
      className="flex flex-1 flex-col pt-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Title>Choose a username</Title>
      <Lead>It&apos;s how people find you, and your profile&apos;s address. You can change it later in Settings.</Lead>
      <label htmlFor="welcome-username" className="mb-1.5 mt-6 block text-sm font-semibold text-ink-0">
        Username
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden>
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
          className="h-12.5 w-full rounded-control bg-raised pl-8.5 pr-11 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        {availability === "free" && !problem && <Check className="pointer-events-none absolute right-3.5 top-1/2 size-5 -translate-y-1/2 text-accent" aria-hidden />}
      </div>
      <p id="welcome-username-hint" aria-live="polite" className={`mb-6 mt-1.5 min-h-5 text-sm ${error ? "text-danger" : hint.tone}`}>
        {error || hint.text}
      </p>
      <StepFoot>
        <button type="submit" disabled={!!problem || availability === "taken" || saving} aria-busy={saving || undefined} className={footButton}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Continue
          {!saving && <ArrowRight className="size-4.5" aria-hidden />}
        </button>
      </StepFoot>
    </form>
  );
}

/** Four people with something to show, each with what you share or a film they love. */
async function peopleToStart(me: string) {
  const meet = (await fetchMeet(me, [])).filter((m) => m.signals.lastAt || m.signals.loves.length).slice(0, 4);
  const facts = await fetchFacts(meet.map((m) => m.id));
  return meet.map((m) => {
    const f = facts.get(m.id);
    const film = f && f.visibility === "public" ? cardFilms(m.signals.loves, f.four, f.loves, f.recent)[0] : undefined;
    const loves = f?.four[0] ?? f?.loves[0];
    const why = whyThem(m.signals) ?? (loves ? `Loves ${loves.name}` : f?.latest ? `${f.latest.verb} ${f.latest.film.name}` : undefined);
    return { id: m.id, username: m.username, avatarUrl: m.avatarUrl, why, poster: film?.image ?? null, tagline: f?.tagline ?? null };
  });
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
    <div className="flex flex-wrap items-center gap-3 rounded-card bg-raised p-4 ring-1 ring-inset ring-line-strong">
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
  // Nobody shares your four yet: the people who have been here lately, by what
  // they love, so the first list of people is never an empty one.
  const { data: matches } = useSWR(me && mates && !mates.length ? ["welcome-meet", me] : null, () => peopleToStart(me!).catch(() => []), { revalidateOnFocus: false });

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
    <>
      <div className="flex flex-col gap-5 pb-7">
        <div>
          <Title>Your people</Title>
          <Lead>letsee is better with the people you already watch with. Who sees your diary is yours to choose, in Settings.</Lead>
        </div>

        <InvitedBy />

        {username && <InviteLink username={username} />}

        <div>
          <label htmlFor="welcome-find" className="mb-1.5 block text-sm font-semibold text-ink-0">
            Find by username
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-400" aria-hidden />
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
              <ul className={`${list} mt-3`}>
                {people.map((p) => (
                  <Person key={p.id} name={p.username} avatarUrl={p.avatarUrl}>
                    <FollowButton targetUserId={p.id} currentUserId={me} initialStatus={"following" in p && p.following ? "following" : "follow"} emphasis="quiet" onStatusChange={onFollow(p.username)} />
                    <button
                      type="button"
                      onClick={() => setTogether({ id: p.id, username: p.username, avatarUrl: p.avatarUrl })}
                      className="inline-flex h-11 shrink-0 items-center rounded-full px-3.5 text-sm font-medium text-ink-0 transition-colors hover:bg-hover"
                    >
                      Log one together
                    </button>
                  </Person>
                ))}
              </ul>
            ))}
        </div>

        {mates && mates.length > 0 && (
          <section aria-labelledby="fp-match" className="flex flex-col gap-3">
            <div>
              <h2 id="fp-match" className="text-2xl leading-tight text-ink-0">
                People who love what you love
              </h2>
              <p className="mt-1 text-pretty text-sm leading-normal text-ink-400">Found through your favourite four. Following someone shows you their takes.</p>
            </div>
            <ul className={list}>
              {mates.map((m) => (
                <Person key={m.id} name={m.username} avatarUrl={m.avatarUrl} why={m.why} poster={m.poster} words={m.tagline}>
                  <FollowButton targetUserId={m.id} currentUserId={me} initialStatus={m.following ? "following" : "follow"} emphasis="quiet" onStatusChange={onFollow(m.username)} />
                  <SayHi to={m.username} />
                </Person>
              ))}
            </ul>
          </section>
        )}

        {matches && matches.length > 0 && (
          <section aria-labelledby="fp-taste" className="flex flex-col gap-3">
            <h2 id="fp-taste" className="text-2xl leading-tight text-ink-0">
              People to start with
            </h2>
            <ul className={list}>
              {matches.map((m) => (
                <Person key={m.id} name={m.username} avatarUrl={m.avatarUrl} why={m.why} poster={m.poster} words={m.tagline}>
                  <FollowButton targetUserId={m.id} currentUserId={me} initialStatus="follow" emphasis="quiet" onStatusChange={onFollow(m.username)} />
                  <SayHi to={m.username} />
                </Person>
              ))}
            </ul>
          </section>
        )}

        <p className="text-sm text-ink-500">More people any time, in People.</p>
      </div>

      <StepFoot>
        <p className="min-h-5 truncate text-center text-sm text-ink-400" aria-live="polite">
          {statusLine}
        </p>
        <button type="button" onClick={onFinish} disabled={leaving} aria-busy={leaving || undefined} className={footButton}>
          {leaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Done
          {!leaving && <ArrowRight className="size-4.5" aria-hidden />}
        </button>
      </StepFoot>
      {/* The sheet says "Logged with …" itself; closing it is all that's left. */}
      {together && <LogTogetherSheet open onClose={() => setTogether(null)} person={together} onLogged={() => setTogether(null)} />}
    </>
  );
}

const list = "divide-y divide-line overflow-hidden rounded-card bg-raised ring-1 ring-line";

/** One person in a list: who, the title you share with its poster, their own line, and what you can do. */
function Person({ name, avatarUrl, why, poster, words, children }: { name: string; avatarUrl: string | null; why?: string; poster?: string | null; words?: string | null; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2.5 p-3.5">
      <div className={`flex gap-3 ${why || words ? "items-start" : "items-center"}`}>
        <Avatar src={avatarUrl} name={name} size={44} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link href={`/app/profile/${encodeURIComponent(name)}`} className="truncate text-base font-semibold leading-snug text-ink-0 hover:underline">
            {name}
          </Link>
          {why && (
            <p className="flex items-center gap-2 text-sm text-ink-300">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {poster && <img src={getPosterUrl(poster, "w92")} alt="" loading="lazy" decoding="async" className="aspect-2/3 w-5 shrink-0 rounded-xs bg-hover object-cover" />}
              <span className="min-w-0">{why}</span>
            </p>
          )}
          {words && <p className="line-clamp-2 font-display text-base italic leading-snug text-ink-400">{words}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pl-14">{children}</div>
    </li>
  );
}

/** Your room with them: where a hello goes. */
function SayHi({ to }: { to: string }) {
  return (
    <Link href={`/app/people/${encodeURIComponent(to)}`} className="inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-ink-0 transition-colors hover:bg-hover">
      <MessageCircle className="size-4" aria-hidden />
      Say hi
    </Link>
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
    <section aria-labelledby="fp-invite" data-theme="dark" className="flex flex-col gap-2.5 rounded-card bg-page p-4.5 text-ink-0 ring-1 ring-inset ring-line-strong">
      <h2 id="fp-invite" className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
        Your invite link
      </h2>
      <p className="break-all font-mono text-lg font-medium leading-snug tracking-tight">{url.replace(/^https?:\/\//, "")}</p>
      <p className="text-pretty text-sm leading-normal text-ink-400">Send it to the people you watch with. When they join from it, you&apos;re the first person they see, and your room is where they land.</p>
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => void copy()} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-inverse px-5 text-base font-semibold text-ink-900 transition-colors hover:bg-inverse-2">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {canShare && (
          <button type="button" onClick={() => void share()} className="inline-flex h-11 items-center gap-2 rounded-full px-4.5 text-base font-medium text-ink-0 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover">
            <Share className="size-4" aria-hidden />
            Share
          </button>
        )}
      </div>
    </section>
  );
}
