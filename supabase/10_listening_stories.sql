-- =============================================================================
-- 10: STORIES DE "OUVINDO AGORA" (LISTENING STORIES) NA TELA INICIAL
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.user_listening_stories (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track_title text NOT NULL,
  artist_name text NOT NULL,
  album_title text,
  album_cover text,
  source_app text DEFAULT 'Player Local',
  is_playing boolean NOT NULL DEFAULT true,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT user_listening_stories_pkey PRIMARY KEY (id),
  CONSTRAINT user_listening_stories_user_unique UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_listening_stories_active
  ON public.user_listening_stories (expires_at DESC, updated_at DESC);

ALTER TABLE public.user_listening_stories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view active stories" ON public.user_listening_stories;
CREATE POLICY "Authenticated users can view active stories"
  ON public.user_listening_stories
  FOR SELECT
  TO authenticated
  USING (
    expires_at > now()
    AND (
      auth.uid() = user_id
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = user_listening_stories.user_id
          AND COALESCE(p.profile_visibility, 'public') <> 'private'
      )
      OR EXISTS (
        SELECT 1
        FROM public.friendships f
        WHERE f.status = 'accepted'
          AND (
            (f.user_id = auth.uid() AND f.friend_id = user_listening_stories.user_id)
            OR (f.friend_id = auth.uid() AND f.user_id = user_listening_stories.user_id)
          )
      )
    )
  );

DROP POLICY IF EXISTS "Users can upsert own story" ON public.user_listening_stories;
CREATE POLICY "Users can upsert own story"
  ON public.user_listening_stories
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own story" ON public.user_listening_stories;
CREATE POLICY "Users can update own story"
  ON public.user_listening_stories
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own story" ON public.user_listening_stories;
CREATE POLICY "Users can delete own story"
  ON public.user_listening_stories
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
