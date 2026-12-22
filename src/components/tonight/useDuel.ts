"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/utils/supabase/client";
import { roomEventOf, tonightLockedRow, type DeckCard, type EventTitle } from "@/lib/rooms/events";
import type { DuelVote } from "@/lib/rooms/duel";

/**
 * One Decide duel, read and written in the browser under RLS
 * (`watch_session_participants_read`, `watch_session_votes_self_write`,
 * `watch_sessions_owner_write`, `messages_insert_sender`). No route: the
 * server's only part was building the deck (POST /api/tonight).
 *
 * The others' progress is read only while this screen is open and in front:
 * every few seconds while the tab is visible, never in the background, and
 * not at all once the night is locked or after a quiet spell (then "Check
 * again" reads once more). `watch_session_votes` isn't on the realtime
 * publication, so this is a small poll rather than a socket.
 */
export type DuelPerson = { id: string; username: string; avatarUrl: string | null };
export type DuelSession = {
  id: number;
  createdBy: string;
  decided: { id: string; type: "movie" | "tv" } | null;
};
export type DuelLock = { by: string; title: EventTitle; start: string | null; messageIds: string[] };

const POLL_MS = 5000;
/** Stop asking after this long without anything changing. */
const QUIET_MS = 15 * 60_000;

export const deckStoreKey = (id: number) => `letsee:decide:${id}`;

export function rememberDeck(id: number, deck: DeckCard[], start: string | null) {
  try {
    window.sessionStorage.setItem(deckStoreKey(id), JSON.stringify({ deck, start }));
  } catch {
    // The nudge carries it too; the creator falls back to the one they sent.
  }
}

function storedDeck(id: number): { deck: DeckCard[]; start: string | null } | null {
  try {
    const raw = window.sessionStorage.getItem(deckStoreKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { deck?: DeckCard[]; start?: string | null };
    return Array.isArray(parsed.deck) && parsed.deck.length ? { deck: parsed.deck, start: parsed.start ?? null } : null;
  } catch {
    return null;
  }
}

/** The deck as the nudge carried it: one you received, or one you sent. */
async function deckFromNudge(id: number, me: string): Promise<{ deck: DeckCard[]; start: string | null } | null> {
  const { data } = await supabase
    .from("messages")
    .select("id, sender_id, recipient_id, content, message_type, metadata, created_at")
    .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
    .eq("metadata->>event", "nudge")
    .eq("metadata->>session", String(id))
    .order("created_at", { ascending: false })
    .limit(1);
  const row = data?.[0];
  const ev = row ? roomEventOf(row) : null;
  return ev?.kind === "decide" && ev.deck.length ? { deck: ev.deck, start: ev.start } : null;
}

async function readVotes(id: number): Promise<DuelVote[] | null> {
  const { data, error } = await supabase.from("watch_session_votes").select("user_id, item_id, item_type, vote, created_at").eq("session_id", id).limit(500);
  return error ? null : ((data ?? []) as DuelVote[]);
}

async function readSession(id: number): Promise<DuelSession | null> {
  const { data } = await supabase.from("watch_sessions").select("id, created_by, decided_item_id, decided_item_type").eq("id", id).maybeSingle();
  if (!data) return null;
  return {
    id: Number(data.id),
    createdBy: data.created_by as string,
    decided: data.decided_item_id ? { id: String(data.decided_item_id), type: data.decided_item_type === "tv" ? "tv" : "movie" } : null,
  };
}

/** Whether anyone already locked this night in (their message in one of your rooms). */
export async function findLock(id: number, me: string): Promise<DuelLock | null> {
  const { data } = await supabase
    .from("messages")
    .select("id, sender_id, recipient_id, content, message_type, metadata, created_at")
    .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
    .eq("metadata->>event", "tonight_locked")
    .eq("metadata->>session", String(id))
    .order("created_at", { ascending: false })
    .limit(8);
  const rows = data ?? [];
  const first = rows[0];
  const ev = first ? roomEventOf(first) : null;
  if (!first || ev?.kind !== "tonight_locked") return null;
  return { by: first.sender_id as string, title: ev.title, start: ev.start, messageIds: rows.filter((r) => r.sender_id === me).map((r) => String(r.id)) };
}

export function useDuel(sessionId: number, me: string | null) {
  const [state, setState] = useState<"loading" | "missing" | "no-deck" | "ready">("loading");
  const [session, setSession] = useState<DuelSession | null>(null);
  const [people, setPeople] = useState<DuelPerson[]>([]);
  const [deck, setDeck] = useState<DeckCard[]>([]);
  const [start, setStart] = useState<string | null>(null);
  const [votes, setVotes] = useState<DuelVote[]>([]);
  const [quiet, setQuiet] = useState(false);
  const [paused, setPaused] = useState(false);
  const lastChange = useRef(0);
  const signature = useRef("");
  /** Goes up as your own answers are written: a read that was already on its way doesn't know about them. */
  const answers = useRef(0);

  useEffect(() => {
    if (!me || !Number.isInteger(sessionId)) return;
    let alive = true;
    lastChange.current = Date.now();
    void (async () => {
      const [s, members] = await Promise.all([
        readSession(sessionId),
        supabase
          .from("watch_session_participants")
          .select("user_id")
          .eq("session_id", sessionId)
          .then(({ data }) => (data ?? []).map((r) => r.user_id as string)),
      ]);
      if (!alive) return;
      if (!s || !members.includes(me)) {
        setState("missing");
        return;
      }
      const [{ data: users }, given, v] = await Promise.all([
        supabase.from("users").select("id, username, avatar_url").in("id", members),
        Promise.resolve(storedDeck(sessionId)).then((d) => d ?? deckFromNudge(sessionId, me)),
        readVotes(sessionId),
      ]);
      if (!alive) return;
      const byId = new Map((users ?? []).filter((u) => u.username).map((u) => [u.id as string, { id: u.id as string, username: u.username as string, avatarUrl: (u.avatar_url as string | null) ?? null }]));
      // You first, then the others in the order they were added.
      setPeople([me, ...members.filter((m) => m !== me)].map((id) => byId.get(id)).filter((p): p is DuelPerson => !!p));
      setSession(s);
      setVotes(v ?? []);
      if (!given) {
        setState("no-deck");
        return;
      }
      setDeck(given.deck);
      setStart(given.start);
      setState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [sessionId, me]);

  const refresh = useCallback(async () => {
    const before = answers.current;
    const [v, s] = await Promise.all([readVotes(sessionId), readSession(sessionId)]);
    if (v) {
      const sig = v.map((x) => `${x.user_id}:${x.item_id}:${x.vote}`).sort().join("|") + (s?.decided?.id ?? "");
      if (sig !== signature.current) {
        signature.current = sig;
        lastChange.current = Date.now();
      }
      const stale = answers.current !== before;
      setVotes((cur) => (stale ? [...v.filter((x) => x.user_id !== me), ...cur.filter((x) => x.user_id === me)] : v));
    }
    if (s) setSession(s);
  }, [sessionId, me]);

  // The poll: visible tab only, until paused (locked) or quiet.
  useEffect(() => {
    if (state !== "ready" || paused || quiet || people.length < 2) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const go = () => {
      stop();
      if (document.visibilityState !== "visible") return;
      timer = setInterval(() => {
        if (Date.now() - lastChange.current > QUIET_MS) {
          stop();
          setQuiet(true);
          return;
        }
        void refresh();
      }, POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
      go();
    };
    go();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [state, paused, quiet, people.length, refresh]);

  const checkAgain = useCallback(() => {
    lastChange.current = Date.now();
    setQuiet(false);
    void refresh();
  }, [refresh]);

  /** Your verdict on a card: written straight to the session, shown at once. */
  const vote = useCallback(
    async (card: DeckCard, verdict: "in" | "out"): Promise<boolean> => {
      if (!me) return false;
      const at = new Date().toISOString();
      answers.current += 1;
      setVotes((cur) => [...cur.filter((v) => !(v.user_id === me && v.item_id === card.id)), { user_id: me, item_id: card.id, item_type: card.type, vote: verdict, created_at: at }]);
      const { error } = await supabase
        .from("watch_session_votes")
        .upsert({ session_id: sessionId, user_id: me, item_id: card.id, item_type: card.type, vote: verdict }, { onConflict: "session_id,user_id,item_id" });
      answers.current += 1;
      if (error) {
        setVotes((cur) => cur.filter((v) => !(v.user_id === me && v.item_id === card.id)));
        return false;
      }
      lastChange.current = Date.now();
      return true;
    },
    [me, sessionId],
  );

  /** Undo a verdict: the row goes, as if you'd never answered. */
  const unvote = useCallback(
    async (card: DeckCard): Promise<boolean> => {
      if (!me) return false;
      answers.current += 1;
      setVotes((cur) => cur.filter((v) => !(v.user_id === me && v.item_id === card.id)));
      const { error } = await supabase.from("watch_session_votes").delete().eq("session_id", sessionId).eq("user_id", me).eq("item_id", card.id);
      answers.current += 1;
      return !error;
    },
    [me, sessionId],
  );

  /**
   * Lock it in: the night is stamped on the session (only its creator can,
   * under RLS) and a `tonight_locked` message goes into your room with each
   * of the others. Returns the messages, so Undo can take them back.
   */
  const lock = useCallback(
    async (card: DeckCard, at: string): Promise<{ ok: boolean; messageIds: string[] }> => {
      if (!me || !session) return { ok: false, messageIds: [] };
      if (session.createdBy === me) {
        const { error } = await supabase
          .from("watch_sessions")
          .update({ decided_item_id: card.id, decided_item_type: card.type, decided_at: new Date().toISOString() })
          .eq("id", session.id);
        if (error) return { ok: false, messageIds: [] };
        setSession({ ...session, decided: { id: card.id, type: card.type } });
      }
      const others = people.filter((p) => p.id !== me);
      if (!others.length) {
        setPaused(true);
        return { ok: true, messageIds: [] };
      }
      const row = tonightLockedRow({ session: session.id, title: { id: card.id, type: card.type, name: card.name, poster: card.poster }, start: at, runtime: card.runtime, service: card.service });
      const { data, error } = await supabase
        .from("messages")
        .insert(others.map((p) => ({ sender_id: me, recipient_id: p.id, ...row })))
        .select("id");
      if (error) return { ok: false, messageIds: [] };
      setPaused(true);
      return { ok: true, messageIds: (data ?? []).map((m) => String(m.id)) };
    },
    [me, session, people],
  );

  const unlock = useCallback(
    async (messageIds: string[]): Promise<boolean> => {
      if (!me || !session) return false;
      if (messageIds.length) {
        const { error } = await supabase.from("messages").delete().in("id", messageIds).eq("sender_id", me);
        if (error) return false;
      }
      if (session.createdBy === me) {
        await supabase.from("watch_sessions").update({ decided_item_id: null, decided_item_type: null, decided_at: null }).eq("id", session.id);
        setSession({ ...session, decided: null });
      }
      setPaused(false);
      return true;
    },
    [me, session],
  );

  return { state, session, people, deck, start, votes, quiet, checkAgain, refresh, vote, unvote, lock, unlock, pause: setPaused };
}
