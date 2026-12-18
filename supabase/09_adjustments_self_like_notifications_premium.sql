-- =============================================================================
-- 09: AJUSTES DE AUTO-CURTIDA, NOTIFICAÇÕES DUPLICADAS E USUÁRIOS PREMIUM
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. IMPEDIR AUTO-CURTIDA EM POSTS/ATIVIDADES E AVALIAÇÕES
-- -----------------------------------------------------------------------------

-- Remove eventuais auto-curtidas já existentes
DELETE FROM public.feed_post_likes fpl
USING public.feed_posts fp
WHERE fpl.post_id = fp.id
  AND fpl.user_id = fp.user_id;

DELETE FROM public.album_review_likes arl
USING public.album_reviews ar
WHERE arl.review_id = ar.id
  AND arl.user_id = ar.user_id;

-- Trigger para bloquear auto-curtida em feed_post_likes
CREATE OR REPLACE FUNCTION public.prevent_feed_post_self_like()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  post_owner uuid;
BEGIN
  SELECT user_id INTO post_owner
  FROM public.feed_posts
  WHERE id = NEW.post_id;

  IF post_owner IS NOT NULL AND post_owner = NEW.user_id THEN
    RAISE EXCEPTION 'Você não pode curtir sua própria publicação ou atividade.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_feed_post_self_like ON public.feed_post_likes;
CREATE TRIGGER trg_prevent_feed_post_self_like
  BEFORE INSERT ON public.feed_post_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_feed_post_self_like();

-- Trigger para bloquear auto-curtida em album_review_likes
CREATE OR REPLACE FUNCTION public.prevent_album_review_self_like()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  review_owner uuid;
BEGIN
  SELECT user_id INTO review_owner
  FROM public.album_reviews
  WHERE id = NEW.review_id;

  IF review_owner IS NOT NULL AND review_owner = NEW.user_id THEN
    RAISE EXCEPTION 'Você não pode curtir sua própria avaliação.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_album_review_self_like ON public.album_review_likes;
CREATE TRIGGER trg_prevent_album_review_self_like
  BEFORE INSERT ON public.album_review_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_album_review_self_like();

-- -----------------------------------------------------------------------------
-- 2. NOTIFICAÇÕES SEM DUPLICATAS NA BASE DE DADOS
-- -----------------------------------------------------------------------------

-- Garante ausência de curtidas duplicadas (post_id, user_id) e (review_id, user_id)
DELETE FROM public.feed_post_likes a
USING public.feed_post_likes b
WHERE a.ctid < b.ctid
  AND a.post_id = b.post_id
  AND a.user_id = b.user_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_feed_post_likes_unique_pair
  ON public.feed_post_likes (post_id, user_id);

DELETE FROM public.album_review_likes a
USING public.album_review_likes b
WHERE a.ctid < b.ctid
  AND a.review_id = b.review_id
  AND a.user_id = b.user_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_album_review_likes_unique_pair
  ON public.album_review_likes (review_id, user_id);

-- Tabela persistente de notificações por usuário com chave única de deduplicação
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  dedupe_key text NOT NULL,
  type text NOT NULL,
  category text NOT NULL DEFAULT 'social',
  title text NOT NULL,
  body text NOT NULL,
  route text,
  avatar_url text,
  thumbnail_url text,
  context_label text,
  is_read boolean NOT NULL DEFAULT false,
  is_dismissed boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT user_notifications_pkey PRIMARY KEY (id),
  CONSTRAINT user_notifications_user_dedupe_unique UNIQUE (user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
  ON public.user_notifications (user_id, created_at DESC)
  WHERE is_dismissed = false;

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.user_notifications;
CREATE POLICY "Users can view own notifications"
  ON public.user_notifications
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.user_notifications;
CREATE POLICY "Users can update own notifications"
  ON public.user_notifications
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own notifications" ON public.user_notifications;
CREATE POLICY "Users can delete own notifications"
  ON public.user_notifications
  FOR DELETE
  USING (auth.uid() = user_id);

-- Remove eventuais duplicatas pré-existentes caso a tabela já existisse
DELETE FROM public.user_notifications a
USING public.user_notifications b
WHERE a.ctid < b.ctid
  AND a.user_id = b.user_id
  AND a.dedupe_key = b.dedupe_key;

-- -----------------------------------------------------------------------------
-- 3. SUPORTE A USUÁRIOS PREMIUM (MUSICPRO) NA TABELA PROFILES
-- -----------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_pro boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pro_plan text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS pro_started_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS pro_expires_at timestamp with time zone;

CREATE INDEX IF NOT EXISTS idx_profiles_is_pro
  ON public.profiles (id)
  WHERE is_pro = true;

CREATE OR REPLACE FUNCTION public.is_user_pro(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    (
      SELECT
        p.is_pro
        AND (p.pro_expires_at IS NULL OR p.pro_expires_at > now())
      FROM public.profiles p
      WHERE p.id = target_user_id
    ),
    false
  );
$$;
