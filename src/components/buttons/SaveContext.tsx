"use client";

import { useContext, useState } from "react";
import useSWR, { mutate as mutateSWR } from "swr";
import { ChevronDown, LoaderCircle } from "lucide-react";
import toast from "react-hot-toast";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import UserPrefrenceContext from "@/app/contextAPI/userPrefrence";
import PersonPicker, { type PickedPerson } from "@components/ui/PersonPicker";

/**
 * Remember (Main board, the rail): why you want to see it, when, and with whom.
 *
 * A bare "want to watch" is an intention with no plan, and intentions convert
 * about half the time; an if-then plan (when, with whom) raises follow-through
 * by d ≈ 0.65, and pleasant things get procrastinated without a deadline
 * (docs/WHY_PEOPLE_COME_BACK.md §3.4, §9 Bet 3). Letterboxd's own users ask
 * for exactly this: "I often forget why I added them."
 *
 * It's the save's own words (`save_note`, which Home's Tonight reads back), a
 * day, and a person, inside your usual people or not — the mark sheet offers
 * tonight / this weekend / someday and your closest people only. Before you've
 * saved it, writing here saves it, and the button says so. Once you've started
 * it, the note is a memory: it's shown, and what you thought goes in Takes.
 */

type SaveFor = "tonight" | "weekend" | "someday" | "date";

const FOR_OPTIONS: { value: SaveFor; label: string }[] = [
  { value: "tonight", label: "Tonight" },
  { value: "weekend", label: "This weekend" },
  { value: "date", label: "A date" },
  { value: "someday", label: "Someday" },
];

type Plan = { note: string; saveFor: SaveFor | null; forDate: string; who: PickedPerson[] };
const EMPTY: Plan = { note: "", saveFor: null, forDate: "", who: [] };

/** The card's own cache entry; the mark sheet writes the same columns, so it asks for a fresh read when it closes. */
export const rememberKey = (me: string, itemType: "movie" | "tv", itemId: string) => ["remember", me, itemType, itemId] as const;

async function fetchRemember(me: string, itemType: "movie" | "tv", itemId: string): Promise<Plan> {
  const { data: row } = await supabase
    .from("user_media_status")
    .select("save_note, save_for, save_for_date, save_with_user_id, save_with_name")
    .eq("user_id", me)
    .eq("item_id", itemId)
    .eq("item_type", itemType)
    .maybeSingle();
  if (!row) return EMPTY;
  let who: PickedPerson[] = [];
  if (row.save_with_user_id) {
    const { data: u } = await supabase.from("users").select("username, avatar_url").eq("id", row.save_with_user_id).maybeSingle();
    if (u?.username) who = [{ kind: "user", userId: row.save_with_user_id as string, username: u.username as string, avatarUrl: (u.avatar_url as string | null) ?? null }];
  } else if (row.save_with_name) {
    who = [{ kind: "name", name: row.save_with_name as string }];
  }
  return { note: (row.save_note as string | null) ?? "", saveFor: (row.save_for as SaveFor | null) ?? null, forDate: (row.save_for_date as string | null) ?? "", who };
}

function whenAndWho(p: Plan): string {
  const parts: string[] = [];
  if (p.saveFor === "tonight") parts.push("For tonight");
  else if (p.saveFor === "weekend") parts.push("For the weekend");
  else if (p.saveFor === "date" && p.forDate) parts.push(`For ${new Date(`${p.forDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`);
  else if (p.saveFor === "someday") parts.push("Someday");
  const w = p.who[0];
  if (w) parts.push(`with ${w.kind === "user" ? w.username : w.name}`);
  return parts.join(" · ");
}

export default function SaveContext({
  itemId,
  itemType,
  itemName,
  imageUrl,
  genres,
  className = "",
}: {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl?: string | null;
  genres?: string[];
  className?: string;
}) {
  const { user, status: authStatus } = useAuth();
  const me = authStatus === "ok" ? user?.id ?? null : null;
  const { getStatus, refreshPreferences, loading } = useContext(UserPrefrenceContext);
  const status = getStatus(itemId, itemType) ?? null;

  const { data: saved, mutate } = useSWR(me && !loading ? rememberKey(me, itemType, itemId) : null, () => fetchRemember(me!, itemType, itemId), { revalidateOnFocus: false });
  /** What's been typed and not saved yet; null when nothing has. */
  const [draft, setDraft] = useState<Plan | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!me || loading || !saved) return null;
  const PANEL = `rounded-card bg-raised p-5 ring-1 ring-inset ring-line ${className}`;
  const id = `${itemType}-${itemId}`;

  // Started or seen: the reason you saved it is part of the memory now.
  if (status !== null && status !== "watchlist") {
    if (!saved.note) return null;
    return (
      <section aria-labelledby={`remember-${id}`} className={PANEL}>
        <h2 id={`remember-${id}`} className="font-sans text-base font-semibold text-ink-0">
          Why you saved it
        </h2>
        <p className="mt-2 font-display text-lg leading-snug text-ink-300">“{saved.note}”</p>
      </section>
    );
  }

  const isSaved = status === "watchlist";
  // Taken off the list, its plan went with it, whatever this card read before.
  const plan = draft ?? (isSaved ? saved : EMPTY);
  const edit = (part: Partial<Plan>) => setDraft({ ...plan, ...part });
  const said = whenAndWho(plan);

  const save = async () => {
    setBusy(true);
    // "A date" with no date picked is no date: saved as nothing, shown as nothing.
    const forWhen = plan.saveFor === "date" && !plan.forDate ? null : plan.saveFor;
    const person = plan.who[0] ?? null;
    try {
      const res = await fetch("/api/user-media-status", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId,
          itemType,
          status: "watchlist",
          name: itemName,
          imgUrl: imageUrl ?? "",
          genres: genres ?? [],
          saveNote: plan.note,
          saveFor: forWhen,
          saveForDate: forWhen === "date" ? plan.forDate : "",
          saveWithUserId: person?.kind === "user" ? person.userId : "",
          saveWithName: person?.kind === "name" ? person.name : "",
        }),
      });
      if (!res.ok) throw new Error("not saved");
      await mutate({ ...plan, saveFor: forWhen, forDate: forWhen === "date" ? plan.forDate : "" }, { revalidate: false });
      // The mark sheet and "tonight's shortlist" read the same plan under their own key.
      void mutateSWR(["save-plan", me, itemType, itemId]);
      if (!isSaved) await refreshPreferences();
      setDraft(null);
      setOpen(false);
      toast.success(isSaved ? "Saved" : "Added to Watch later, with your note");
    } catch {
      // Our words, never the browser's ("Failed to fetch").
      toast.error("That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const chip = (on: boolean) =>
    `inline-flex min-h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors ${on ? "bg-inverse text-ink-900" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"}`;

  return (
    <section aria-labelledby={`remember-${id}`} className={PANEL}>
      <h2 id={`remember-${id}`} className="font-sans text-base font-semibold text-ink-0">
        Remember
      </h2>
      <label htmlFor={`save-why-${id}`} className="mt-2.5 block text-sm text-ink-400">
        A note for future you
      </label>
      <textarea
        id={`save-why-${id}`}
        value={plan.note}
        onChange={(e) => edit({ note: e.target.value })}
        rows={2}
        maxLength={280}
        placeholder="Why you want to see it, who to see it with…"
        className="mt-2 block w-full resize-y rounded-control border border-line-input bg-raised px-3 py-2.5 text-sm text-ink-0 placeholder:text-ink-500 focus-visible:ring-2 focus-visible:ring-focus"
      />

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={`save-plan-${id}`}
        className="-mb-2 mt-1 flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm text-ink-400 transition-colors hover:text-ink-0"
      >
        <span className="min-w-0 truncate">{said || "When, and who with"}</span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id={`save-plan-${id}`} className="mt-3 grid gap-4">
          <div role="group" aria-labelledby={`save-for-${id}`} className="grid gap-2">
            <span id={`save-for-${id}`} className={label}>
              Save it for
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {FOR_OPTIONS.map((o) => (
                <button key={o.value} type="button" aria-pressed={plan.saveFor === o.value} onClick={() => edit({ saveFor: plan.saveFor === o.value ? null : o.value })} className={chip(plan.saveFor === o.value)}>
                  {o.label}
                </button>
              ))}
            </div>
            {plan.saveFor === "date" && (
              <input
                type="date"
                aria-label="Which day"
                value={plan.forDate}
                onChange={(e) => edit({ forDate: e.target.value })}
                className="min-h-11 justify-self-start rounded-control border border-line-input bg-raised px-3 text-sm text-ink-0 focus-visible:ring-2 focus-visible:ring-focus"
              />
            )}
          </div>
          <div className="grid gap-2">
            <p className={label}>With, or on the word of</p>
            <PersonPicker value={plan.who} onChange={(who) => edit({ who })} multiple={false} placeholder="Who told you, or who you’ll watch it with" />
          </div>
        </div>
      )}

      {draft && (
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setOpen(false);
            }}
            disabled={busy}
            className="btn-ghost min-h-11 disabled:opacity-60"
          >
            Cancel
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} aria-busy={busy} className="btn-secondary min-h-11 disabled:opacity-60">
            {busy && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {isSaved ? "Save" : "Save it for later"}
          </button>
        </div>
      )}
    </section>
  );
}
