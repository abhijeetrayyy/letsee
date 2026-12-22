"use client";

import { useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { Check, Link2, Send } from "lucide-react";
import Sheet from "@components/ds/Sheet";
import Avatar from "@components/ui/Avatar";
import TitlePicker, { type PickedTitle } from "@components/ds/TitlePicker";
import { sheetFoot } from "@components/ds/sheetFoot";
import FaceGrid from "@components/rooms/FaceGrid";
import { fetchGroupRooms, type GroupRoom } from "@components/rooms/groupRooms";
import { fetchRoomList, searchPeople, type Message, type RoomPerson } from "@/lib/db/rooms";
import { pickForGroup } from "@/lib/rooms/clubVote";
import { PASS_WORDS_MAX, sendPass, type PassTitle } from "@/lib/db/passes";
import { createPassLink } from "@/lib/db/shareLinks";
import { passLinkUrl } from "@/lib/people/invite";
import { fetchSeenBy, passLabel, passNote, splitBySeen } from "@/lib/logging/seenBy";
import { formatStars } from "@/utils/ratingScale";
import { getPosterUrl } from "@/utils/imageUrl";
import { offerLink } from "@components/ds/offerLink";

/**
 * Pass a film on (board PassSheet; docs/design/RETHINK.md §6, "Give").
 *
 * Opened from a room, the person is already chosen and you pick the film.
 * Opened from a title (or a stub just printed), the film is chosen and you
 * pick who should see it next: your people who **haven't seen it**, closest
 * first, and your groups — a pass to a group goes in its talk as a pick for
 * everyone. Your people who **already have** are listed apart with their
 * stars, never as targets. One line goes with it; it's the part people
 * remember.
 *
 * **Copy a link** is for someone not on letsee (migration 108): it opens on
 * the invited door with the film and your line, for thirty days. It replaced
 * the Links page.
 */
export default function PassSheet({
  open,
  onClose,
  me,
  to,
  title,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  me: string;
  /** Fixed recipient, when opened from a room. */
  to?: RoomPerson;
  /** Fixed title, when opened from a title page. */
  title?: PassTitle;
  onSent?: (sent: Message[]) => void;
}) {
  const [picked, setPicked] = useState<PickedTitle | PassTitle | null>(title ?? null);
  const [chosen, setChosen] = useState<RoomPerson[]>(to ? [to] : []);
  const [groups, setGroups] = useState<GroupRoom[]>([]);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const [copied, setCopied] = useState(false);

  const close = () => {
    onClose();
    if (!title) setPicked(null);
    if (!to) setChosen([]);
    setGroups([]);
    setWords("");
    setCopied(false);
  };

  const send = async () => {
    if (!picked || busy || (!chosen.length && !groups.length)) return;
    setBusy(true);
    const [people, ...groupErrors] = await Promise.all([
      chosen.length ? sendPass(me, chosen.map((p) => p.id), picked, words) : Promise.resolve({ sent: [] as Message[], error: null }),
      // A group has no inbox: the pass is a message in its talk, a pick for everyone — and into the group's vote when one is open (lib/rooms/clubVote).
      ...groups.map((g) => pickForGroup(me, g.id, { itemId: String(picked.itemId), itemType: picked.itemType === "tv" ? "tv" : "movie", itemName: picked.itemName, imageUrl: picked.imageUrl ?? null }, words)),
    ]);
    setBusy(false);
    const failed = people.error ?? groupErrors.find((e) => !!e) ?? null;
    if (failed) {
      toast.error(failed);
      if (people.sent.length) onSent?.(people.sent);
      return;
    }
    const names = [...chosen.map((p) => p.username), ...groups.map((g) => g.name)];
    toast.success(names.length === 1 ? `Passed to ${names[0]}` : `Passed to ${names.length}`);
    onSent?.(people.sent);
    close();
  };

  // A pass by link (migration 108): for anyone, on letsee or not.
  const sendLink = async () => {
    if (!picked || linking) return;
    setLinking(true);
    const { token, error } = await createPassLink(
      { itemId: String(picked.itemId), itemType: picked.itemType === "tv" ? "tv" : "movie", itemName: picked.itemName, imageUrl: picked.imageUrl ?? null },
      words,
    );
    setLinking(false);
    if (!token) {
      toast.error(error ?? "Couldn't make the link.");
      return;
    }
    const url = passLinkUrl(token);
    const text = words.trim() ? `${picked.itemName} — “${words.trim()}”` : `I think you'd love ${picked.itemName}.`;
    const result = await offerLink({ title: picked.itemName, text, url }, "Link copied. It works for 30 days.");
    if (result === "copied" || result === "shared") setCopied(true);
  };

  const heading = to ? `Pass a film to ${to.username}` : picked ? `Pass ${picked.itemName}` : "Pass a film";
  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";
  const names = chosen.map((p) => p.username);
  const groupNames = groups.map((g) => g.name);

  const targets = useTargets({ on: open && !to && !!picked, me, title: picked, chosen, onChange: setChosen, groups, onGroups: setGroups });
  const canPass = chosen.length > 0 || groups.length > 0;

  return (
    <Sheet
      open={open}
      onClose={close}
      lead={
        title && !to && title.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={getPosterUrl(title.imageUrl, "w154")} alt="" className="aspect-2/3 w-10 rounded-media bg-hover object-cover" />
        ) : undefined
      }
      title={heading}
      description={to ? "It lands in your room with them, and you'll hear when they watch it." : "Who should see it next?"}
    >
      <div className="grid gap-4.5">
        {!picked ? (
          <TitlePicker onPick={setPicked} placeholder="Which film or series?" />
        ) : (
          (!title || to) && (
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={getPosterUrl(picked.imageUrl, "w154")} alt="" className="aspect-2/3 w-12 shrink-0 rounded-media bg-hover object-cover" />
              <span className="line-clamp-2 min-w-0 flex-1 font-display text-2xl font-medium leading-tight text-ink-0">{picked.itemName}</span>
              {!title && (
                <button type="button" onClick={() => setPicked(null)} className="btn-ghost h-11 text-sm">
                  Change
                </button>
              )}
            </div>
          )
        )}

        {!to && picked && targets.who}

        {picked && (
          <div className="grid gap-2">
            <label htmlFor="pass-words" className={label}>
              Add a line
            </label>
            <textarea
              id="pass-words"
              rows={2}
              maxLength={PASS_WORDS_MAX}
              value={words}
              onChange={(e) => setWords(e.target.value)}
              placeholder="Why them, why this one"
              className="min-h-19 w-full resize-none rounded-card bg-raised px-3.5 py-3 font-display text-lg leading-snug text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            {!to && <p className="text-sm text-ink-400 text-pretty">{passNote(names, groupNames)}</p>}
          </div>
        )}

        {!to && picked && targets.seen}

        {picked && !to && (
          <div className="flex items-start gap-3 rounded-card bg-page px-3.5 py-3">
            <Link2 className="mt-0.5 size-5 shrink-0 text-ink-0" aria-hidden />
            <p className="text-sm leading-snug text-ink-300 text-pretty">
              <span className="font-semibold text-ink-0">Someone not on letsee?</span> A link shows the film and your line. No account needed to open it.
            </p>
          </div>
        )}

        {picked && (
          <div className={`${sheetFoot} flex gap-2.5`}>
            {!to && (
              <button
                type="button"
                onClick={() => void sendLink()}
                disabled={linking}
                className="inline-flex h-13 shrink-0 items-center gap-2 rounded-full bg-raised px-4 text-base font-semibold text-ink-0 ring-1 ring-inset ring-ink-0 transition-colors hover:bg-hover disabled:opacity-60"
              >
                {copied ? <Check className="size-4 text-accent" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
                <span aria-live="polite">{linking ? "Making it…" : copied ? "Link copied" : "Copy a link"}</span>
              </button>
            )}
            <button type="button" onClick={() => void send()} disabled={busy || !canPass} className="btn-primary h-13 min-w-0 flex-1 px-3.5 text-base disabled:bg-active disabled:text-ink-400">
              <Send className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{busy ? "Passing…" : passLabel(names, groupNames)}</span>
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/**
 * Who it could go to: your people who haven't seen it and your groups, then
 * anyone by username; and, apart, your people who have, with their stars.
 * Nothing is read until there's a film to pass and nobody fixed to pass it to.
 */
function useTargets({
  on,
  me,
  title,
  chosen,
  onChange,
  groups,
  onGroups,
}: {
  on: boolean;
  me: string;
  title: PickedTitle | PassTitle | null;
  chosen: RoomPerson[];
  onChange: (next: RoomPerson[]) => void;
  groups: GroupRoom[];
  onGroups: (next: GroupRoom[]) => void;
}): { who: React.ReactNode; seen: React.ReactNode } {
  const { data } = useSWR(on ? ["rooms", me] : null, () => fetchRoomList(me), { revalidateOnFocus: false });
  const { data: clubs } = useSWR(on ? ["group-rooms", me] : null, () => fetchGroupRooms(me), { revalidateOnFocus: false });
  const yours = (data?.people ?? []).slice(0, 24);
  const itemId = String(title?.itemId ?? "");
  const itemType = title?.itemType === "tv" ? "tv" : "movie";
  const { data: seen } = useSWR(on && yours.length ? ["seen-by", itemType, itemId, me, yours.length] : null, () => fetchSeenBy(itemId, itemType, yours.map((p) => p.person.id)), {
    revalidateOnFocus: false,
  });
  const split = splitBySeen(
    yours.map((p) => ({ ...p.person, together: p.together })),
    seen ?? new Map(),
  );

  const [query, setQuery] = useState("");
  const { data: found } = useSWR(on && query.trim().length >= 2 ? ["people-search", me, query.trim()] : null, () => searchPeople(query, me), { revalidateOnFocus: false });
  const q = query.trim().replace(/^@/, "").toLowerCase();
  const people: (RoomPerson & { together?: number })[] = q
    ? [...split.open.filter((p) => p.username.toLowerCase().includes(q)), ...(found ?? []).filter((p) => !yours.some((y) => y.person.id === p.id))]
    : split.open.slice(0, 8);
  const list = [...chosen.filter((c) => !people.some((p) => p.id === c.id)), ...people];
  const isOn = (p: RoomPerson) => chosen.some((c) => c.id === p.id);
  const toggle = (p: RoomPerson) => onChange(isOn(p) ? chosen.filter((c) => c.id !== p.id) : [...chosen, p]);
  const groupOn = (g: GroupRoom) => groups.some((x) => x.id === g.id);
  const toggleGroup = (g: GroupRoom) => onGroups(groupOn(g) ? groups.filter((x) => x.id !== g.id) : [...groups, g]);
  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

  const inGroup = (id: string) => clubs?.find((g) => g.members.some((m) => m.userId === id))?.name;

  const row = (sel: boolean) =>
    `flex min-h-16 w-full items-center gap-3 rounded-card px-3 py-2.5 text-left ring-inset transition-colors ${sel ? "bg-page ring-2 ring-ink-0" : "bg-raised ring-1 ring-line hover:bg-hover"}`;
  const box = (sel: boolean) => (
    <span aria-hidden className={`grid size-6.5 shrink-0 place-items-center rounded-full ${sel ? "bg-action text-on-action" : "ring-2 ring-inset ring-line-input"}`}>
      {sel && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );
  const text = (name: string, sub: string | null) => (
    <span className="min-w-0 flex-1 leading-snug">
      <span className="block truncate text-base font-semibold text-ink-0">{name}</span>
      {sub && <span className="block truncate text-sm text-ink-400">{sub}</span>}
    </span>
  );

  const who = (
    <fieldset className="grid gap-1.5">
      <legend className={`${label} mb-1.5`}>Hasn&apos;t seen it</legend>
      <ul className="grid gap-1.5">
        {list.map((p) => {
          const group = inGroup(p.id);
          return (
            <li key={p.id}>
              <button type="button" aria-pressed={isOn(p)} onClick={() => toggle(p)} className={row(isOn(p))}>
                <Avatar src={p.avatarUrl} name={p.username} size={42} />
                {text(p.username, "together" in p && p.together ? "You watch together" : group ? `From ${group}` : null)}
                {box(isOn(p))}
              </button>
            </li>
          );
        })}
        {!q &&
          (clubs ?? []).slice(0, 4).map((g) => (
            <li key={`g:${g.id}`}>
              <button type="button" aria-pressed={groupOn(g)} onClick={() => toggleGroup(g)} className={row(groupOn(g))}>
                <FaceGrid people={g.members} size={42} />
                {text(g.name, "A pick for the group, in its talk")}
                {box(groupOn(g))}
              </button>
            </li>
          ))}
        {!q && list.length === 0 && !(clubs ?? []).length && <li className="py-1 text-sm text-ink-500">{data ? "Search for someone by username, or copy a link below." : "Getting your people…"}</li>}
      </ul>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Anyone else, by username"
        aria-label="Anyone else, by username"
        autoCapitalize="none"
        spellCheck={false}
        className="mt-0.5 h-11 w-full rounded-full bg-raised px-4 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      />
    </fieldset>
  );

  const already = split.seen.length > 0 && (
    <section aria-labelledby="pass-seen">
      <h3 id="pass-seen" className={`mb-1 ${label}`}>
        Already seen it
      </h3>
      <ul>
        {split.seen.slice(0, 6).map(({ person, score }) => (
          <li key={person.id} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm text-ink-300">
            <Avatar src={person.avatarUrl} name={person.username} size={34} />
            <span className="min-w-0 flex-1 truncate">
              <strong className="font-semibold text-ink-0">{person.username}</strong>{" "}
              {score != null ? (
                <>
                  gave it <span className="font-semibold text-accent">{formatStars(score)}</span>
                </>
              ) : (
                "has seen it"
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
  return { who, seen: already };
}
