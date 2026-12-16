"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, LoaderCircle } from "lucide-react";
import toast from "react-hot-toast";
import { supabase } from "@/utils/supabase/client";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import PersonPicker, { type PickedPerson } from "@components/ui/PersonPicker";

/**
 * A save has a why, a when and a who.
 *
 * A bare "want to watch" is an intention with no plan, and intentions convert
 * about half the time; an if-then plan (when, with whom) raises follow-through
 * by d ≈ 0.65, and pleasant things get procrastinated without a deadline
 * (docs/WHY_PEOPLE_COME_BACK.md §3.4, §9 Bet 3). Letterboxd's own users ask
 * for exactly this: "I often forget why I added them."
 *
 * The tap that saves stays one tap. This appears *after* it, beneath the
 * marks on a title page, as a line you can fill in or ignore. All three
 * fields are optional; each is written only when touched, so nothing here can
 * blank a note typed earlier.
 *
 * Kept beside ds/MarkSheet rather than folded into it: on a title page
 * Watch later is one tap (ds/MarkTiles) and no sheet opens, and this is the
 * only place the save's own words (`save_note`, which Home's Tonight hero
 * reads back), a particular day, and someone outside your usual people can
 * be written. MarkSheet offers tonight / this weekend / someday and your
 * closest people only.
 */

type SaveFor = "tonight" | "weekend" | "someday" | "date";

const FOR_OPTIONS: { value: SaveFor; label: string }[] = [
  { value: "tonight", label: "Tonight" },
  { value: "weekend", label: "This weekend" },
  { value: "date", label: "A date" },
  { value: "someday", label: "Someday" },
];

type Row = {
  save_note: string | null;
  save_for: string | null;
  save_for_date: string | null;
  save_with_user_id: string | null;
  save_with_name: string | null;
};

export default function SaveContext({
  itemId,
  itemType,
  itemName,
  imageUrl,
  genres,
}: {
  itemId: string;
  itemType: "movie" | "tv";
  itemName: string;
  imageUrl?: string | null;
  genres?: string[];
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [saveFor, setSaveFor] = useState<SaveFor | null>(null);
  const [forDate, setForDate] = useState("");
  const [who, setWho] = useState<PickedPerson[]>([]);
  /** What's saved, so Cancel puts the form back instead of showing edits as if they'd saved. */
  const saved = useRef<{ note: string; saveFor: SaveFor | null; forDate: string; who: PickedPerson[] }>({ note: "", saveFor: null, forDate: "", who: [] });

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("user_media_status")
        .select("save_note, save_for, save_for_date, save_with_user_id, save_with_name")
        .eq("user_id", userId)
        .eq("item_id", itemId)
        .eq("item_type", itemType)
        .maybeSingle();
      if (cancelled) return;
      const row = (data ?? null) as Row | null;
      setNote(row?.save_note ?? "");
      setSaveFor((row?.save_for as SaveFor | null) ?? null);
      setForDate(row?.save_for_date ?? "");
      let person: PickedPerson | null = null;
      if (row?.save_with_user_id) {
        const { data: u } = await supabase
          .from("users")
          .select("username, avatar_url")
          .eq("id", row.save_with_user_id)
          .maybeSingle();
        if (cancelled) return;
        if (u?.username) person = { kind: "user", userId: row.save_with_user_id, username: u.username, avatarUrl: u.avatar_url ?? null };
      } else if (row?.save_with_name) {
        person = { kind: "name", name: row.save_with_name };
      }
      setWho(person ? [person] : []);
      // What's saved, in one go: Cancel puts back exactly this, the person included.
      saved.current = {
        note: row?.save_note ?? "",
        saveFor: (row?.save_for as SaveFor | null) ?? null,
        forDate: row?.save_for_date ?? "",
        who: person ? [person] : [],
      };
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, itemId, itemType]);

  if (!userId) return null;

  const summary = (() => {
    const parts: string[] = [];
    if (saveFor === "tonight") parts.push("for tonight");
    else if (saveFor === "weekend") parts.push("for the weekend");
    else if (saveFor === "date" && forDate) parts.push(`for ${new Date(`${forDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`);
    else if (saveFor === "someday") parts.push("someday");
    if (who[0]) parts.push(`with ${who[0].kind === "user" ? who[0].username : who[0].name}`);
    if (note) parts.push(`“${note}”`);
    return parts.join(" · ");
  })();

  const cancel = () => {
    setNote(saved.current.note);
    setSaveFor(saved.current.saveFor);
    setForDate(saved.current.forDate);
    setWho(saved.current.who);
    setOpen(false);
  };

  const save = async () => {
    setBusy(true);
    // "A date" with no date picked is no date: saved as nothing, shown as nothing.
    const forWhen = saveFor === "date" && !forDate ? null : saveFor;
    try {
      const person = who[0] ?? null;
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
          saveNote: note,
          saveFor: forWhen,
          saveForDate: forWhen === "date" ? forDate : "",
          saveWithUserId: person?.kind === "user" ? person.userId : "",
          saveWithName: person?.kind === "name" ? person.name : "",
        }),
      });
      if (!res.ok) throw new Error("not saved");
      setSaveFor(forWhen);
      saved.current = { note, saveFor: forWhen, forDate: forWhen === "date" ? forDate : "", who };
      setOpen(false);
      toast.success("Saved");
    } catch {
      // Our words, never the browser's ("Failed to fetch").
      toast.error("That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const input =
    "min-h-11 rounded-control border border-line-input bg-page px-3 text-sm text-ink-0 placeholder:text-ink-500 focus-visible:ring-2 focus-visible:ring-focus";
  const chip = (on: boolean) =>
    `inline-flex min-h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors ${
      on ? "bg-action text-on-action" : "text-ink-300 ring-1 ring-inset ring-line-input hover:bg-hover hover:text-ink-0"
    }`;

  return (
    <div className="rounded-card bg-raised px-4 py-3 ring-1 ring-inset ring-line">
      {!open ? (
        <div className="flex min-h-9 items-center gap-3">
          <Bookmark className="size-4 shrink-0 text-ink-500" aria-hidden />
          {!loaded ? (
            // The line's own shape until the plan is read.
            <span aria-hidden className="h-3 w-40 rounded-full bg-hover" />
          ) : (
            <span className="min-w-0 flex-1 truncate text-sm text-ink-300">{summary || "Saved. Why, and when?"}</span>
          )}
          <button type="button" onClick={() => setOpen(true)} disabled={!loaded} className="btn-secondary ml-auto min-h-9 shrink-0 disabled:opacity-60">
            {summary ? "Edit" : "Add a plan"}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 py-1">
          <div className="grid gap-2">
            <label htmlFor={`save-why-${itemType}-${itemId}`} className={label}>
              Why this one
            </label>
            <input
              id={`save-why-${itemType}-${itemId}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={280}
              placeholder="“Priya said it’s like Columbo”"
              className={`${input} w-full`}
            />
          </div>
          <div role="group" aria-labelledby={`save-for-${itemType}-${itemId}`} className="grid gap-2">
            <span id={`save-for-${itemType}-${itemId}`} className={label}>
              Save it for
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {FOR_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={saveFor === o.value}
                  onClick={() => setSaveFor(saveFor === o.value ? null : o.value)}
                  className={chip(saveFor === o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {saveFor === "date" && (
              <input
                type="date"
                aria-label="Which day"
                value={forDate}
                onChange={(e) => setForDate(e.target.value)}
                className={`${input} justify-self-start`}
              />
            )}
          </div>
          <div className="grid gap-2">
            <p className={label}>With, or on the word of</p>
            <PersonPicker value={who} onChange={setWho} multiple={false} placeholder="Who told you, or who you’ll watch it with" />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={cancel} disabled={busy} className="btn-ghost min-h-9 disabled:opacity-60">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={busy} aria-busy={busy} className="btn-primary min-h-9 disabled:opacity-60">
              {busy && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
