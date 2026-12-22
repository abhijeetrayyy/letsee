"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import toast from "react-hot-toast";
import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import PhoneBar from "@components/ds/PhoneBar";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { swrFetcher } from "@/utils/swrFetcher";
import { supabase } from "@/utils/supabase/client";
import { Countrydata } from "@/staticData/countryName";
import { prefillIds } from "@/lib/people/tonight";
import { DUEL_LENGTHS, DUEL_MOODS, startSlots } from "@/lib/rooms/duel";
import { clockLabel, type DeckCard } from "@/lib/rooms/events";
import { rememberDeck } from "./useDuel";
import ServicePicker from "./ServicePicker";

/**
 * Decide tonight, the setup (board DecideSetup): who's in, how long, a mood,
 * and where — then everyone swipes the same twelve. The people you pick each
 * get a ping in your room with them; just you is fine too.
 */
type Person = { userId: string; username: string; avatarUrl: string | null; mutual: boolean };
export type SetupClub = { slug: string; name: string; admitted: boolean; members: { userId: string; username: string; avatarUrl: string | null }[] };

/** The server's limit: you and seven others. */
const MAX_OTHERS = 7;
/** Beside you, two rows of four; the rest a tap away. */
const FIRST = 7;

async function myServices(me: string): Promise<{ region: string; services: { id: number; name: string }[] }> {
  const [providers, profile] = await Promise.all([
    supabase.from("user_providers").select("provider_id, provider_name").eq("user_id", me).order("provider_name"),
    supabase.from("users").select("watch_region").eq("id", me).maybeSingle(),
  ]);
  return {
    region: (profile.data?.watch_region as string | null) ?? "US",
    services: (providers.data ?? []).map((p) => ({ id: Number(p.provider_id), name: String(p.provider_name ?? "") })).filter((p) => p.name),
  };
}

function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export default function DecideSetup({ me, prefill, club }: { me: string; prefill: string[]; club: SetupClub | null }) {
  const router = useRouter();
  const { data: connections } = useSWR<{ people: Person[] }>(["/api/tonight/people", me], ([url]: [string, string]) => swrFetcher(url), { revalidateOnFocus: false });
  const { data: mine, mutate: refreshServices } = useSWR(["decide-services", me], () => myServices(me), { revalidateOnFocus: false });

  // A group's members are offered whether or not you follow them only when
  // the group admits its members (the API's rule); in an open group, only
  // the members you're connected to.
  const connected = useMemo(() => new Set((connections?.people ?? []).map((p) => p.userId)), [connections]);
  const people = useMemo(() => {
    const group = (club?.members ?? []).filter((m) => m.userId !== me && (club?.admitted || connected.has(m.userId))).map((m) => ({ ...m, mutual: connected.has(m.userId) }));
    return [...group, ...(connections?.people ?? []).filter((p) => !group.some((g) => g.userId === p.userId))];
  }, [club, connections, connected, me]);
  const wanted = club ? [...prefill, ...people.filter((p) => club.members.some((m) => m.userId === p.userId)).map((p) => p.username.toLowerCase())].slice(0, MAX_OTHERS) : prefill;

  const [picked, setPicked] = useState<Set<string> | null>(null);
  const withIds = picked ?? prefillIds(people, wanted);
  const toggle = (id: string) => {
    const next = new Set(withIds);
    if (next.has(id)) next.delete(id);
    else if (next.size >= MAX_OTHERS) {
      toast.error("Up to eight of you at once.");
      return;
    } else next.add(id);
    setPicked(next);
  };

  const [length, setLength] = useState<(typeof DUEL_LENGTHS)[number]["id"]>("u3");
  const [moods, setMoods] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Set<number>>(new Set());
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = useMemo(() => startSlots()[0], []);
  const [now] = useState(() => new Date());
  const [everyone, setEveryone] = useState(false);
  const { user } = useAuth();

  const chosen = people.filter((p) => withIds.has(p.userId));
  const who = names(chosen.map((p) => p.username));
  const region = mine?.region ?? "US";
  const country = Countrydata.find((c) => c.iso_3166_1 === region)?.english_name ?? region;
  const services = mine?.services ?? [];
  const on = services.filter((s) => !off.has(s.id));

  const begin = async () => {
    if (busy) return;
    if (services.length && !on.length) {
      setError("Tick at least one service, or set your services again.");
      return;
    }
    setBusy(true);
    setError(null);
    const len = DUEL_LENGTHS.find((l) => l.id === length)!;
    try {
      const res = await fetch("/api/tonight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantIds: [...withIds],
          maxRuntime: len.maxRuntime,
          mediaType: len.mediaType,
          moods: DUEL_MOODS.filter((m) => moods.has(m.id)).map((m) => m.mood),
          start,
          ...(services.length ? { services: on.map((s) => s.id) } : {}),
          ...(club ? { clubSlug: club.slug } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as { sessionId?: number | null; deck?: DeckCard[]; start?: string | null; error?: string } | null;
      if (!res.ok) throw new Error(data?.error ?? "Couldn't start that. Try again.");
      if (!data?.sessionId || !data.deck?.length) {
        setError("Nothing on your lists fits that tonight. Try a longer evening, another mood, or more services.");
        setBusy(false);
        return;
      }
      rememberDeck(data.sessionId, data.deck, data.start ?? start);
      router.push(`/app/tonight/${data.sessionId}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (picker) {
    return (
      <ServicePicker
        onSaved={() => {
          setPicker(false);
          setOff(new Set());
          void refreshServices();
        }}
        onCancel={() => setPicker(false)}
      />
    );
  }

  // Whoever is already in stays on show, whatever row they'd be on.
  const shown = everyone || people.length <= FIRST ? people : [...people.slice(0, FIRST), ...people.slice(FIRST).filter((p) => withIds.has(p.userId))];
  const heading = "mb-3 font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const tile = "relative flex w-full flex-col items-center gap-1.5 rounded-card px-1 pb-2.5 pt-3 text-ink-0 ring-inset transition-colors";
  const pill = (on: boolean) =>
    `inline-flex h-11 items-center rounded-full px-4 text-sm font-medium transition-colors ${on ? "bg-inverse text-ink-900" : "bg-raised text-ink-0 ring-1 ring-inset ring-line-strong hover:bg-hover"}`;

  return (
    <>
      <PhoneBar>
        <span className="pr-1 font-mono text-xs uppercase tracking-wider text-ink-500">
          {now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "")} · {clockLabel(now.toISOString())}
        </span>
      </PhoneBar>
      <div className="grid gap-x-16 gap-y-7 pb-8 lg:grid-cols-2 lg:pb-10">
        <div className="flex min-w-0 flex-col gap-7 lg:gap-9">
          <section aria-labelledby="whos-in">
            <h2 id="whos-in" className={heading}>
              {club ? <>Who&apos;s in from {club.name}</> : <>Who&apos;s in</>}
            </h2>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              <li>
                <span className={`${tile} bg-raised ring-1 ring-line`}>
                  <Avatar src={user?.avatar_url ?? null} name={user?.username ?? "You"} size={48} />
                  <span className="text-sm font-semibold">You</span>
                </span>
              </li>
              {shown.map((p) => {
                const isOn = withIds.has(p.userId);
                return (
                  <li key={p.userId}>
                    <button type="button" aria-pressed={isOn} onClick={() => toggle(p.userId)} className={`${tile} ${isOn ? "bg-raised ring-2 ring-ink-0" : "ring-1 ring-line-strong hover:bg-hover"}`}>
                      <Avatar src={p.avatarUrl} name={p.username} size={48} />
                      <span className={`w-full truncate px-1 text-center text-sm ${isOn ? "font-semibold" : "font-medium"}`}>{p.username}</span>
                      {isOn && (
                        <span aria-hidden className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-action text-on-action">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {people.length > shown.length && (
              <button type="button" onClick={() => setEveryone(true)} className="mt-1 min-h-11 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
                Show everyone
              </button>
            )}
            <p className="mt-3 text-sm text-ink-400 text-pretty">
              {chosen.length
                ? `${who} ${chosen.length === 1 ? "gets" : "get"} a ping in your room to join.`
                : connections && !people.length
                  ? "Just you tonight. To decide with someone, follow them or start a room with them."
                  : "Just you: swipe until something's a yes. It works best with two."}
              {connections && !people.length && (
                <>
                  {" "}
                  <Link href="/app/people/find" className="font-medium text-accent underline decoration-line-input underline-offset-4">
                    Find people
                  </Link>
                </>
              )}
            </p>
          </section>

          <section aria-labelledby="how-long">
            <h2 id="how-long" className={heading}>
              How long
            </h2>
            <div className="grid gap-2" role="radiogroup" aria-labelledby="how-long">
              {DUEL_LENGTHS.map((l) => {
                const isOn = length === l.id;
                const sub = l.mediaType === "tv" ? "Series you're on, or could start" : `Done by ${clockLabel(new Date(Date.parse(start) + l.maxRuntime * 60_000).toISOString())} if you start at ${clockLabel(start)}`;
                return (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={isOn}
                    onClick={() => setLength(l.id)}
                    className={`flex min-h-15 items-center gap-3 rounded-card bg-raised px-3.5 py-2 text-left ring-inset transition-colors ${isOn ? "ring-2 ring-ink-0" : "ring-1 ring-line hover:bg-hover"}`}
                  >
                    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full ring-2 ring-inset ${isOn ? "ring-ink-0" : "ring-line-input"}`}>
                      {isOn && <span className="size-2.5 rounded-full bg-ink-0" />}
                    </span>
                    <span className="min-w-0 leading-snug">
                      <span className="block text-base font-semibold text-ink-0">{l.label}</span>
                      <span className="block text-sm text-ink-500">{sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-7 lg:gap-9">
          <section aria-labelledby="mood">
            <h2 id="mood" className={heading}>
              A mood, or a few
            </h2>
            <div className="flex flex-wrap gap-2">
              {DUEL_MOODS.map((m) => {
                const isOn = moods.has(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() =>
                      setMoods((cur) => {
                        const next = new Set(cur);
                        if (next.has(m.id)) next.delete(m.id);
                        else next.add(m.id);
                        return next;
                      })
                    }
                    className={pill(isOn)}
                  >
                    {m.label}
                  </button>
                );
              })}
              <button type="button" aria-pressed={moods.size === 0} onClick={() => setMoods(new Set())} className={pill(moods.size === 0)}>
                Surprise us
              </button>
            </div>
          </section>

          <section aria-labelledby="where">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="where" className="font-mono text-xs font-medium uppercase tracking-wider text-ink-500">
                Where
              </h2>
              <button type="button" onClick={() => setPicker(true)} className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline hover:underline-offset-4">
                {services.length ? "Change your services" : "Add your services"}
              </button>
            </div>
            {mine === undefined ? (
              <div aria-hidden className="h-14 rounded-card bg-raised" />
            ) : services.length ? (
              <div className="grid grid-cols-2 gap-2">
                {services.map((s) => {
                  const isOn = !off.has(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={isOn}
                      onClick={() =>
                        setOff((cur) => {
                          const next = new Set(cur);
                          if (next.has(s.id)) next.delete(s.id);
                          else next.add(s.id);
                          return next;
                        })
                      }
                      className={`flex min-h-14 items-center gap-2.5 rounded-card bg-raised px-3.5 py-2 text-left ring-inset transition-colors ${isOn ? "ring-2 ring-ink-0" : "ring-1 ring-line hover:bg-hover"}`}
                    >
                      <span className={`min-w-0 flex-1 text-sm font-semibold leading-tight ${isOn ? "text-ink-0" : "text-ink-500"}`}>{s.name}</span>
                      <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-media ${isOn ? "bg-action text-on-action" : "ring-2 ring-inset ring-line-input"}`}>
                        {isOn && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
            <p className="mt-3 text-sm text-ink-400 text-pretty">
              {services.length
                ? `Only titles you can play tonight, in ${country}, with what you pay for${chosen.length ? " or they do" : ""}.`
                : `You haven't said which services you have, so anything streaming in ${country} counts.`}
            </p>
          </section>
        </div>
      </div>

      {/* Start stays in reach: at the foot of the screen, above the tabs and clear of the Log button when they're there. */}
      <div className="sticky bottom-0 z-30 -mx-4 flex flex-col gap-2 border-t border-line bg-page px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:-mx-gutter md:px-gutter md:pb-5 max-md:[body:has(.tab-bar)_&]:bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] max-md:[body:has(.tab-bar)_&]:pb-4 max-md:[body:has(.tab-bar)_&]:pr-22">
        {error ? (
          <p role="alert" className="text-center text-sm text-danger">
            {error}
          </p>
        ) : (
          <p className="text-center text-sm text-ink-400">Twelve titles, about two minutes. Starting around {clockLabel(start)}.</p>
        )}
        <button type="button" onClick={() => void begin()} disabled={busy} className="btn-primary mx-auto h-13 w-full text-base disabled:opacity-60 md:max-w-80">
          {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
          <span className="truncate">{busy ? "Finding twelve…" : chosen.length ? `Start with ${who}` : "Start"}</span>
          {!busy && <ArrowRight className="size-4.5 shrink-0" aria-hidden />}
        </button>
      </div>
    </>
  );
}
