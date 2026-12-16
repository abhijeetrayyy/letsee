"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Plus, X } from "lucide-react";
import Avatar from "@components/ui/Avatar";
import { useAuth } from "@/app/contextAPI/AuthProvider";
import { fetchRecipients } from "@/lib/db/recipients";

/**
 * Pick people: those you follow first, anyone by username after, and a plain
 * name for someone who is not here. Used wherever a viewing or a save needs
 * a "who".
 *
 * `fetchRecipients` ranks mutuals, then follows, then the rest, and leaves
 * out people you've blocked — so the same list that decides who you can send
 * a title to decides who you can name on one. Read in the browser.
 */

export type PickedPerson =
  | { kind: "user"; userId: string; username: string; avatarUrl: string | null }
  | { kind: "name"; name: string };

export function pickedKey(p: PickedPerson): string {
  return p.kind === "user" ? `u:${p.userId}` : `n:${p.name.toLowerCase()}`;
}

export function pickedLabel(p: PickedPerson): string {
  return p.kind === "user" ? p.username : p.name;
}

type Result = { id: string; username: string; avatarUrl: string | null };

export default function PersonPicker({
  value,
  onChange,
  multiple = true,
  placeholder = "A username, or just a name",
  autoFocus = false,
}: {
  value: PickedPerson[];
  onChange: (next: PickedPerson[]) => void;
  multiple?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);
  const { user } = useAuth();
  const me = user?.id ?? null;

  useEffect(() => {
    if (!focused || !me) return;
    const q = query.trim();
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const body = await fetchRecipients(me, q);
        if (cancelled) return;
        setResults([...body.connections, ...(q ? body.others : [])].slice(0, 8));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [focused, query, me]);

  const add = (p: PickedPerson) => {
    const k = pickedKey(p);
    if (value.some((v) => pickedKey(v) === k)) return;
    onChange(multiple ? [...value, p] : [p]);
    setQuery("");
  };
  const remove = (k: string) => onChange(value.filter((v) => pickedKey(v) !== k));

  const chosen = value;
  const showInput = multiple || value.length === 0;

  return (
    <div>
      {chosen.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {chosen.map((p) => (
            <span
              key={pickedKey(p)}
              className="inline-flex items-center gap-1.5 rounded-full bg-raised py-1 pl-1 pr-1 text-sm text-ink-0 ring-1 ring-inset ring-line-strong"
            >
              <Avatar src={p.kind === "user" ? p.avatarUrl : null} name={pickedLabel(p)} size="xs" />
              {pickedLabel(p)}
              <button
                type="button"
                onClick={() => remove(pickedKey(p))}
                aria-label={`Remove ${pickedLabel(p)}`}
                className="inline-flex size-6 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-ink-0"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      {showInput && (
        <div className="relative">
          <input
            value={query}
            autoFocus={autoFocus}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const q = query.trim();
              if (!q) return;
              const exact = results.find((r) => r.username.toLowerCase() === q.toLowerCase());
              if (exact) add({ kind: "user", userId: exact.id, username: exact.username, avatarUrl: exact.avatarUrl });
              else add({ kind: "name", name: q.slice(0, 60) });
            }}
            placeholder={placeholder}
            maxLength={60}
            className="min-h-11 w-full rounded-control bg-page px-3 text-sm text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
          {focused && (results.length > 0 || query.trim()) && (
            <ul className="absolute left-0 right-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-card border border-line-strong bg-overlay p-1 shadow-lg">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add({ kind: "user", userId: r.id, username: r.username, avatarUrl: r.avatarUrl })}
                    className="flex min-h-10 w-full items-center gap-2 rounded-control px-2.5 text-left text-sm text-ink-200 transition-colors hover:bg-hover hover:text-ink-0"
                  >
                    <Avatar src={r.avatarUrl} name={r.username} size="xs" />
                    {r.username}
                  </button>
                </li>
              ))}
              {query.trim() && (
                <li>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add({ kind: "name", name: query.trim().slice(0, 60) })}
                    className="flex min-h-10 w-full items-center gap-2 rounded-control px-2.5 text-left text-sm text-ink-400 transition-colors hover:bg-hover hover:text-ink-0"
                  >
                    <Plus className="size-4 shrink-0" aria-hidden /> Add “{query.trim()}” as a name
                  </button>
                </li>
              )}
              {searching && (
                <li role="status" className="flex min-h-8 items-center px-2.5 text-ink-500">
                  <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                  <span className="sr-only">Looking for people</span>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
