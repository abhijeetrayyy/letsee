"use client";

import { useCallback, useEffect, useState } from "react";
import { unstable_serialize, useSWRConfig } from "swr";
import { supabase } from "@/utils/supabase/client";
import type { Message, RoomList, RoomSummary } from "@/lib/db/rooms";
import { reactionPreview, type EpisodeRef } from "@/lib/people/reactions";

export type { Message, CardMeta } from "@/lib/db/rooms";

/**
 * The messages between you and one person: paged, live, marked read, sent
 * optimistically. Lifted from the old `/app/messages/[id]`.
 */
const PAGE_SIZE = 40;
const COLUMNS = "id, sender_id, recipient_id, content, message_type, metadata, is_read, created_at";

/**
 * `seen`: the reader has opened this room. A room put on screen for them —
 * the newest one, beside the list on People — is only a look until they open
 * it or touch it, so nothing in it is marked read before that.
 */
export function useThread(myId: string | null, otherId: string | null, seen = true) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [sending, setSending] = useState(false);

  /**
   * This room's row in the list beside it (rooms/RoomsList), kept in step
   * without reading the list again. Only once the list has arrived: changing
   * it while it's still on its way would throw its answer away.
   */
  const { cache, mutate } = useSWRConfig();
  const inList = useCallback(
    (change: (room: RoomSummary) => RoomSummary) => {
      const key = ["rooms", myId];
      if (!cache.get(unstable_serialize(key))?.data) return;
      void mutate<RoomList>(key, (list) => list && { ...list, rooms: list.rooms.map((r) => (r.person.id === otherId ? change(r) : r)) }, { revalidate: false });
    },
    [cache, mutate, myId, otherId],
  );

  const page = useCallback(
    async (before?: string): Promise<{ rows: Message[]; more: boolean } | null> => {
      if (!myId || !otherId) return null;
      let q = supabase
        .from("messages")
        .select(COLUMNS)
        .or(`and(sender_id.eq.${myId},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${myId})`)
        .order("created_at", { ascending: false })
        .limit(PAGE_SIZE + 1);
      if (before) q = q.lt("created_at", before);
      const { data, error } = await q;
      if (error) return null;
      const rows = (data ?? []) as Message[];
      return { rows: rows.slice(0, PAGE_SIZE).reverse(), more: rows.length > PAGE_SIZE };
    },
    [myId, otherId],
  );

  useEffect(() => {
    if (!myId || !otherId) return;
    let cancelled = false;
    void page().then((result) => {
      if (cancelled) return;
      setMessages(result?.rows ?? []);
      setHasMore(result?.more ?? false);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [myId, otherId, page]);

  // Their messages are read once they are on screen; the shared unread store
  // re-reads on the event rather than waiting for a realtime UPDATE.
  useEffect(() => {
    if (!myId || !otherId || !seen) return;
    if (!messages.some((m) => m.recipient_id === myId && !m.is_read && !m.pending)) return;
    let alive = true;
    fetch("/api/messages/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ withUserId: otherId }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!alive || !body) return;
        setMessages((cur) => cur.map((m) => (m.recipient_id === myId && !m.is_read ? { ...m, is_read: true } : m)));
        inList((r) => ({ ...r, unread: false }));
        window.dispatchEvent(new CustomEvent("letsee:messages-read"));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [myId, otherId, messages, seen, inList]);

  useEffect(() => {
    if (!myId || !otherId) return;
    const between = (m: Message) =>
      (m.sender_id === myId && m.recipient_id === otherId) || (m.sender_id === otherId && m.recipient_id === myId);
    const channel = supabase
      .channel(`room-${myId}-${otherId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const m = payload.new as Message;
        if (!between(m)) return;
        setMessages((prev) => {
          if (prev.some((p) => p.id === m.id)) return prev;
          // One echo consumes one optimistic twin, the oldest.
          const twin = prev.findIndex((p) => p.pending && p.content === m.content && p.sender_id === m.sender_id);
          const rest = twin === -1 ? prev : [...prev.slice(0, twin), ...prev.slice(twin + 1)];
          return [...rest, m];
        });
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        // Unsent on the other side (a pass taken back, an Undo). Only the id arrives.
        const gone = (payload.old as { id?: string } | null)?.id;
        if (gone) setMessages((prev) => prev.filter((p) => p.id !== gone));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (payload) => {
        const m = payload.new as Message;
        if (!between(m)) return;
        setMessages((prev) => prev.map((p) => (p.id === m.id ? { ...p, ...m } : p)));
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [myId, otherId]);

  const send = useCallback(
    async (body: string, replaceId?: string, about?: EpisodeRef | null, extra?: Record<string, unknown> | null): Promise<string | null> => {
      const text = body.trim();
      if (!text || !myId || !otherId) return null;
      // A reaction to an episode: the words go in metadata, a safe line in content.
      // Anything else a message carries (a quoted take) rides in metadata too.
      const content = about ? reactionPreview(about) : text;
      const metadata = (about ? { episode: about, text } : extra ?? null) as Message["metadata"];
      const optimisticId = `pending-${Date.now()}`;
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== replaceId),
        {
          id: optimisticId,
          sender_id: myId,
          recipient_id: otherId,
          content,
          message_type: "text",
          metadata,
          is_read: false,
          created_at: new Date().toISOString(),
          pending: true,
        },
      ]);
      setSending(true);
      const { data: saved, error } = await supabase
        .from("messages")
        .insert({ sender_id: myId, recipient_id: otherId, content, message_type: "text", ...(metadata ? { metadata } : {}) })
        .select(COLUMNS)
        .single();
      setSending(false);
      setMessages((prev) => {
        if (error || !saved) return prev.map((m) => (m.id === optimisticId ? { ...m, pending: false, failed: true } : m));
        // Upsert: correct whether the insert response or the realtime echo arrives first.
        const rest = prev.filter((m) => m.id !== optimisticId && m.id !== saved.id);
        return [...rest, saved as Message].sort((a, b) => a.created_at.localeCompare(b.created_at));
      });
      if (error || !saved) return null;
      inList((r) => ({ ...r, lastAt: saved.created_at as string, last: { kind: "message", text: content, fromMe: true } }));
      return String(saved.id);
    },
    [myId, otherId, inList],
  );

  /** Take back a message you sent (Undo on a quick reply, Unsend on a pass): gone for both of you. */
  const unsend = useCallback(
    async (id: string): Promise<boolean> => {
      if (!myId) return false;
      const { error } = await supabase.from("messages").delete().eq("id", id).eq("sender_id", myId);
      if (!error) setMessages((prev) => prev.filter((m) => m.id !== id));
      return !error;
    },
    [myId],
  );

  /** Messages sent from elsewhere on the page (a pass), in before their realtime echo. */
  const receive = useCallback((rows: Message[]) => {
    setMessages((prev) => {
      const have = new Set(prev.map((m) => m.id));
      return [...prev, ...rows.filter((r) => !have.has(r.id))].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  const loadOlder = useCallback(async () => {
    const oldest = messages[0]?.created_at;
    if (!oldest) return;
    const older = await page(oldest);
    if (!older) return;
    setHasMore(older.more);
    if (older.rows.length) setMessages((prev) => [...older.rows, ...prev]);
  }, [messages, page]);

  return { messages, loading, hasMore, sending, send, unsend, receive, loadOlder };
}
