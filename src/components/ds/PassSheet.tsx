"use client";

import { useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { Check, Link2, Send, Users } from "lucide-react";
import Sheet from "@components/ds/Sheet";
import Avatar from "@components/ui/Avatar";
import TitlePicker, { type PickedTitle } from "@components/ds/TitlePicker";
import { fetchRoomList, searchPeople, type Message, type RoomPerson } from "@/lib/db/rooms";
import { fetchMyClubs, type Club } from "@/lib/db/social";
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
  const [groups, setGroups] = useState<Club[]>([]);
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

  return (
    <Sheet open={open} onClose={close} title={heading} description={to ? "It lands in your room with them, and you'll hear when they watch it." : "Who should see it next?"}>
      <div className="grid gap-5">
        {!picked ? (
          <TitlePicker onPick={setPicked} placeholder="Which film or series?" />
        ) : (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={getPosterUrl(picked.imageUrl, "w92")} alt="" className="aspect-2/3 w-11 shrink-0 rounded-media bg-hover object-cover" />
            <span className="min-w-0 flex-1 truncate font-display text-lg text-ink-0">{picked.itemName}</span>
            {!title && (
              <button type="button" onClick={() => setPicked(null)} className="h-11 rounded-full px-3 text-sm text-ink-400 hover:bg-hover hover:text-ink-0">
                Change
              </button>
            )}
          </div>
        )}

        {!to && picked && <Targets me={me} title={picked} chosen={chosen} onChange={setChosen} groups={groups} onGroups={setGroups} />}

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
              className="w-full resize-none rounded-control bg-raised px-3.5 py-3 font-display text-base italic text-ink-0 ring-1 ring-inset ring-line-input placeholder:not-italic placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            {!to && <p className="text-xs text-ink-500">{passNote(names, groupNames)}</p>}
          </div>
        )}

        {picked && !to && (
          <div className="flex items-start gap-3 rounded-card bg-raised-2 p-3.5 ring-1 ring-inset ring-line">
            <Link2 className="mt-0.5 size-5 shrink-0 text-ink-0" aria-hidden />
            <p className="text-sm text-ink-400">
              <span className="font-semibold text-ink-0">Someone not on letsee?</span> A link shows the film and your line. No account needed to open it.
            </p>
          </div>
        )}

        {picked && (
          <div className={`grid gap-2.5 ${to ? "" : "grid-cols-5"}`}>
            {!to && (
              <button type="button" onClick={() => void sendLink()} disabled={linking} className="btn-secondary col-span-2 h-12 text-sm disabled:opacity-60">
                {copied ? <Check className="size-4 text-accent" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
                <span aria-live="polite">{linking ? "Making it…" : copied ? "Link copied" : "Copy a link"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy || (!chosen.length && !groups.length)}
              className={`btn-primary h-12 text-base disabled:bg-active disabled:text-ink-400 ${to ? "w-full" : "col-span-3"}`}
            >
              <Send className="size-4" aria-hidden />
              {busy ? "Passing…" : passLabel(names, groupNames)}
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
 */
function Targets({
  me,
  title,
  chosen,
  onChange,
  groups,
  onGroups,
}: {
  me: string;
  title: PickedTitle | PassTitle;
  chosen: RoomPerson[];
  onChange: (next: RoomPerson[]) => void;
  groups: Club[];
  onGroups: (next: Club[]) => void;
}) {
  const { data } = useSWR(["rooms", me], () => fetchRoomList(me), { revalidateOnFocus: false });
  const { data: clubs } = useSWR(["my-clubs", me], () => fetchMyClubs(me), { revalidateOnFocus: false });
  const yours = (data?.people ?? []).slice(0, 24);
  const itemId = String(title.itemId);
  const itemType = title.itemType === "tv" ? "tv" : "movie";
  const { data: seen } = useSWR(yours.length ? ["seen-by", itemType, itemId, me, yours.length] : null, () => fetchSeenBy(itemId, itemType, yours.map((p) => p.person.id)), {
    revalidateOnFocus: false,
  });
  const split = splitBySeen(
    yours.map((p) => ({ ...p.person, together: p.together })),
    seen ?? new Map(),
  );

  const [query, setQuery] = useState("");
  const { data: found } = useSWR(query.trim().length >= 2 ? ["people-search", me, query.trim()] : null, () => searchPeople(query, me), { revalidateOnFocus: false });
  const q = query.trim().replace(/^@/, "").toLowerCase();
  const people: (RoomPerson & { together?: number })[] = q
    ? [...split.open.filter((p) => p.username.toLowerCase().includes(q)), ...(found ?? []).filter((p) => !yours.some((y) => y.person.id === p.id))]
    : split.open.slice(0, 8);
  const list = [...chosen.filter((c) => !people.some((p) => p.id === c.id)), ...people];
  const isOn = (p: RoomPerson) => chosen.some((c) => c.id === p.id);
  const toggle = (p: RoomPerson) => onChange(isOn(p) ? chosen.filter((c) => c.id !== p.id) : [...chosen, p]);
  const groupOn = (g: Club) => groups.some((x) => x.id === g.id);
  const toggleGroup = (g: Club) => onGroups(groupOn(g) ? groups.filter((x) => x.id !== g.id) : [...groups, g]);
  const label = "font-mono text-xs font-medium uppercase tracking-wider text-ink-500";

  const row = (on: boolean) =>
    `flex w-full items-center gap-3 rounded-card px-3 py-2.5 text-left transition-colors ${on ? "bg-raised-2 ring-2 ring-inset ring-ink-0" : "bg-raised ring-1 ring-inset ring-line hover:bg-hover"}`;
  const box = (on: boolean) => (
    <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-md ${on ? "bg-action text-on-action" : "ring-2 ring-inset ring-line-input"}`}>
      {on && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );

  return (
    <>
      <fieldset className="grid gap-2">
        <legend className={`${label} mb-2`}>Hasn&apos;t seen it</legend>
        <ul className="grid gap-2">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" aria-pressed={isOn(p)} onClick={() => toggle(p)} className={row(isOn(p))}>
                <Avatar src={p.avatarUrl} name={p.username} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-medium text-ink-0">{p.username}</span>
                  {"together" in p && p.together ? <span className="block text-xs text-ink-500">You watch together</span> : null}
                </span>
                {box(isOn(p))}
              </button>
            </li>
          ))}
          {!q &&
            (clubs ?? []).slice(0, 4).map((g) => (
              <li key={`g:${g.id}`}>
                <button type="button" aria-pressed={groupOn(g)} onClick={() => toggleGroup(g)} className={row(groupOn(g))}>
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-hover text-ink-0 ring-1 ring-inset ring-line-strong">
                    <Users className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-ink-0">{g.name}</span>
                    <span className="block text-xs text-ink-500">Goes in the group&apos;s talk as a pick</span>
                  </span>
                  {box(groupOn(g))}
                </button>
              </li>
            ))}
          {!q && list.length === 0 && !(clubs ?? []).length && (
            <li className="py-1 text-sm text-ink-500">{data ? "Search for someone by username, or copy a link below." : "Getting your people…"}</li>
          )}
        </ul>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Anyone else, by username"
          aria-label="Anyone else, by username"
          className="h-11 w-full rounded-control bg-raised px-3.5 text-base text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
      </fieldset>

      {split.seen.length > 0 && (
        <section aria-labelledby="pass-seen" className="grid gap-2">
          <h3 id="pass-seen" className={label}>
            Already seen it
          </h3>
          <ul className="grid gap-1.5">
            {split.seen.slice(0, 6).map(({ person, score }) => (
              <li key={person.id} className="flex items-center gap-3 text-sm text-ink-400">
                <Avatar src={person.avatarUrl} name={person.username} size={28} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold text-ink-0">{person.username}</span> {score != null ? <>gave it <span className="font-medium text-accent">{formatStars(score)}</span></> : "has seen it"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
