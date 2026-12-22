"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import toast from "react-hot-toast";
import { Lock, MoreHorizontal, Trash2 } from "lucide-react";
import Link from "@components/ui/AppLink";
import Avatar from "@components/ui/Avatar";
import LikeButton from "@components/reactions/LikeButton";
import { clock, dayLabel } from "@components/rooms/time";
import { deleteComment, fetchComments, postComment, type CommentRow } from "@/lib/db/comments";
import { episodeLabel, reached } from "@/lib/logging/episodes";
import { profilePath } from "@/utils/urls";
import { supabase } from "@/utils/supabase/client";
import { swrFetcher } from "@/utils/swrFetcher";

/**
 * A group's talk (board GroupRoomPhone), as a conversation: oldest first,
 * each day headed, a face and a name on what someone says, yours black at the
 * right. It is the group's thread of `comments`, read in the browser and live
 * over one socket once there's something to watch; what you can do to a
 * message (like it, answer it, take back your own) is behind its dots.
 *
 * In a room for a series, a line can be about one episode and stays closed
 * for each reader until they've reached it (migration 126).
 */
type Episode = { s: number; e: number };
const RECENT = 40;

export function useGroupTalk(clubId: number, me: string | null, series: { id: string; name: string } | null) {
  const [rows, setRows] = useState<CommentRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const read = useCallback(async () => {
    try {
      setRows(await fetchComments(String(clubId), "club", me));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [clubId, me]);
  useEffect(() => {
    let alive = true;
    fetchComments(String(clubId), "club", me)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [clubId, me]);

  const live = !!me && (rows?.length ?? 0) > 0;
  useEffect(() => {
    if (!live) return;
    const channel = supabase
      .channel(`comments-club-${clubId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `item_id=eq.${clubId}` }, () => void read())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [live, clubId, read]);

  // In a series room: your own ticks decide what's open, and where "about" points.
  const { data: seen } = useSWR<{ episodes?: { season_number: number; episode_number: number }[] }>(series && me ? `/api/watched-episodes?showId=${series.id}` : null, swrFetcher, { revalidateOnFocus: false });
  const mine = useMemo(() => new Set((seen?.episodes ?? []).filter((r) => r.season_number > 0).map((r) => `${r.season_number}:${r.episode_number}`)), [seen]);
  const place: Episode | null = useMemo(() => {
    const last = [...mine].map((k) => k.split(":").map(Number)).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
    return last ? { s: last[0], e: last[1] } : null;
  }, [mine]);

  const send = async (body: string, parentId: number | null, about: Episode | null): Promise<boolean> => {
    if (!me || !body.trim() || sending) return false;
    setSending(true);
    const error = await postComment(me, String(clubId), "club", body, parentId, about).catch(() => "That didn't send. Try again.");
    // Read back rather than adding the row by hand: likes come with the read.
    if (!error) await read();
    setSending(false);
    if (error) toast.error(error);
    return !error;
  };
  const remove = async (id: number) => {
    if (!me) return;
    const error = await deleteComment(me, id).catch(() => "That didn't delete. Try again.");
    if (error) toast.error(error);
    else setRows((cur) => cur?.filter((c) => c.id !== id) ?? null);
  };

  return { rows, failed, sending, send, remove, read, hasReached: (s: number, e: number) => !!seen && reached(mine, s, e), place };
}

export default function GroupTalk({ talk, me, onReply }: { talk: ReturnType<typeof useGroupTalk>; me: string | null; onReply: (c: CommentRow) => void }) {
  const [all, setAll] = useState(false);
  const [acting, setActing] = useState<number | null>(null);
  const [peeked, setPeeked] = useState<Set<number>>(new Set());
  const { rows, failed } = talk;
  const byId = useMemo(() => new Map((rows ?? []).map((c) => [c.id, c])), [rows]);

  if (!rows) return failed ? <p className="text-center text-sm text-ink-500">The talk didn&apos;t load. Check your connection and open this again.</p> : <div aria-hidden className="h-24 rounded-card bg-hover" />;
  // Someone who has deleted their account has no name here (119); what they said goes with it.
  const said = rows.filter((c) => c.users?.username);
  if (!said.length) return <p className="text-center text-sm text-ink-500">Nothing said here yet.</p>;
  const shown = all ? said : said.slice(-RECENT);

  return (
    <>
      {said.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="btn-ghost mx-auto min-h-11 text-sm">
          Earlier
        </button>
      )}
      <ol className="flex flex-col">
        {shown.map((c, i) => {
          const before = shown[i - 1];
          const next = shown[i + 1];
          const day = dayLabel(c.created_at);
          const showDay = !before || dayLabel(before.created_at) !== day;
          const run = (a: CommentRow | undefined, b: CommentRow | undefined) =>
            !!a && !!b && a.user_id === b.user_id && dayLabel(a.created_at) === dayLabel(b.created_at) && Date.parse(b.created_at) - Date.parse(a.created_at) < 5 * 60_000;
          const mine = c.user_id === me;
          const first = showDay || !run(before, c);
          const last = !run(c, next);
          const name = c.users!.username!;
          const answers = c.parent_id ? byId.get(c.parent_id) : null;
          const ep = c.season && c.episode ? { s: c.season, e: c.episode } : null;
          const open = !ep || mine || peeked.has(c.id) || talk.hasReached(ep.s, ep.e);
          const on = acting === c.id;
          return (
            <li key={c.id} className={i === 0 ? "" : first ? "pt-4" : "pt-1"}>
              {showDay && (
                <p className="mb-4 flex items-center gap-2.5 font-mono text-xs uppercase tracking-wider text-ink-500">
                  <span aria-hidden className="h-px flex-1 bg-line" />
                  {day}
                  <span aria-hidden className="h-px flex-1 bg-line" />
                </p>
              )}
              <div className={`flex items-end gap-2 ${mine ? "justify-end" : "max-w-22/25 lg:max-w-3/4 lg:gap-2.5"}`}>
                {!mine &&
                  (last ? (
                    <Link href={profilePath(name)} tabIndex={-1} aria-hidden className="shrink-0">
                      <Avatar src={c.users!.avatar_url} name={name} size={28} />
                    </Link>
                  ) : (
                    <span aria-hidden className="w-7 shrink-0" />
                  ))}
                <div className={`flex min-w-0 flex-col gap-0.5 ${mine ? "max-w-4/5 items-end lg:max-w-7/10" : "items-start"}`}>
                  {!mine && first && (
                    <Link href={profilePath(name)} className="px-1.5 text-xs font-semibold text-ink-400 hover:text-ink-0">
                      {name}
                    </Link>
                  )}
                  <div className={`max-w-full rounded-2xl px-3.5 py-2 text-base leading-snug lg:px-4 lg:py-2.5 ${mine ? "rounded-br-md bg-inverse text-ink-900" : "rounded-bl-md border border-line bg-raised text-ink-0 lg:border-transparent lg:bg-page"}`}>
                    {answers?.users?.username && (
                      <p className={`mb-1.5 line-clamp-2 border-l-2 pl-2.5 text-sm ${mine ? "border-ink-600 text-ink-700" : "border-line-input text-ink-500"}`}>
                        <span className="font-medium">{answers.user_id === me ? "You" : answers.users.username}</span>: {answers.season && answers.episode ? `about ${episodeLabel({ s: answers.season, e: answers.episode })}` : answers.body}
                      </p>
                    )}
                    {ep && <p className={`font-mono text-xs uppercase tracking-wider ${mine ? "text-ink-700" : "text-accent"}`}>About {episodeLabel(ep)}</p>}
                    {open ? (
                      <p className="whitespace-pre-wrap wrap-break-word">{c.body}</p>
                    ) : (
                      <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-500">
                        <Lock className="size-3.5 shrink-0" aria-hidden />
                        Opens when you log {episodeLabel(ep!)}.
                        <button type="button" onClick={() => setPeeked((p) => new Set(p).add(c.id))} className="min-h-11 font-medium text-ink-300 underline decoration-line-input underline-offset-4 hover:text-ink-0">
                          Show anyway
                        </button>
                      </p>
                    )}
                  </div>
                  {(last || on || c.reaction_count > 0) && (
                    <div className={`flex items-center ${mine ? "flex-row-reverse" : ""}`}>
                      <time dateTime={c.created_at} className="px-1.5 font-mono text-xs tabular-nums text-ink-500">
                        {clock(c.created_at)}
                      </time>
                      {(on || c.reaction_count > 0) && <LikeButton targetType="comment" targetId={c.id} initialCount={c.reaction_count} initialLiked={c.viewer_liked} size="sm" />}
                      {on && (
                        <button
                          type="button"
                          onClick={() => {
                            setActing(null);
                            onReply(c);
                          }}
                          className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-medium text-ink-400 transition-colors hover:bg-hover hover:text-ink-0"
                        >
                          Reply
                        </button>
                      )}
                      {on && mine && (
                        <button type="button" onClick={() => void talk.remove(c.id)} aria-label="Delete what you said" className="inline-grid size-9 place-items-center rounded-full text-ink-500 transition-colors hover:bg-hover hover:text-danger">
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      )}
                      {me && (
                        <button
                          type="button"
                          onClick={() => setActing(on ? null : c.id)}
                          aria-expanded={on}
                          aria-label={mine ? "What you can do with this" : `Like or answer ${name}`}
                          className="-my-2 inline-grid size-11 place-items-center rounded-full text-ink-500 transition-colors hover:text-ink-0 lg:size-8"
                        >
                          <MoreHorizontal className="size-4" aria-hidden />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
