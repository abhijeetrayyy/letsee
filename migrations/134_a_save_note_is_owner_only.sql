-- 134_a_save_note_is_owner_only.sql
--
-- NOT BEFORE the code that reads saves through my_save_plans() (133) is live.
-- The older code selects these columns by name, and Watch later, Home and the
-- mark sheet would answer "permission denied" for everyone until it is.
--
-- Takes save_note, save_for, save_for_date, save_with_user_id and
-- save_with_name off the row anyone who may see your profile can read. A policy
-- can't do this: row-level security filters rows, and what you've saved is
-- meant to be visible. Same instrument as 072 and 076, for the same reason.
--
-- Consequences, as there:
--   * `select("*")` on user_media_status fails for anon and authenticated.
--   * An upsert may not name these columns: ON CONFLICT DO UPDATE reads
--     EXCLUDED.x, which needs SELECT on x. They are written with a plain UPDATE
--     after the row exists (utils/mediaStatus.ts).
--   * A column added to user_media_status later needs its own two GRANT lines.
--   * service_role is untouched.
--
-- Idempotent.

REVOKE SELECT ON TABLE public.user_media_status FROM anon, authenticated;
GRANT SELECT(user_id) ON TABLE public.user_media_status TO anon;
GRANT SELECT(item_id) ON TABLE public.user_media_status TO anon;
GRANT SELECT(item_type) ON TABLE public.user_media_status TO anon;
GRANT SELECT(item_name) ON TABLE public.user_media_status TO anon;
GRANT SELECT(image_url) ON TABLE public.user_media_status TO anon;
GRANT SELECT(item_adult) ON TABLE public.user_media_status TO anon;
GRANT SELECT(genres) ON TABLE public.user_media_status TO anon;
GRANT SELECT(status) ON TABLE public.user_media_status TO anon;
GRANT SELECT(updated_at) ON TABLE public.user_media_status TO anon;
GRANT SELECT(watch_count) ON TABLE public.user_media_status TO anon;
GRANT SELECT(saved_at) ON TABLE public.user_media_status TO anon;
GRANT SELECT(user_id) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(item_id) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(item_type) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(item_name) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(image_url) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(item_adult) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(genres) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(status) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(updated_at) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(watch_count) ON TABLE public.user_media_status TO authenticated;
GRANT SELECT(saved_at) ON TABLE public.user_media_status TO authenticated;
