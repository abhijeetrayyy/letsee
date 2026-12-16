-- 130_game_results.sql
--
-- Play (docs/design/BUILD_PLAN.md, phase 6): one row per person, game and
-- day — the finished round of Frame of the day, Cast chain or Who said it?.
--
-- The puzzles themselves are static files (scripts/puzzles/build.ts); this is
-- only the result, written once from the browser when a round ends, so your
-- people can see how you did today. The score means what its game says:
-- frame, the clue you got it on (1–5, 0 when all five went by); chain, the
-- wrong turns on the way (0 is none); who, the takes you placed right.
--
-- A score lives inside its own day. There is no running total, nothing reads
-- across days, and nothing here is shown as an order of people.
--
-- Read: your own rows, and those of people you share a room with
-- (`is_my_person`, 111 — about the caller only; never `are_people`, which is
-- internal). Write: only your own rows. Signed out, nothing.
--
-- Until this is applied the app plays without it: the client treats a
-- missing table as "results aren't kept yet" (src/lib/play/results.ts).
--
-- Idempotent.

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_results (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  game text NOT NULL CHECK (game IN ('frame', 'chain', 'who')),
  puzzle_date date NOT NULL,
  score smallint NOT NULL CHECK (score >= 0 AND score <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game, puzzle_date)
);

-- Today's results for everyone you can see: the one read Play and Home make.
CREATE INDEX IF NOT EXISTS game_results_day_idx ON public.game_results (puzzle_date, game);

ALTER TABLE public.game_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS game_results_select_own_or_people ON public.game_results;
CREATE POLICY game_results_select_own_or_people ON public.game_results
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_my_person(user_id));

DROP POLICY IF EXISTS game_results_insert_own ON public.game_results;
CREATE POLICY game_results_insert_own ON public.game_results
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS game_results_update_own ON public.game_results;
CREATE POLICY game_results_update_own ON public.game_results
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON TABLE public.game_results FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.game_results TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'game_results' AND policyname = 'game_results_select_own_or_people'
  ) THEN
    RAISE EXCEPTION 'game_results has no read policy';
  END IF;
  IF has_table_privilege('anon', 'public.game_results', 'SELECT') THEN
    RAISE EXCEPTION 'game_results is readable signed out';
  END IF;
  RAISE NOTICE 'verified: game_results in place, read by you and your people, written only by you';
END $$;

COMMIT;
