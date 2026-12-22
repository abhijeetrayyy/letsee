-- 133_notes_and_diary_answer_to_their_owner.sql
--
-- Two promises the app makes and the database didn't keep. This half only
-- adds: every query the live site makes still works after it. 134 takes the
-- columns away, and must wait until the code that uses these functions is live.
--
-- ── 1. What you wrote on a save ────────────────────────────────────────────
--
-- "Your Remember notes always stay yours", says the follow request. But
-- save_note, and the plan beside it (for when, with whom), sit on the
-- user_media_status row that anyone who may see your profile can read: the
-- same shape of hole 076 closed for the diary note. The owner reads them
-- through my_save_plans(), which takes no user to point at. Whoever a save is
-- *with* may know that and nothing else, through saves_with_me().
--
-- ── 2. The diary switch ────────────────────────────────────────────────────
--
-- users.profile_show_diary only ever hid the strip on the profile. The stub
-- book, Home's week, People, a film's page and the API all read `viewings`
-- under profile_visible_to_viewer alone, so the switch hid nothing that a
-- second page didn't show. The rule now lives in one function and in the
-- policies: with the diary off, others still see WHAT you've watched and are
-- watching (user_media_status is untouched), but not the days, the places, who
-- was with you or which episodes.
--
-- Two exceptions, both things you did with that person:
--   * someone you named on a viewing still sees that one viewing. They were
--     there, and it is half of their own room with you;
--   * a group watching a series together still sees where you are in that
--     series, which is what the group is for.
-- Neither widens anything: both still need the profile itself to be visible.
--
-- watched_items carries the last day watched (095 projects it there), so its
-- rows go too, except where there is a take you published: that row is what a
-- take's own page is addressed by.
--
-- Every account has the switch on today, so nobody's profile changes when this
-- runs.
--
-- Idempotent.

-- ── Saves ──────────────────────────────────────────────────────────────────

-- No title: every save of yours with something written on it. A title: that row,
-- written on or not.
CREATE OR REPLACE FUNCTION public.my_save_plans(p_item_id text DEFAULT NULL, p_item_type text DEFAULT NULL)
 RETURNS TABLE(item_id text, item_type text, status text, save_note text, save_for text, save_for_date date, save_with_user_id uuid, save_with_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT s.item_id, s.item_type, s.status, s.save_note, s.save_for, s.save_for_date, s.save_with_user_id, s.save_with_name
    FROM public.user_media_status s
   WHERE s.user_id = auth.uid()
     AND (p_item_type IS NULL OR s.item_type = p_item_type)
     AND CASE WHEN p_item_id IS NULL
              THEN num_nonnulls(s.save_note, s.save_for, s.save_for_date, s.save_with_user_id, s.save_with_name) > 0
              ELSE s.item_id = p_item_id END;
$function$;

REVOKE ALL ON FUNCTION public.my_save_plans(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_save_plans(text, text) TO authenticated;

-- Which of these people's saves are with the caller. Says who and what, never
-- the note or the day.
CREATE OR REPLACE FUNCTION public.saves_with_me(p_people uuid[], p_items text[])
 RETURNS TABLE(user_id uuid, item_id text, item_type text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT s.user_id, s.item_id, s.item_type
    FROM public.user_media_status s
   WHERE auth.uid() IS NOT NULL
     AND s.save_with_user_id = auth.uid()
     AND s.status = 'watchlist'
     AND s.user_id = ANY (p_people)
     AND s.item_id = ANY (p_items)
     AND public.profile_visible_to_viewer(s.user_id)
   LIMIT 300;
$function$;

REVOKE ALL ON FUNCTION public.saves_with_me(uuid[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.saves_with_me(uuid[], text[]) TO authenticated;

-- ── The diary ──────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.diary_visible_to_viewer(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(auth.uid() = p_owner, false)
      OR (COALESCE((SELECT u.profile_show_diary FROM public.users u WHERE u.id = p_owner), true)
          AND public.profile_visible_to_viewer(p_owner));
$function$;

-- Reads viewing_companions as its owner, so the policy on viewings never
-- expands the policy on viewing_companions, which reads viewings (see 132).
CREATE OR REPLACE FUNCTION public.named_on_viewing(p_viewing bigint, p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.viewing_companions c
                  WHERE c.viewing_id = p_viewing AND c.companion_user_id = auth.uid())
     AND public.profile_visible_to_viewer(p_owner);
$function$;

CREATE OR REPLACE FUNCTION public.watching_together(p_owner uuid, p_show text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1
                   FROM public.club_members mine
                   JOIN public.clubs c ON c.id = mine.club_id AND c.series_id = p_show
                   JOIN public.club_members theirs ON theirs.club_id = c.id AND theirs.user_id = p_owner AND theirs.status = 'active'
                  WHERE mine.user_id = auth.uid() AND mine.status = 'active')
     AND public.profile_visible_to_viewer(p_owner);
$function$;

-- Policies call these for signed-out visitors too, who get an answer of "no".
REVOKE ALL ON FUNCTION public.diary_visible_to_viewer(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.named_on_viewing(bigint, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.watching_together(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.diary_visible_to_viewer(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.named_on_viewing(bigint, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.watching_together(uuid, text) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS viewings_select_profile_visible ON public.viewings;
CREATE POLICY viewings_select_profile_visible ON public.viewings
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.diary_visible_to_viewer(user_id)
    OR public.named_on_viewing(id, user_id)
  );

DROP POLICY IF EXISTS watched_episodes_select_profile_visible ON public.watched_episodes;
CREATE POLICY watched_episodes_select_profile_visible ON public.watched_episodes
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.diary_visible_to_viewer(user_id)
    OR public.watching_together(user_id, show_id)
  );

DROP POLICY IF EXISTS watched_items_select_profile_visible ON public.watched_items;
CREATE POLICY watched_items_select_profile_visible ON public.watched_items
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.diary_visible_to_viewer(user_id)
    OR (public_review_text IS NOT NULL AND public.profile_visible_to_viewer(user_id))
  );

-- "Watched" in the activity feed is stamped with the day it was watched.
DROP POLICY IF EXISTS user_activity_select_visible ON public.user_activity;
CREATE POLICY user_activity_select_visible ON public.user_activity
  FOR SELECT USING (
    CASE WHEN activity_type = 'watched'
         THEN public.diary_visible_to_viewer(user_id)
         ELSE public.profile_visible_to_viewer(user_id) END
  );

-- ── The functions that read past the policies ──────────────────────────────
-- Unchanged but for the diary: who you watch with is empty, and a title's or a
-- review's day is blank, when the diary isn't open to whoever asks.

CREATE OR REPLACE FUNCTION public.watch_companions(p_user_id uuid, p_limit integer DEFAULT 6)
 RETURNS TABLE(companion_user_id uuid, name text, username text, avatar_url text, viewings integer, last_watched_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.companion_user_id,
         min(c.name) AS name,
         u.username,
         u.avatar_url,
         count(*)::integer AS viewings,
         max(v.watched_on) AS last_watched_on
    FROM public.viewings v
    JOIN public.viewing_companions c ON c.viewing_id = v.id
    LEFT JOIN public.users u ON u.id = c.companion_user_id AND u.deleted_at IS NULL
   WHERE v.user_id = p_user_id
     AND public.diary_visible_to_viewer(p_user_id)
     AND (c.companion_user_id IS NULL OR u.id IS NOT NULL)
     AND (auth.uid() IS NULL OR c.companion_user_id IS NULL
          OR NOT public.is_blocked(auth.uid(), c.companion_user_id))
   GROUP BY c.companion_user_id, u.username, u.avatar_url,
            COALESCE(c.companion_user_id::text, lower(btrim(c.name)))
   ORDER BY count(*) DESC, max(v.watched_on) DESC
   LIMIT GREATEST(1, LEAST(p_limit, 24));
$function$;

CREATE OR REPLACE FUNCTION public.reviews_for_title(p_item_id text, p_item_type text, p_viewer uuid, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0)
 RETURNS TABLE(id bigint, user_id uuid, username text, avatar_url text, review_text text, watched_at timestamp with time zone, score smallint, reaction_count bigint, viewer_reacted boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    w.id,
    w.user_id,
    u.username,
    u.avatar_url,
    w.public_review_text,
    case when public.diary_visible_to_viewer(w.user_id) then w.watched_at end,
    r.score,
    coalesce(rx.count, 0) as reaction_count,
    p_viewer is not null and exists (
      select 1 from public.reactions
       where target_type = 'review' and target_id = w.id and user_id = p_viewer
    ) as viewer_reacted
  from public.watched_items w
  join public.users u on u.id = w.user_id
  left join public.user_ratings r
    on r.user_id = w.user_id and r.item_id = w.item_id
  left join lateral (
    select count(*) as count
      from public.reactions
     where target_type = 'review' and target_id = w.id
  ) rx on true
  where w.item_id = p_item_id
    and w.item_type = p_item_type
    and w.public_review_text is not null
    and coalesce(u.profile_show_public_reviews, true)
    and public.profile_visible_to_viewer(w.user_id)
    and not public.is_blocked(coalesce(p_viewer, w.user_id), w.user_id)
  -- Reactions first, recency only to break ties. A unique id last so the sort
  -- is total and pages can't reshuffle — the same reason /api/reviews already
  -- tiebreaks on id.
  order by coalesce(rx.count, 0) desc, w.watched_at desc, w.id desc
  limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$function$;

CREATE OR REPLACE FUNCTION public.profile_taste_titles(p_user_id uuid, p_source text DEFAULT 'you'::text, p_bucket integer DEFAULT NULL::integer, p_item_type text DEFAULT NULL::text, p_genre text DEFAULT NULL::text, p_decade integer DEFAULT NULL::integer, p_limit integer DEFAULT 30, p_offset integer DEFAULT 0)
 RETURNS TABLE(item_id text, item_type text, title text, image_url text, your_score smallint, crowd_score real, release_year smallint, watched_at timestamp with time zone, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_is_owner    boolean;
  v_show_scores boolean;
  v_show_days   boolean;
  v_limit       integer := LEAST(GREATEST(coalesce(p_limit, 30), 1), 100);
  v_offset      integer := GREATEST(coalesce(p_offset, 0), 0);
  v_source      text    := lower(coalesce(p_source, 'you'));
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  -- `profile_visible_to_viewer` answers *true* for an id that does not exist:
  -- it selects visibility and deleted_at into locals, finds no row, leaves both
  -- NULL, and NULL visibility means public. Harmless there — there are no rows
  -- behind the predicate to leak — but here it would return a complete,
  -- all-zero stats object with a 200 for any UUID at all. Ask first.
  IF NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = p_user_id AND u.deleted_at IS NULL
  ) THEN
    RETURN;
  END IF;

  IF NOT public.profile_visible_to_viewer(p_user_id) THEN
    RETURN;
  END IF;

  v_is_owner := (auth.uid() IS NOT NULL AND auth.uid() = p_user_id);

  SELECT v_is_owner OR coalesce(u.profile_show_ratings, true)
    INTO v_show_scores FROM public.users u WHERE u.id = p_user_id;
  v_show_scores := coalesce(v_show_scores, v_is_owner);
  v_show_days   := public.diary_visible_to_viewer(p_user_id);

  -- Asking for a bucket of somebody's own scores when they have chosen not to
  -- show scores is not an error to explain, it is a question that has no
  -- answer. Return nothing.
  IF v_source = 'you' AND NOT v_show_scores THEN
    RETURN;
  END IF;

  IF v_source NOT IN ('you', 'crowd') THEN
    v_source := 'you';
  END IF;

  RETURN QUERY
  WITH wi_dates AS (
    SELECT wi.item_id, wi.item_type, max(wi.watched_at) AS watched_at
    FROM public.watched_items wi
    WHERE wi.user_id = p_user_id AND wi.is_watched
    GROUP BY wi.item_id, wi.item_type
  ),
  base AS (
    SELECT
      ums.item_id,
      ums.item_type,
      coalesce(tm.title, nullif(ums.item_name, ''), ums.item_id) AS title,
      ums.image_url,
      r.score AS your_score,
      CASE
        WHEN tm.fetch_state = 'ok'
         AND coalesce(tm.tmdb_vote_count, 0) > 0
         AND coalesce(tm.tmdb_vote_average, 0) > 0
        THEN tm.tmdb_vote_average
      END AS crowd_score,
      tm.release_year,
      coalesce(tm.genres, ums.genres, '{}'::text[]) AS genres,
      coalesce(d.watched_at, ums.updated_at) AS watched_at
    FROM public.user_media_status ums
    LEFT JOIN public.title_metadata tm
      ON tm.item_id = ums.item_id AND tm.item_type = ums.item_type
    LEFT JOIN public.user_ratings r
      ON r.user_id = p_user_id AND r.item_id = ums.item_id AND r.item_type = ums.item_type
    LEFT JOIN wi_dates d
      ON d.item_id = ums.item_id AND d.item_type = ums.item_type
    WHERE ums.user_id = p_user_id
      AND ums.status = 'watched'
  ),
  filtered AS (
    SELECT * FROM base b
    WHERE (p_item_type IS NULL OR b.item_type = p_item_type)
      AND (p_genre IS NULL OR p_genre = ANY (b.genres))
      AND (p_decade IS NULL OR (b.release_year IS NOT NULL
                                AND (b.release_year / 10) * 10 = p_decade))
      AND (
        p_bucket IS NULL
        OR (v_source = 'you'   AND b.your_score = p_bucket)
        OR (v_source = 'crowd' AND public.tmdb_score_bucket(b.crowd_score) = p_bucket)
      )
  )
  SELECT
    f.item_id, f.item_type, f.title, f.image_url,
    CASE WHEN v_show_scores THEN f.your_score END,
    f.crowd_score, f.release_year,
    CASE WHEN v_show_days THEN f.watched_at END,
    count(*) OVER ()
  FROM filtered f
  ORDER BY
    CASE WHEN v_source = 'crowd' THEN f.crowd_score END DESC NULLS LAST,
    -- In name order without the diary: newest first would give the days away.
    CASE WHEN v_show_days THEN f.watched_at END DESC NULLS LAST,
    CASE WHEN NOT v_show_days THEN f.title END,
    f.item_id
  LIMIT v_limit OFFSET v_offset;
END;
$function$;
