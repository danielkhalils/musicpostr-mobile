import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { AppEvents } from './storage';
import { loadExtendedSettings } from './settings.service';
import { getSecurityNotifications } from './security.service';
import { isProfileProActive, type UserProfileData } from './profile.service';

export type AppNotificationCategory = 'social' | 'music' | 'security' | 'system';

export type AppNotificationType =
  | 'welcome'
  | 'security_login'
  | 'security_2fa'
  | 'security_suspicious'
  | 'like'
  | 'comment'
  | 'community'
  | 'follower'
  | 'mention'
  | 'release'
  | 'award'
  | 'followed_list'
  | 'weekly_digest'
  | 'friend_review'
  | 'friend_listening'
  | 'idol_trending'
  | 'pro_vip';

export interface AppNotificationItem {
  id: string;
  type: AppNotificationType;
  category: AppNotificationCategory;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  isDefault?: boolean;
  route?: string;
  /** Imagem principal à esquerda (foto de perfil, foto do artista ou capa da comunidade) */
  avatarUrl?: string;
  /** Formato da imagem principal */
  avatarShape?: 'circle' | 'rounded';
  /** Nome do artista para resolução automática da foto oficial no CoverImage */
  artistNameForImage?: string;
  /** Miniatura à direita (capa do álbum, capa da comunidade ou capa da lista) */
  thumbnailUrl?: string;
  /** Título/artista do álbum da miniatura para fallback automático de capa */
  thumbnailAlbumTitle?: string;
  thumbnailAlbumArtist?: string;
  /** Rótulo de contexto discreto (ex: nome da comunidade, @username, artista) */
  contextLabel?: string;
  /** Chave semântica para impedir notificações duplicadas */
  dedupeKey?: string;
}

function normalizeNotifKeyPart(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function deduplicateNotifications<T extends Omit<AppNotificationItem, 'read'>>(
  list: T[]
): T[] {
  const seenIds = new Set<string>();
  const seenSemantic = new Set<string>();
  const unique: T[] = [];

  for (const item of list) {
    const idKey = String(item.id || '').trim();
    const semanticKey =
      item.dedupeKey ||
      `${item.type}|${normalizeNotifKeyPart(item.title)}|${normalizeNotifKeyPart(item.body)}|${normalizeNotifKeyPart(item.route)}`;

    if ((idKey && seenIds.has(idKey)) || seenSemantic.has(semanticKey)) {
      continue;
    }

    if (idKey) seenIds.add(idKey);
    seenSemantic.add(semanticKey);
    unique.push(item);
  }

  return unique;
}

const isWebSSR = Platform.OS === 'web' && typeof window === 'undefined';

const NOTIF_CACHE_TTL_MS = 20_000;
const notificationsCache = new Map<string, { items: AppNotificationItem[]; fetchedAt: number }>();
const inflightNotifications = new Map<string, Promise<AppNotificationItem[]>>();

export function invalidateNotificationsCache(userId?: string): void {
  if (userId) {
    notificationsCache.delete(userId);
  } else {
    notificationsCache.clear();
  }
}

export function getCachedUserNotifications(userId?: string): AppNotificationItem[] | null {
  if (!userId) return null;
  const cached = notificationsCache.get(userId);
  return cached ? cached.items : null;
}

function getReadIdsKey(userId: string) {
  return `musicpostr_notif_read_ids_${userId}`;
}

function getDismissedIdsKey(userId: string) {
  return `musicpostr_notif_dismissed_ids_${userId}`;
}

export async function getDismissedNotificationIds(userId: string): Promise<Set<string>> {
  if (isWebSSR || !userId) return new Set();
  try {
    const raw = await AsyncStorage.getItem(getDismissedIdsKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

export async function dismissNotification(
  userId: string,
  notificationId: string
): Promise<void> {
  return dismissNotifications(userId, [notificationId]);
}

export async function dismissNotifications(
  userId: string,
  ids: string[]
): Promise<void> {
  if (isWebSSR || !userId || ids.length === 0) return;
  try {
    const current = await getDismissedNotificationIds(userId);
    for (const id of ids) current.add(id);
    const trimmed = Array.from(current).slice(-400);
    await AsyncStorage.setItem(getDismissedIdsKey(userId), JSON.stringify(trimmed));
    invalidateNotificationsCache(userId);
    AppEvents.emit('musicpostr:notifications-updated');
  } catch {
    // ignore
  }
}

export async function getReadNotificationIds(userId: string): Promise<Set<string>> {
  if (isWebSSR || !userId) return new Set();
  try {
    const raw = await AsyncStorage.getItem(getReadIdsKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

export async function markNotificationAsRead(
  userId: string,
  notificationId: string
): Promise<void> {
  if (isWebSSR || !userId) return;
  try {
    const current = await getReadNotificationIds(userId);
    if (current.has(notificationId)) return;
    current.add(notificationId);
    const trimmed = Array.from(current).slice(-200);
    await AsyncStorage.setItem(getReadIdsKey(userId), JSON.stringify(trimmed));
    invalidateNotificationsCache(userId);
    AppEvents.emit('musicpostr:notifications-updated');
  } catch {
    // ignore
  }
}

export async function markAllNotificationsAsRead(
  userId: string,
  ids: string[]
): Promise<void> {
  if (isWebSSR || !userId || ids.length === 0) return;
  try {
    const current = await getReadNotificationIds(userId);
    for (const id of ids) current.add(id);
    const trimmed = Array.from(current).slice(-250);
    await AsyncStorage.setItem(getReadIdsKey(userId), JSON.stringify(trimmed));
    invalidateNotificationsCache(userId);
    AppEvents.emit('musicpostr:notifications-updated');
  } catch {
    // ignore
  }
}

/**
 * Busca e agrega todas as notificações padrão e as habilitadas pelo usuário nas configurações,
 * enriquecidas com fotos de perfil, fotos de artistas, capas de álbuns e imagens de comunidades.
 */
export async function fetchUserNotifications(
  userId: string,
  profile?: Partial<UserProfileData> | null,
  options?: { forceRefresh?: boolean }
): Promise<AppNotificationItem[]> {
  if (!userId) return [];

  const forceRefresh = Boolean(options?.forceRefresh);
  if (!forceRefresh) {
    const cached = notificationsCache.get(userId);
    if (cached && Date.now() - cached.fetchedAt < NOTIF_CACHE_TTL_MS) {
      return cached.items;
    }
    const pending = inflightNotifications.get(userId);
    if (pending) return pending;
  }

  const task = (async (): Promise<AppNotificationItem[]> => {

  const [ext, readIds, dismissedIds, securityNotifs] = await Promise.all([
    loadExtendedSettings(userId),
    getReadNotificationIds(userId),
    getDismissedNotificationIds(userId),
    getSecurityNotifications(userId),
  ]);

  const communityEnabled = profile?.community_notif ?? true;
  const releasesEnabled = profile?.releases_notif ?? false;
  const isProUser = Boolean(ext.isPro || isProfileProActive(profile));
  const usernameLower = (profile?.username || '').trim().toLowerCase();
  const myAvatarUrl = profile?.avatar_url || undefined;
  const lang = ext.language || 'pt-BR';

  const pickLang = (pt: string, en: string, es: string) =>
    lang === 'en-US' ? en : lang === 'es-ES' ? es : pt;

  const items: Omit<AppNotificationItem, 'read'>[] = [];

  // 1. Notificações padrão da conta / boas-vindas
  items.push({
    id: `default_welcome_${userId}`,
    type: 'welcome',
    category: 'system',
    title: pickLang(
      'Bem-vindo à Central de Notificações',
      'Welcome to the Notification Center',
      'Bienvenido al Centro de Notificaciones'
    ),
    body: pickLang(
      'Aqui aparecem os alertas padrão da sua conta e todas as notificações que você habilitou nas configurações.',
      'Default account alerts and all notifications you enabled in Settings appear here.',
      'Aquí aparecen las alertas predeterminadas de tu cuenta y todas las notificaciones que activaste en Configuración.'
    ),
    createdAt: profile?.created_at || new Date(Date.now() - 86_400_000).toISOString(),
    isDefault: true,
    route: '/settings',
    contextLabel: 'Musicpostr',
  });

  // 2. Alertas de segurança e atividade de login (padrão / quando loginAlerts ativo)
  for (const sec of securityNotifs) {
    if (sec.type === 'security_login' && !ext.loginAlerts) continue;
    items.push({
      id: sec.id,
      type: sec.type,
      category: 'security',
      title: sec.title,
      body: sec.body,
      createdAt: sec.createdAt,
      isDefault: true,
      route: '/settings?section=security',
      avatarUrl: myAvatarUrl,
      avatarShape: 'circle',
      contextLabel: pickLang('Segurança da Conta', 'Account Security', 'Seguridad de la Cuenta'),
    });
  }

  // Se notificações push/app estiverem ativas, agrega eventos sociais e musicais em paralelo
  if (ext.pushNotifEnabled) {
    const topLevelTasks: Promise<void>[] = [];

    // 3. Interações sociais (curtidas, comentários, comunidades, menções, novos amigos)
    if (communityEnabled) {
      topLevelTasks.push(
        (async () => {
          const myPostsRes = await supabase
            .from('feed_posts')
            .select('id, album_id, album_title, artist_name, album_cover')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20);

          const myPosts = Array.isArray(myPostsRes.data) ? myPostsRes.data : [];
          const myPostMap = new Map<
            string,
            { albumId?: string; albumTitle?: string; artistName?: string; albumCover?: string }
          >();
          for (const p of myPosts as any[]) {
            myPostMap.set(String(p.id), {
              albumId: p.album_id ? String(p.album_id) : undefined,
              albumTitle: p.album_title ? String(p.album_title) : 'sua avaliação',
              artistName: p.artist_name ? String(p.artist_name) : undefined,
              albumCover: p.album_cover ? String(p.album_cover) : undefined,
            });
          }
          const myPostIds = Array.from(myPostMap.keys());

          const tasks: Promise<void>[] = [];

      // 3a. Curtidas nas reviews/posts (avatar do usuário + capa do álbum)
      if (ext.notifLikes && myPostIds.length > 0) {
        tasks.push(
          (async () => {
            const { data } = await supabase
              .from('feed_post_likes')
              .select('id, post_id, user_id, created_at')
              .in('post_id', myPostIds)
              .neq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(10);

            if (!Array.isArray(data) || data.length === 0) return;

            const likerIds = Array.from(new Set(data.map((r: any) => r.user_id).filter(Boolean)));
            const { data: likerProfiles } =
              likerIds.length > 0
                ? await supabase
                    .from('profiles')
                    .select('id, full_name, username, avatar_url')
                    .in('id', likerIds)
                : { data: [] };

            const profileById = new Map<
              string,
              { name: string; username?: string; avatar?: string }
            >();
            for (const lp of (likerProfiles || []) as any[]) {
              profileById.set(String(lp.id), {
                name: lp.full_name || (lp.username ? `@${lp.username}` : 'Alguém'),
                username: lp.username || undefined,
                avatar: lp.avatar_url || undefined,
              });
            }

            for (const row of data as any[]) {
              const postInfo = myPostMap.get(String(row.post_id));
              const actor = profileById.get(String(row.user_id));
              const actorName = actor?.name || 'Alguém';
              items.push({
                id: `like_${row.id}`,
                type: 'like',
                category: 'social',
                title: pickLang(
                  'Nova curtida na sua review',
                  'New like on your review',
                  'Nuevo me gusta en tu reseña'
                ),
                body: pickLang(
                  `${actorName} curtiu sua publicação sobre ${postInfo?.albumTitle || 'um álbum'}.`,
                  `${actorName} liked your post about ${postInfo?.albumTitle || 'an album'}.`,
                  `A ${actorName} le gustó tu publicación sobre ${postInfo?.albumTitle || 'un álbum'}.`
                ),
                createdAt: row.created_at || new Date().toISOString(),
                route: `/post/${row.post_id}`,
                avatarUrl: actor?.avatar,
                avatarShape: 'circle',
                thumbnailUrl: postInfo?.albumCover,
                thumbnailAlbumTitle: postInfo?.albumTitle,
                thumbnailAlbumArtist: postInfo?.artistName,
                contextLabel: actor?.username ? `@${actor.username}` : undefined,
                dedupeKey: `like:${row.post_id}:${row.user_id}`,
              });
            }
          })()
        );
      }

      // 3b. Comentários e respostas nas suas reviews (avatar do autor + capa do álbum)
      if (ext.notifComments && myPostIds.length > 0) {
        tasks.push(
          (async () => {
            const { data } = await supabase
              .from('feed_post_comments')
              .select('id, post_id, user_id, author, avatar, text, created_at')
              .in('post_id', myPostIds)
              .neq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(10);

            if (!Array.isArray(data)) return;

            for (const row of data as any[]) {
              const postInfo = myPostMap.get(String(row.post_id));
              const snippet = String(row.text || '').trim().slice(0, 80);
              items.push({
                id: `comment_${row.id}`,
                type: 'comment',
                category: 'social',
                title: pickLang(
                  `${row.author || 'Usuário'} comentou na sua review`,
                  `${row.author || 'User'} commented on your review`,
                  `${row.author || 'Usuario'} comentó en tu reseña`
                ),
                body: snippet
                  ? `"${snippet}" — ${postInfo?.albumTitle || ''}`
                  : pickLang(
                      `Novo comentário em ${postInfo?.albumTitle || 'sua publicação'}.`,
                      `New comment on ${postInfo?.albumTitle || 'your post'}.`,
                      `Nuevo comentario en ${postInfo?.albumTitle || 'tu publicación'}.`
                    ),
                createdAt: row.created_at || new Date().toISOString(),
                route: `/post/${row.post_id}`,
                avatarUrl: row.avatar || undefined,
                avatarShape: 'circle',
                thumbnailUrl: postInfo?.albumCover,
                thumbnailAlbumTitle: postInfo?.albumTitle,
                thumbnailAlbumArtist: postInfo?.artistName,
                contextLabel: postInfo?.albumTitle,
                dedupeKey: `post_comment:${row.id}`,
              });
            }
          })()
        );
      }

      // 3c. Atividades nas Comunidades de Álbuns em que você participa (imagem da comunidade + foto de perfil)
      if (ext.notifComments) {
        tasks.push(
          (async () => {
            const { data: memberships } = await supabase
              .from('album_community_members')
              .select('album_id')
              .eq('user_id', userId)
              .limit(15);

            const joinedAlbumIds = (memberships || [])
              .map((m: any) => String(m.album_id))
              .filter(Boolean);
            if (joinedAlbumIds.length === 0) return;

            const [commInfoRes, commCommentsRes] = await Promise.all([
              supabase
                .from('album_communities')
                .select('album_id, title, artist_name, cover')
                .in('album_id', joinedAlbumIds),
              supabase
                .from('album_community_comments')
                .select(
                  'id, album_id, user_id, author_name, author_username, author_avatar, content, created_at'
                )
                .in('album_id', joinedAlbumIds)
                .neq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(8),
            ]);

            const commMap = new Map<
              string,
              { title: string; artistName: string; cover?: string }
            >();
            for (const c of (commInfoRes.data || []) as any[]) {
              commMap.set(String(c.album_id), {
                title: c.title || 'Comunidade',
                artistName: c.artist_name || '',
                cover: c.cover || undefined,
              });
            }

            for (const row of (commCommentsRes.data || []) as any[]) {
              const comm = commMap.get(String(row.album_id));
              const snippet = String(row.content || '').trim().slice(0, 90);
              items.push({
                id: `community_comment_${row.id}`,
                type: 'community',
                category: 'social',
                title: pickLang(
                  `Nova mensagem em ${comm?.title || 'Comunidade'}`,
                  `New message in ${comm?.title || 'Community'}`,
                  `Nuevo mensaje en ${comm?.title || 'Comunidad'}`
                ),
                body: `${row.author_name || `@${row.author_username}`}: "${snippet}"`,
                createdAt: row.created_at || new Date().toISOString(),
                route: `/community/${row.album_id}`,
                avatarUrl: row.author_avatar || comm?.cover,
                avatarShape: 'circle',
                thumbnailUrl: comm?.cover,
                thumbnailAlbumTitle: comm?.title,
                thumbnailAlbumArtist: comm?.artistName,
                contextLabel: pickLang('Comunidade', 'Community', 'Comunidad'),
              });
            }
          })()
        );
      }

      // 3d. Menções (@username) com foto de perfil + capa do post
      if (ext.notifMentions && usernameLower) {
        tasks.push(
          (async () => {
            const { data } = await supabase
              .from('feed_post_comments')
              .select('id, post_id, user_id, author, avatar, text, created_at')
              .ilike('text', `%@${usernameLower}%`)
              .neq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(8);

            if (!Array.isArray(data) || data.length === 0) return;

            const postIds = Array.from(new Set(data.map((r: any) => r.post_id).filter(Boolean)));
            const { data: mentionedPosts } =
              postIds.length > 0
                ? await supabase
                    .from('feed_posts')
                    .select('id, album_id, album_title, artist_name, album_cover')
                    .in('id', postIds)
                : { data: [] };

            const postMap = new Map<
              string,
              { albumId?: string; albumTitle?: string; artistName?: string; albumCover?: string }
            >();
            for (const mp of (mentionedPosts || []) as any[]) {
              postMap.set(String(mp.id), {
                albumId: mp.album_id ? String(mp.album_id) : undefined,
                albumTitle: mp.album_title || undefined,
                artistName: mp.artist_name || undefined,
                albumCover: mp.album_cover || undefined,
              });
            }

            for (const row of data as any[]) {
              const pInfo = postMap.get(String(row.post_id));
              items.push({
                id: `mention_${row.id}`,
                type: 'mention',
                category: 'social',
                title: pickLang(
                  `${row.author || 'Alguém'} mencionou você`,
                  `${row.author || 'Someone'} mentioned you`,
                  `${row.author || 'Alguien'} te mencionó`
                ),
                body: String(row.text || '').trim().slice(0, 100),
                createdAt: row.created_at || new Date().toISOString(),
                route: pInfo?.albumId
                  ? `/album/${pInfo.albumId}?postId=${row.post_id}&openComments=1`
                  : `/(tabs)?postId=${row.post_id}&openComments=1`,
                avatarUrl: row.avatar || undefined,
                avatarShape: 'circle',
                thumbnailUrl: pInfo?.albumCover,
                thumbnailAlbumTitle: pInfo?.albumTitle,
                thumbnailAlbumArtist: pInfo?.artistName,
                contextLabel: pickLang('Menção', 'Mention', 'Mención'),
                dedupeKey: `post_comment:${row.id}`,
              });
            }
          })()
        );
      }

      // 3e. Novos amigos e solicitações (com foto de perfil do usuário)
      if (ext.notifNewFollowers) {
        tasks.push(
          (async () => {
            const { data } = await supabase
              .from('friendships')
              .select('id, user_id, friend_id, status, created_at')
              .or(`friend_id.eq.${userId},user_id.eq.${userId}`)
              .in('status', ['pending', 'accepted'])
              .order('created_at', { ascending: false })
              .limit(10);

            if (!Array.isArray(data) || data.length === 0) return;

            const otherIds = Array.from(
              new Set(
                data
                  .map((r: any) => (r.user_id === userId ? r.friend_id : r.user_id))
                  .filter(Boolean)
              )
            );
            const { data: profilesData } =
              otherIds.length > 0
                ? await supabase
                    .from('profiles')
                    .select('id, full_name, username, avatar_url')
                    .in('id', otherIds)
                : { data: [] };

            const profileMap = new Map<
              string,
              { name: string; username: string; avatar?: string }
            >();
            for (const p of (profilesData || []) as any[]) {
              profileMap.set(String(p.id), {
                name: p.full_name || `@${p.username}`,
                username: p.username || '',
                avatar: p.avatar_url || undefined,
              });
            }

            for (const row of data as any[]) {
              const isIncomingPending = row.status === 'pending' && row.friend_id === userId;
              const isAccepted = row.status === 'accepted';
              if (!isIncomingPending && !isAccepted) continue;

              const otherId = row.user_id === userId ? row.friend_id : row.user_id;
              const info = profileMap.get(String(otherId));
              if (!info) continue;

              items.push({
                id: `friend_${row.id}_${row.status}`,
                type: 'follower',
                category: 'social',
                title: isIncomingPending
                  ? pickLang(
                      'Nova solicitação de amizade',
                      'New friend request',
                      'Nueva solicitud de amistad'
                    )
                  : pickLang(
                      'Nova conexão na comunidade',
                      'New community connection',
                      'Nueva conexión en la comunidad'
                    ),
                body: isIncomingPending
                  ? pickLang(
                      `${info.name} (@${info.username}) enviou uma solicitação de amizade.`,
                      `${info.name} (@${info.username}) sent you a friend request.`,
                      `${info.name} (@${info.username}) te envió una solicitud de amistad.`
                    )
                  : pickLang(
                      `Você e ${info.name} (@${info.username}) agora são amigos.`,
                      `You and ${info.name} (@${info.username}) are now friends.`,
                      `Tú y ${info.name} (@${info.username}) ahora son amigos.`
                    ),
                createdAt: row.created_at || new Date().toISOString(),
                route: info.username ? `/user/${info.username}` : '/friends',
                avatarUrl: info.avatar,
                avatarShape: 'circle',
                contextLabel: info.username ? `@${info.username}` : undefined,
                dedupeKey: `follower:${otherId}:${row.status}`,
              });
            }
          })()
        );
      }

          await Promise.all(tasks);
        })()
      );
    }

    // 4. Lançamentos (álbuns e singles) e Indicações a Premiações do mês/ano corrente
    // para artistas que o usuário segue ou é superfã
    topLevelTasks.push(
      (async () => {
        try {
      const [followedRes, superfanRes] = await Promise.all([
        supabase
          .from('user_followed_artists')
          .select('artist_id')
          .eq('user_id', userId)
          .limit(30),
        supabase
          .from('user_superfan_artists')
          .select('artist_id')
          .eq('user_id', userId)
          .limit(30),
      ]);

      const artistIdSet = new Set<string>();
      for (const r of (followedRes.data || []) as any[]) {
        if (r?.artist_id) artistIdSet.add(String(r.artist_id));
      }
      for (const r of (superfanRes.data || []) as any[]) {
        if (r?.artist_id) artistIdSet.add(String(r.artist_id));
      }

      const artistIds = Array.from(artistIdSet);
      if (artistIds.length > 0) {
        const now = new Date();
        const currentYear = String(now.getFullYear());
        const currentMonthPrefix = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

        const [albumsRes, artistsRes] = await Promise.all([
          supabase
            .from('albums')
            .select('id, title, artist_id, artist_name, cover_medium, cover_big, release_date, record_type, created_at')
            .in('artist_id', artistIds)
            .order('release_date', { ascending: false })
            .limit(30),
          supabase
            .from('artists')
            .select('id, name, image_url')
            .in('id', artistIds),
        ]);

        const artistPhotoMap = new Map<string, string>();
        for (const a of (artistsRes.data || []) as any[]) {
          if (a.image_url) artistPhotoMap.set(String(a.id), String(a.image_url));
        }

        const artistAlbums = (albumsRes.data || []) as any[];
        const albumById = new Map<string, any>();
        for (const alb of artistAlbums) {
          albumById.set(String(alb.id), alb);
        }

        // 4a. Álbuns e Singles lançados no mês/ano corrente (ou recentes se releasesEnabled)
        const currentMonthReleases = artistAlbums.filter((alb) =>
          String(alb.release_date || '').startsWith(currentMonthPrefix)
        );
        const releasePool =
          currentMonthReleases.length > 0
            ? currentMonthReleases.slice(0, 8)
            : releasesEnabled
              ? artistAlbums.filter((alb) => String(alb.release_date || '').startsWith(currentYear)).slice(0, 5)
              : [];

        for (const alb of releasePool) {
          const albumCover = alb.cover_medium || alb.cover_big || undefined;
          const isSingle = String(alb.record_type || '').toLowerCase() === 'single';
          const isEp = String(alb.record_type || '').toLowerCase() === 'ep';
          const kindLabelPt = isSingle ? 'Novo single' : isEp ? 'Novo EP' : 'Lançamento';
          const kindLabelEn = isSingle ? 'New single' : isEp ? 'New EP' : 'New release';
          const kindLabelEs = isSingle ? 'Nuevo sencillo' : isEp ? 'Nuevo EP' : 'Nuevo lanzamiento';

          items.push({
            id: `release_${alb.id}`,
            type: 'release',
            category: 'music',
            title: pickLang(
              `${kindLabelPt} de ${alb.artist_name}`,
              `${kindLabelEn} by ${alb.artist_name}`,
              `${kindLabelEs} de ${alb.artist_name}`
            ),
            body: pickLang(
              `"${alb.title}" já está disponível para avaliar no Musicpostr.`,
              `"${alb.title}" is now available to rate on Musicpostr.`,
              `"${alb.title}" ya está disponible para calificar en Musicpostr.`
            ),
            createdAt: alb.created_at || new Date().toISOString(),
            route: `/album/${alb.id}`,
            avatarUrl: artistPhotoMap.get(String(alb.artist_id)),
            avatarShape: 'circle',
            artistNameForImage: alb.artist_name,
            thumbnailUrl: albumCover,
            thumbnailAlbumTitle: alb.title,
            thumbnailAlbumArtist: alb.artist_name,
            contextLabel: pickLang(kindLabelPt, kindLabelEn, kindLabelEs),
          });
        }

        // 4b. Indicações e vitórias em premiações de artistas seguidos e superfãs
        const superfanArtistIdSet = new Set<string>(
          ((superfanRes.data || []) as any[])
            .map((r) => (r?.artist_id ? String(r.artist_id) : ''))
            .filter(Boolean)
        );
        const includeAllProAwards = Boolean(isProUser && ext.superfanAwardsNotif);
        const followedAlbumIds = artistAlbums.map((a) => String(a.id)).filter(Boolean);
        if (followedAlbumIds.length > 0) {
          let awardsQuery = supabase
            .from('album_awards')
            .select('id, album_id, ceremony_name, award_name, category, year, is_winner, created_at')
            .in('album_id', followedAlbumIds)
            .order('created_at', { ascending: false })
            .limit(includeAllProAwards ? 40 : 15);

          if (!includeAllProAwards) {
            awardsQuery = awardsQuery.eq('year', currentYear);
          }

          const { data: awardsData } = await awardsQuery;

          for (const aw of (awardsData || []) as any[]) {
            const alb = albumById.get(String(aw.album_id));
            const isSuperfanAlbum = Boolean(
              alb?.artist_id && superfanArtistIdSet.has(String(alb.artist_id))
            );
            const createdIso = String(aw.created_at || '');
            // Usuários gratuitos recebem apenas do mês corrente; Musicpro recebe indicações e vitórias de todos os ídolos e superfãs
            if (!includeAllProAwards) {
              if (String(aw.year || '') !== currentYear) continue;
              if (createdIso && !createdIso.startsWith(currentMonthPrefix)) {
                continue;
              }
            }
            const ceremony = aw.ceremony_name || aw.award_name || 'Premiação';
            const artName = alb?.artist_name || 'Artista';
            const statusText = aw.is_winner
              ? pickLang('venceu o', 'won at', 'ganó en')
              : pickLang('foi indicado(a) ao', 'was nominated at', 'fue nominado(a) en');
            const awardContextLabel = isSuperfanAlbum
              ? pickLang('Superfã • Premiação', 'Superfan • Award', 'Superfan • Premiación')
              : aw.is_winner
                ? pickLang('Vencedor • Premiação', 'Winner • Award', 'Ganador • Premiación')
                : pickLang('Indicação • Premiação', 'Nomination • Award', 'Nominación • Premiación');
            items.push({
              id: `award_${aw.id}`,
              type: 'award',
              category: 'music',
              title: `${artName} ${statusText} ${ceremony}${aw.year ? ` (${aw.year})` : ''}`,
              body: pickLang(
                `Categoria: ${aw.category}${alb?.title ? ` ("${alb.title}")` : ''}.`,
                `Category: ${aw.category}${alb?.title ? ` ("${alb.title}")` : ''}.`,
                `Categoría: ${aw.category}${alb?.title ? ` ("${alb.title}")` : ''}.`
              ),
              createdAt: createdIso || new Date().toISOString(),
              route: alb?.id ? `/album/${alb.id}` : '/(tabs)',
              avatarUrl: alb?.artist_id ? artistPhotoMap.get(String(alb.artist_id)) : undefined,
              avatarShape: 'circle',
              artistNameForImage: artName,
              thumbnailUrl: alb?.cover_medium || alb?.cover_big || undefined,
              thumbnailAlbumTitle: alb?.title,
              thumbnailAlbumArtist: artName,
              contextLabel: awardContextLabel,
              dedupeKey: `award:${aw.album_id}:${normalizeNotifKeyPart(ceremony)}:${normalizeNotifKeyPart(aw.category)}:${aw.year || ''}`,
            });
          }
        }
      }
        } catch {
          // ignore
        }
      })()
    );

    // 5. Rankings e destaques da semana (foto do artista + capa do álbum destaque)
    if (ext.notifWeeklyDigest) {
      topLevelTasks.push(
        (async () => {
          try {
        const { data: topAlbums } = await supabase
          .from('albums')
          .select('id, title, artist_id, artist_name, cover_medium, cover_big, community_rating')
          .gt('total_reviews', 0)
          .order('community_rating', { ascending: false })
          .limit(1);

        const top = (topAlbums || [])[0] as any;
        if (top) {
          let artistImg: string | undefined;
          if (top.artist_id) {
            const { data: artRow } = await supabase
              .from('artists')
              .select('image_url')
              .eq('id', top.artist_id)
              .maybeSingle();
            if (artRow?.image_url) artistImg = String(artRow.image_url);
          }

          items.push({
            id: `weekly_digest_${top.id}`,
            type: 'weekly_digest',
            category: 'music',
            title: pickLang(
              'Destaque da Semana no Ranking',
              'Weekly Ranking Highlight',
              'Destacado de la Semana en el Ranking'
            ),
            body: pickLang(
              `"${top.title}" de ${top.artist_name} está em alta nos rankings da comunidade.`,
              `"${top.title}" by ${top.artist_name} is trending in the community rankings.`,
              `"${top.title}" de ${top.artist_name} está en tendencia en los rankings de la comunidad.`
            ),
            createdAt: new Date().toISOString(),
            route: '/(tabs)/rankings',
            avatarUrl: artistImg,
            avatarShape: 'circle',
            artistNameForImage: top.artist_name,
            thumbnailUrl: top.cover_medium || top.cover_big || undefined,
            thumbnailAlbumTitle: top.title,
            thumbnailAlbumArtist: top.artist_name,
            contextLabel: 'Ranking',
          });
        }
          } catch {
            // ignore
          }
        })()
      );
    }

    // 6. Notificações Exclusivas Musicpro (Amigos, Ídolos, Superfãs, Listas e Music Story)
    if (isProUser) {
      // 6a. Status VIP Musicpro (abre modal de confirmação de leitura)
      items.push({
        id: `pro_vip_active_${userId}`,
        type: 'pro_vip',
        category: 'system',
        title: pickLang(
          'Alertas VIP Musicpro ativos',
          'Musicpro VIP alerts active',
          'Alertas VIP Musicpro activas'
        ),
        body: pickLang(
          'Você recebe alertas prioritários sobre avaliações dos seus amigos, Music Stories, novas listas, prêmios dos seus Superfãs e álbuns em alta dos seus ídolos.',
          'You receive priority alerts for friends reviews, Music Stories, new lists, Superfan awards, and trending albums from your idols.',
          'Recibes alertas prioritarias de reseñas de amigos, Music Stories, nuevas listas, premios de Superfans y álbumes en tendencia de tus ídolos.'
        ),
        createdAt: profile?.pro_started_at || profile?.created_at || new Date().toISOString(),
        isDefault: true,
        contextLabel: 'Musicpro VIP',
        dedupeKey: `pro_vip:${userId}`,
      });

      topLevelTasks.push(
        (async () => {
          try {
            // Carrega amigos aceitos + ídolos seguidos e superfãs
            const [friendsRes, followedRes, superfanRes] = await Promise.all([
              supabase
                .from('friendships')
                .select('user_id, friend_id')
                .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
                .eq('status', 'accepted')
                .limit(50),
              supabase
                .from('user_followed_artists')
                .select('artist_id')
                .eq('user_id', userId)
                .limit(40),
              supabase
                .from('user_superfan_artists')
                .select('artist_id')
                .eq('user_id', userId)
                .limit(40),
            ]);

            const friendIds = Array.from(
              new Set(
                ((friendsRes.data || []) as any[])
                  .map((r) => (r.user_id === userId ? r.friend_id : r.user_id))
                  .filter(Boolean)
                  .map(String)
              )
            );
            const idolArtistIds = Array.from(
              new Set([
                ...((followedRes.data || []) as any[]).map((r) => String(r.artist_id || '')),
                ...((superfanRes.data || []) as any[]).map((r) => String(r.artist_id || '')),
              ].filter(Boolean))
            );
            const superfanIdSet = new Set<string>(
              ((superfanRes.data || []) as any[])
                .map((r) => String(r.artist_id || ''))
                .filter(Boolean)
            );

            // Busca perfis dos amigos para enriquecer alertas
            const friendProfileMap = new Map<
              string,
              { name: string; username: string; avatar?: string }
            >();
            if (friendIds.length > 0) {
              const { data: fProfiles } = await supabase
                .from('profiles')
                .select('id, full_name, username, avatar_url')
                .in('id', friendIds);
              for (const fp of (fProfiles || []) as any[]) {
                friendProfileMap.set(String(fp.id), {
                  name: fp.full_name || `@${fp.username}`,
                  username: fp.username || 'user',
                  avatar: fp.avatar_url || undefined,
                });
              }
            }

            const proSubTasks: Promise<void>[] = [];

            // 6b. Avaliações recentes de amigos (destacando álbuns de ídolos ou notas altas)
            if (friendIds.length > 0) {
              proSubTasks.push(
                (async () => {
                  const { data: friendPosts } = await supabase
                    .from('feed_posts')
                    .select(
                      'id, user_id, friend_name, friend_username, friend_avatar, album_id, album_title, artist_id, artist_name, album_cover, rating, comment, created_at'
                    )
                    .in('user_id', friendIds)
                    .eq('activity_type', 'review')
                    .order('created_at', { ascending: false })
                    .limit(10);

                  const idolSet = new Set(idolArtistIds);
                  for (const post of (friendPosts || []) as any[]) {
                    const isIdolAlbum = Boolean(
                      post.artist_id && idolSet.has(String(post.artist_id))
                    );
                    const ratingNum = Number(post.rating || 0);
                    if (!isIdolAlbum && ratingNum < 8) continue;

                    const fInfo = friendProfileMap.get(String(post.user_id));
                    const fName = fInfo?.name || post.friend_name || 'Amigo';
                    const isSuperfanAlbum = Boolean(
                      post.artist_id && superfanIdSet.has(String(post.artist_id))
                    );

                    items.push({
                      id: `pro_friend_review_${post.id}`,
                      type: 'friend_review',
                      category: 'social',
                      title: isSuperfanAlbum
                        ? pickLang(
                            `${fName} avaliou seu Superfã ${post.artist_name}`,
                            `${fName} reviewed your Superfan ${post.artist_name}`,
                            `${fName} calificó a tu Superfan ${post.artist_name}`
                          )
                        : pickLang(
                            `${fName} avaliou "${post.album_title}" (${ratingNum.toFixed(1)}★)`,
                            `${fName} rated "${post.album_title}" (${ratingNum.toFixed(1)}★)`,
                            `${fName} calificó "${post.album_title}" (${ratingNum.toFixed(1)}★)`
                          ),
                      body: post.comment
                        ? `"${String(post.comment).trim().slice(0, 90)}"`
                        : pickLang(
                            `Nota ${ratingNum.toFixed(1)}/10 para ${post.album_title} de ${post.artist_name}.`,
                            `Rated ${ratingNum.toFixed(1)}/10 for ${post.album_title} by ${post.artist_name}.`,
                            `Nota ${ratingNum.toFixed(1)}/10 para ${post.album_title} de ${post.artist_name}.`
                          ),
                      createdAt: post.created_at || new Date().toISOString(),
                      route: `/post/${post.id}`,
                      avatarUrl: fInfo?.avatar || post.friend_avatar || undefined,
                      avatarShape: 'circle',
                      thumbnailUrl: post.album_cover || undefined,
                      thumbnailAlbumTitle: post.album_title,
                      thumbnailAlbumArtist: post.artist_name,
                      contextLabel: isSuperfanAlbum
                        ? pickLang('Superfã • Amigo', 'Superfan • Friend', 'Superfan • Amigo')
                        : pickLang('Review de Amigo', 'Friend Review', 'Reseña de Amigo'),
                      dedupeKey: `friend_review:${post.id}`,
                    });
                  }
                })()
              );

              // 6c. Music Story ativo de amigos (o que os amigos estão ouvindo agora)
              proSubTasks.push(
                (async () => {
                  const nowIso = new Date().toISOString();
                  const { data: activeStories } = await supabase
                    .from('user_listening_stories')
                    .select('id, user_id, track_title, artist_name, album_cover, source_app, updated_at')
                    .in('user_id', friendIds)
                    .gt('expires_at', nowIso)
                    .order('updated_at', { ascending: false })
                    .limit(5);

                  for (const st of (activeStories || []) as any[]) {
                    const fInfo = friendProfileMap.get(String(st.user_id));
                    if (!fInfo) continue;
                    items.push({
                      id: `pro_friend_story_${st.id}`,
                      type: 'friend_listening',
                      category: 'social',
                      title: pickLang(
                        `${fInfo.name} está ouvindo agora`,
                        `${fInfo.name} is listening now`,
                        `${fInfo.name} está escuchando ahora`
                      ),
                      body: `${st.track_title} • ${st.artist_name} (${st.source_app || 'Streaming'})`,
                      createdAt: st.updated_at || nowIso,
                      route: '/(tabs)',
                      avatarUrl: fInfo.avatar,
                      avatarShape: 'circle',
                      thumbnailUrl: st.album_cover || undefined,
                      thumbnailAlbumTitle: st.track_title,
                      thumbnailAlbumArtist: st.artist_name,
                      contextLabel: 'Music Story',
                      dedupeKey: `friend_listening:${st.user_id}:${normalizeNotifKeyPart(st.track_title)}`,
                    });
                  }
                })()
              );

              // 6d. Novas listas criadas pelos amigos
              if (ext.notifFollowedLists) {
                proSubTasks.push(
                  (async () => {
                    const { data: friendLists } = await supabase
                      .from('user_lists')
                      .select('id, user_id, title, description, items_count, created_at')
                      .in('user_id', friendIds)
                      .eq('is_default', false)
                      .order('created_at', { ascending: false })
                      .limit(5);

                    for (const lst of (friendLists || []) as any[]) {
                      const fInfo = friendProfileMap.get(String(lst.user_id));
                      if (!fInfo) continue;
                      items.push({
                        id: `pro_friend_list_${lst.id}`,
                        type: 'followed_list',
                        category: 'social',
                        title: pickLang(
                          `${fInfo.name} criou a lista "${lst.title}"`,
                          `${fInfo.name} created the list "${lst.title}"`,
                          `${fInfo.name} creó la lista "${lst.title}"`
                        ),
                        body: lst.description
                          ? String(lst.description).trim().slice(0, 90)
                          : pickLang(
                              `Confira os ${lst.items_count || 0} álbuns selecionados nessa lista.`,
                              `Check out the ${lst.items_count || 0} albums in this list.`,
                              `Mira los ${lst.items_count || 0} álbumes en esta lista.`
                            ),
                        createdAt: lst.created_at || new Date().toISOString(),
                        route: `/list/${lst.id}`,
                        avatarUrl: fInfo.avatar,
                        avatarShape: 'circle',
                        contextLabel: pickLang('Lista de Amigo', 'Friend List', 'Lista de Amigo'),
                        dedupeKey: `followed_list:${lst.id}`,
                      });
                    }
                  })()
                );
              }
            }

            // 6e. Álbuns em alta dos seus Ídolos e Superfãs na comunidade
            if (idolArtistIds.length > 0) {
              proSubTasks.push(
                (async () => {
                  const { data: hotIdolAlbums } = await supabase
                    .from('albums')
                    .select('id, title, artist_id, artist_name, cover_medium, cover_big, community_rating, total_reviews, updated_at')
                    .in('artist_id', idolArtistIds)
                    .gte('total_reviews', 2)
                    .gte('community_rating', 8)
                    .order('community_rating', { ascending: false })
                    .limit(5);

                  for (const alb of (hotIdolAlbums || []) as any[]) {
                    const isSf = superfanIdSet.has(String(alb.artist_id));
                    items.push({
                      id: `pro_idol_trending_${alb.id}`,
                      type: 'idol_trending',
                      category: 'music',
                      title: isSf
                        ? pickLang(
                            `Seu Superfã ${alb.artist_name} está em alta!`,
                            `Your Superfan ${alb.artist_name} is trending!`,
                            `¡Tu Superfan ${alb.artist_name} está en tendencia!`
                          )
                        : pickLang(
                            `${alb.artist_name} em destaque na comunidade`,
                            `${alb.artist_name} trending in the community`,
                            `${alb.artist_name} destacado en la comunidad`
                          ),
                      body: pickLang(
                        `"${alb.title}" alcançou média ${Number(alb.community_rating).toFixed(1)}★ com ${alb.total_reviews} avaliações.`,
                        `"${alb.title}" reached ${Number(alb.community_rating).toFixed(1)}★ across ${alb.total_reviews} reviews.`,
                        `"${alb.title}" alcanzó ${Number(alb.community_rating).toFixed(1)}★ con ${alb.total_reviews} reseñas.`
                      ),
                      createdAt: alb.updated_at || new Date().toISOString(),
                      route: `/album/${alb.id}`,
                      avatarShape: 'circle',
                      artistNameForImage: alb.artist_name,
                      thumbnailUrl: alb.cover_medium || alb.cover_big || undefined,
                      thumbnailAlbumTitle: alb.title,
                      thumbnailAlbumArtist: alb.artist_name,
                      contextLabel: isSf
                        ? pickLang('Superfã em Alta', 'Trending Superfan', 'Superfan en Tendencia')
                        : pickLang('Ídolo em Alta', 'Trending Idol', 'Ídolo en Tendencia'),
                      dedupeKey: `idol_trending:${alb.id}`,
                    });
                  }
                })()
              );
            }

            await Promise.all(proSubTasks);
          } catch {
            // ignore
          }
        })()
      );
    }

    await Promise.all(topLevelTasks);
  }

  // Ordena por data decrescente, remove duplicadas e aplica estado lido/não lido
  items.sort((a, b) => {
    const tA = new Date(a.createdAt).getTime() || 0;
    const tB = new Date(b.createdAt).getTime() || 0;
    return tB - tA;
  });

  const uniqueItems = deduplicateNotifications(items);

  const result = uniqueItems
    .filter((item) => !dismissedIds.has(item.id))
    .map((item) => ({
      ...item,
      read: readIds.has(item.id),
    }));

  notificationsCache.set(userId, { items: result, fetchedAt: Date.now() });
  return result;
  })();

  inflightNotifications.set(userId, task);
  try {
    return await task;
  } finally {
    inflightNotifications.delete(userId);
  }
}

export async function getUnreadNotificationsCount(
  userId: string,
  profile?: Partial<UserProfileData> | null
): Promise<number> {
  if (!userId) return 0;
  const all = await fetchUserNotifications(userId, profile);
  return all.filter((n) => !n.read).length;
}
