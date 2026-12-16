/**
 * The club's vote (migration 131; board GroupRoomPhone): a few films, each
 * member taps the one they want, and the room shows who voted for what as
 * faces — never as numbers. Read and written in the browser under RLS; the
 * tables are readable by the group's active members only.
 *
 * ── Until 131 is applied ───────────────────────────────────────────────────
 * The tables don't exist in production yet. A read that finds them missing
 * marks it so for the rest of the visit and every caller carries on without
 * a vote: no card, no "Start a vote", nothing saying anything is wrong.
 *
 * The plain rules (`tally`, `winnerOf`, `closesLine`, `closeChoices`) live in
 * lib/rooms/clubVoteRules, tested in tests/unit/club-vote.test.ts.
 */
import { supabase } from "@/utils/supabase/client";
import { postComment } from "@/lib/db/comments";

import { MAX_OPTIONS, isOpen, type ClubVote, type ClubVotes } from "@/lib/rooms/clubVoteRules";

export * from "@/lib/rooms/clubVoteRules";

let missing = false;
function isMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST200" || /club_vote.*(does not exist|schema cache|relationship)/i.test(error.message ?? "");
}

type Row = {
  id: number;
  club_id: number;
  started_by: string | null;
  question: string;
  closes_at: string;
  created_at: string;
  club_vote_options: { item_id: string; item_type: string; item_name: string; image_url: string | null; added_by: string | null; created_at: string }[] | null;
  club_vote_ballots: { user_id: string; item_id: string; item_type: string }[] | null;
};

const asType = (t: string): "movie" | "tv" => (t === "tv" ? "tv" : "movie");

/** The group's latest votes, newest first, with their films and ballots — one read. */
export async function fetchClubVotes(clubId: number): Promise<ClubVotes> {
  if (missing) return { available: false, votes: [] };
  const { data, error } = await supabase
    .from("club_votes")
    .select(
      "id, club_id, started_by, question, closes_at, created_at, club_vote_options(item_id, item_type, item_name, image_url, added_by, created_at), club_vote_ballots(user_id, item_id, item_type)",
    )
    .eq("club_id", clubId)
    .order("created_at", { ascending: false })
    .limit(3);
  if (error) {
    if (isMissing(error)) missing = true;
    return { available: !missing, votes: [] };
  }
  const votes = ((data ?? []) as Row[]).map((r) => ({
    id: Number(r.id),
    clubId: Number(r.club_id),
    startedBy: r.started_by,
    question: r.question,
    closesAt: r.closes_at,
    createdAt: r.created_at,
    options: (r.club_vote_options ?? [])
      .map((o) => ({ itemId: String(o.item_id), itemType: asType(o.item_type), itemName: o.item_name, imageUrl: o.image_url, addedBy: o.added_by, createdAt: o.created_at }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    ballots: (r.club_vote_ballots ?? []).map((b) => ({ userId: b.user_id, itemId: String(b.item_id), itemType: asType(b.item_type) })),
  }));
  return { available: true, votes };
}

/** Your vote: one per vote, changed by voting again. */
export async function castBallot(voteId: number, me: string, option: { itemId: string; itemType: "movie" | "tv" }): Promise<boolean> {
  const { error } = await supabase
    .from("club_vote_ballots")
    .upsert({ vote_id: voteId, user_id: me, item_id: option.itemId, item_type: option.itemType, created_at: new Date().toISOString() }, { onConflict: "vote_id,user_id" });
  return !error;
}

export async function takeBackBallot(voteId: number, me: string): Promise<boolean> {
  const { error } = await supabase.from("club_vote_ballots").delete().eq("vote_id", voteId).eq("user_id", me);
  return !error;
}

export type VoteTitle = { itemId: string; itemType: "movie" | "tv"; itemName: string; imageUrl: string | null };

/** TMDB paths stay paths; a full URL is cut to its path, as passes store them. */
function imagePath(url: string | null): string | null {
  if (!url) return null;
  return url.startsWith("http") ? url.replace(/^https?:\/\/[^/]+/, "") : url;
}

export async function addOption(voteId: number, me: string, title: VoteTitle): Promise<boolean> {
  const { error } = await supabase.from("club_vote_options").insert({
    vote_id: voteId,
    item_id: String(title.itemId),
    item_type: title.itemType,
    item_name: title.itemName.slice(0, 300),
    image_url: imagePath(title.imageUrl),
    added_by: me,
  });
  // Already in it is what the caller wanted.
  return !error || error.code === "23505";
}

export async function removeOption(voteId: number, option: { itemId: string; itemType: "movie" | "tv" }): Promise<boolean> {
  const { error } = await supabase.from("club_vote_options").delete().eq("vote_id", voteId).eq("item_id", option.itemId).eq("item_type", option.itemType);
  return !error;
}

/** Start a vote with its first films. Returns the new vote's id. */
export async function startVote(clubId: number, me: string, question: string, closesAt: string, titles: VoteTitle[]): Promise<{ id: number | null; error: string | null }> {
  const { data, error } = await supabase
    .from("club_votes")
    .insert({ club_id: clubId, started_by: me, question: question.trim().slice(0, 120), closes_at: closesAt })
    .select("id")
    .single();
  if (error || !data) {
    if (isMissing(error)) missing = true;
    return { id: null, error: error?.code === "42501" ? "There's already a vote open in this group." : "Couldn't start the vote. Try again." };
  }
  const id = Number(data.id);
  for (const t of titles.slice(0, MAX_OPTIONS)) await addOption(id, me, t);
  return { id, error: null };
}

export async function endVote(voteId: number): Promise<boolean> {
  const { error } = await supabase.from("club_votes").update({ closes_at: new Date(Date.now() + 1000).toISOString() }).eq("id", voteId);
  return !error;
}

export async function deleteVote(voteId: number): Promise<boolean> {
  const { error } = await supabase.from("club_votes").delete().eq("id", voteId);
  return !error;
}

/**
 * A pick for the group (the Pass sheet, or Pass a film in the group room):
 * a line in the group's talk, as before, and — when the group has a vote
 * open — the film goes into the vote too. Returns an error message, or null.
 */
export async function pickForGroup(me: string, clubId: number, title: VoteTitle, words: string): Promise<string | null> {
  const line = words.trim();
  const posted = await postComment(me, String(clubId), "club", `A pick for the group: ${title.itemName}.${line ? ` “${line}”` : ""}`);
  if (posted) return posted;
  const { votes } = await fetchClubVotes(clubId);
  const open = votes.find((v) => isOpen(v));
  if (open && open.options.length < MAX_OPTIONS && !open.options.some((o) => o.itemId === String(title.itemId) && o.itemType === title.itemType)) {
    await addOption(open.id, me, title);
  }
  return null;
}

