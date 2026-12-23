-- 135 — A picture of your own, and a private profile's four stay private.
--
-- 1. Pictures. A profile picture was a link you pasted, so nobody had one: two
--    people tried, and both pasted the address of a website. `avatars` is a
--    public bucket (a face is shown to whoever sees the name) that holds one
--    small square per person, cut down in the browser before it is sent
--    (lib/profile/avatar). Each person can write only inside the folder named
--    after their own id, and only a picture under 200 KB.
--
-- 2. `user_favorite_display` was readable by everyone, whatever the profile's
--    visibility said: the pages hid a private profile's four, the API didn't.
--    It now asks the same question `favorite_items` does.
--
-- Safe to run twice.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 204800, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Listing is for its owner only: the app removes the old picture after a new
-- one. Showing a picture goes through the public address and needs no policy.
DROP POLICY IF EXISTS avatars_select_own ON storage.objects;
CREATE POLICY avatars_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS avatars_insert_own ON storage.objects;
CREATE POLICY avatars_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS avatars_delete_own ON storage.objects;
CREATE POLICY avatars_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS user_favorite_display_select ON public.user_favorite_display;
CREATE POLICY user_favorite_display_select ON public.user_favorite_display
  FOR SELECT
  USING ((auth.uid() = user_id) OR public.profile_visible_to_viewer(user_id));
