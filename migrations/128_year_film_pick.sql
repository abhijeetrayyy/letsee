-- 128: a film of the year, chosen by the person and never picked for them.
--
-- "Your 2026" (docs/design/BUILD_PLAN.md, phase 3) ends on one question:
-- which was your film of the year? The answer belongs on the year's row, so a
-- published year shows it to visitors through the existing public-read policy
-- (059) and nothing else opens up. Name and image are copied from the
-- person's own diary by /api/year-review at the moment they choose, so a
-- visitor's page needs no second read.
--
-- The policies from 059 already cover the new columns: "year_reviews_self"
-- lets a person write only their own row, "year_reviews_public_read" shows a
-- row only when is_public.

BEGIN;

ALTER TABLE public.year_reviews ADD COLUMN IF NOT EXISTS film_item_id text;
ALTER TABLE public.year_reviews ADD COLUMN IF NOT EXISTS film_item_type text;
ALTER TABLE public.year_reviews ADD COLUMN IF NOT EXISTS film_item_name text;
ALTER TABLE public.year_reviews ADD COLUMN IF NOT EXISTS film_image_url text;

ALTER TABLE public.year_reviews DROP CONSTRAINT IF EXISTS year_reviews_film_type_check;
ALTER TABLE public.year_reviews
  ADD CONSTRAINT year_reviews_film_type_check
  CHECK (film_item_type IS NULL OR film_item_type IN ('movie', 'tv'));

-- A pick is whole or absent: never an id without its type.
ALTER TABLE public.year_reviews DROP CONSTRAINT IF EXISTS year_reviews_film_whole_check;
ALTER TABLE public.year_reviews
  ADD CONSTRAINT year_reviews_film_whole_check
  CHECK ((film_item_id IS NULL) = (film_item_type IS NULL));

COMMIT;
