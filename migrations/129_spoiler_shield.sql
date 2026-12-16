-- 129_spoiler_shield.sql
--
-- The spoiler shield (docs/design/BUILD_PLAN.md, phase 1). One setting, on by
-- default: with it on, the title pages hide what lies past your place in a
-- series — future episode titles, stills and synopses, cast episode counts,
-- friends' notes past your episode, trailers for seasons ahead of you. Off,
-- everything shows.
--
-- Read in the browser by `useSpoilerShield` (components/tv) under the users
-- table's existing policies, with the column grant below, and written from
-- Settings the same way the privacy switches are. Until this column exists the hook treats the shield as
-- on, so the code ships safely ahead of the migration.
--
-- Idempotent.

BEGIN;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS spoiler_shield boolean NOT NULL DEFAULT true;

-- users carries column-level SELECT grants (000_baseline), so a new column is
-- unreadable from the browser until granted. Signed-in readers only: anon has
-- no shield of its own to read. UPDATE is already granted table-wide, with
-- the users self policy limiting it to your own row.
GRANT SELECT(spoiler_shield) ON TABLE public.users TO authenticated;

COMMIT;
