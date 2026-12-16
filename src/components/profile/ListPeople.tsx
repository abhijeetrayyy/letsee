"use client";

import { useState } from "react";
import Link from "@components/ui/AppLink";
import { UserPlus, X } from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "@components/ui/Avatar";
import PersonPicker, { type PickedPerson } from "@components/ui/PersonPicker";

/**
 * Who keeps a list with its owner, and — for the owner — how to bring
 * somebody else onto it or take them off. The page reads the keepers itself
 * (in the browser, `user_list_collaborators` is readable by anyone who can
 * see the list) and hands them in; adding and removing still go through
 * `/api/user-lists/[id]/collaborators`, which RLS backs.
 */
type Collaborator = { id: string; username: string; avatarUrl: string | null };

export default function ListPeople({
  listId,
  isOwner,
  collaborators,
  onChanged,
}: {
  listId: number;
  isOwner: boolean;
  collaborators: Collaborator[];
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<PickedPerson[]>([]);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const person = picked[0];
    if (!person || person.kind !== "user") return;
    setBusy(true);
    try {
      const res = await fetch(`/api/user-lists/${listId}/collaborators`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: person.userId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Couldn't add them");
      }
      toast.success(`${person.username} can add to this list now`);
      setPicked([]);
      setAdding(false);
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Collaborator) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/user-lists/${listId}/collaborators?userId=${encodeURIComponent(c.id)}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Couldn't take them off the list");
      onChanged();
      toast(
        (t) => (
          <span className="flex items-center gap-3">
            {c.username} can&apos;t add to it any more
            <button
              type="button"
              className="rounded-full px-3 py-1 font-medium ring-1 ring-inset ring-line-input"
              onClick={async () => {
                toast.dismiss(t.id);
                const back = await fetch(`/api/user-lists/${listId}/collaborators`, {
                  method: "POST",
                  credentials: "include",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ userId: c.id }),
                }).catch(() => null);
                if (!back?.ok) toast.error("Couldn't add them back.");
                onChanged();
              }}
            >
              Undo
            </button>
          </span>
        ),
        { duration: 6000 },
      );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!isOwner && !collaborators.length) return null;

  return (
    <div className="flex flex-col gap-3">
      {collaborators.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {collaborators.map((p) => (
            <li key={p.id} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-page py-1 pl-1 pr-2 text-sm text-ink-200 ring-1 ring-inset ring-line">
              <Avatar src={p.avatarUrl} name={p.username} size="xs" />
              <Link href={`/app/profile/${encodeURIComponent(p.username)}`} className="hover:text-ink-0">
                {p.username}
              </Link>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => void remove(p)}
                  disabled={busy}
                  aria-label={`Take ${p.username} off this list`}
                  className="grid size-8 place-items-center rounded-full text-ink-500 hover:bg-hover hover:text-ink-0"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {isOwner && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex h-11 items-center gap-2 self-start rounded-full px-4 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-input transition-colors hover:bg-hover hover:text-ink-0"
        >
          <UserPlus className="size-4" aria-hidden /> Invite someone to add with you
        </button>
      )}
      {isOwner && adding && (
        <div className="w-full max-w-sheet space-y-2">
          <PersonPicker value={picked} onChange={setPicked} multiple={false} placeholder="Their username" />
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void add()} disabled={busy || picked[0]?.kind !== "user"} className="btn-primary min-h-11 disabled:opacity-50">
              Add to this list
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setPicked([]);
              }}
              className="btn-ghost min-h-11"
            >
              Cancel
            </button>
          </div>
          <p className="text-xs text-ink-500">They can add, note and remove titles. Only you can change the list itself.</p>
        </div>
      )}
    </div>
  );
}
