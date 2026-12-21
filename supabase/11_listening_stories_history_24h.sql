-- =============================================================================
-- 11: HISTORICO DE 24H DO MUSIC STORY + JANELA DE 3 MINUTOS + LIMPEZA AUTOMATICA
-- =============================================================================

-- 1. Colunas extras na tabela principal user_listening_stories
ALTER TABLE public.user_listening_stories
  ADD COLUMN IF NOT EXISTS duration_sec integer,
  ADD COLUMN IF NOT EXISTS playing_until timestamp with time zone;

-- 2. Tabela de historico de 24h das musicas ouvidas no Music Story
CREATE TABLE IF NOT EXISTS public.user_listening_story_tracks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  track_title text NOT NULL,
  artist_name text NOT NULL,
  album_title text,
  album_cover text,
  duration_sec integer,
  source_app text DEFAULT 'Streaming',
  played_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT user_listening_story_tracks_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_story_tracks_user_active
  ON public.user_listening_story_tracks (user_id, expires_at DESC, played_at DESC);

CREATE INDEX IF NOT EXISTS idx_story_tracks_expires
  ON public.user_listening_story_tracks (expires_at);

ALTER TABLE public.user_listening_story_tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view active story tracks" ON public.user_listening_story_tracks;
CREATE POLICY "Authenticated users can view active story tracks"
  ON public.user_listening_story_tracks
  FOR SELECT
  TO authenticated
  USING (
    expires_at > now()
    AND (
      auth.uid() = user_id
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = user_listening_story_tracks.user_id
          AND COALESCE(p.profile_visibility, 'public') <> 'private'
      )
      OR EXISTS (
        SELECT 1
        FROM public.friendships f
        WHERE f.status = 'accepted'
          AND (
            (f.user_id = auth.uid() AND f.friend_id = user_listening_story_tracks.user_id)
            OR (f.friend_id = auth.uid() AND f.user_id = user_listening_story_tracks.user_id)
          )
      )
    )
  );

DROP POLICY IF EXISTS "Users can insert own story tracks" ON public.user_listening_story_tracks;
CREATE POLICY "Users can insert own story tracks"
  ON public.user_listening_story_tracks
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own story tracks" ON public.user_listening_story_tracks;
CREATE POLICY "Users can update own story tracks"
  ON public.user_listening_story_tracks
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own story tracks" ON public.user_listening_story_tracks;
CREATE POLICY "Users can delete own story tracks"
  ON public.user_listening_story_tracks
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- 3. Funcao e trigger de limpeza automatica: remove da base tudo que ja passou de 24h
CREATE OR REPLACE FUNCTION public.purge_expired_listening_stories()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.user_listening_story_tracks WHERE expires_at <= now();
  DELETE FROM public.user_listening_stories WHERE expires_at <= now();
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_purge_expired_story_tracks ON public.user_listening_story_tracks;
CREATE TRIGGER trg_purge_expired_story_tracks
  AFTER INSERT OR UPDATE ON public.user_listening_story_tracks
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.purge_expired_listening_stories();

DROP TRIGGER IF EXISTS trg_purge_expired_stories ON public.user_listening_stories;
CREATE TRIGGER trg_purge_expired_stories
  AFTER INSERT OR UPDATE ON public.user_listening_stories
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.purge_expired_listening_stories();
