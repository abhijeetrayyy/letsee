-- 132_club_vote_option_limit.sql
--
-- Adding a film to a group's vote failed for everyone.
--
-- 131's insert policy on club_vote_options kept a vote to six films by
-- counting club_vote_options from inside club_vote_options' own policy.
-- Postgres expands a policy's subqueries under row-level security too, so it
-- met the table it was already checking and refused the insert with
-- "infinite recursion detected in policy for relation club_vote_options".
-- Starting a vote worked; adding the first film to it never could.
--
-- The count now comes from a function that reads the table as its owner, so
-- the policy no longer refers to itself. It answers only for a vote in a
-- group the caller is an active member of (zero otherwise), so it tells a
-- non-member nothing they couldn't already see. The rest of the policy is
-- unchanged.

CREATE OR REPLACE FUNCTION public.club_vote_option_count(p_vote bigint)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT count(*)::integer
    FROM public.club_vote_options o
    JOIN public.club_votes v ON v.id = o.vote_id
   WHERE o.vote_id = p_vote
     AND public.is_active_club_member(v.club_id);
$function$;

REVOKE ALL ON FUNCTION public.club_vote_option_count(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.club_vote_option_count(bigint) TO authenticated;

DROP POLICY IF EXISTS club_vote_options_insert_member ON public.club_vote_options;
CREATE POLICY club_vote_options_insert_member ON public.club_vote_options
  FOR INSERT TO authenticated
  WITH CHECK (
    added_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.club_votes v
       WHERE v.id = club_vote_options.vote_id
         AND v.closes_at > now()
         AND public.is_active_club_member(v.club_id)
    )
    AND public.club_vote_option_count(club_vote_options.vote_id) < 6
  );
