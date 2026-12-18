import { supabase } from './supabase';
import { syncBlockedUserInSettings } from './settings.service';
import { formatSocialDate } from '@/utils/date';
import { getSuperfanArtistIdsFromSupabase } from './catalog.service';
import {
  type MyReviewRecord,
  type FavoriteAlbumRecord,
  type CatalogArtist,
  type UserListRecord,
  notifyCatalogUpdated,
} from './musicBrainz.service';

export interface FriendProfileRecord {
  id: string;
  name: string;
  username: string;
  avatar: string;
  reviewsCount: number;
}

export interface SocialLinks {
  instagram?: string;
  tiktok?: string;
  twitter?: string;
  lastfm?: string;
  youtube?: string;
  threads?: string;
  discord?: string;
  website?: string;
  [key: string]: string | undefined;
}

export interface UserProfileData {
  id: string;
  username: string;
  full_name: string;
  email: string;
  phone?: string;
  bio: string;
  avatar_url: string;
  banner_url: string;
  profile_visibility: 'public' | 'private';
  email_notif: boolean;
  community_notif: boolean;
  releases_notif: boolean;
  is_linked_google: boolean;
  is_linked_apple: boolean;
  auth_provider: string;
  theme_preference: string;
  socials: SocialLinks;
  is_pro?: boolean;
  pro_plan?: string | null;
  pro_started_at?: string | null;
  pro_expires_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export function isProfileProActive(profile?: Partial<UserProfileData> | null): boolean {
  if (!profile?.is_pro) return false;
  if (!profile.pro_expires_at) return true;
  const expiresMs = new Date(profile.pro_expires_at).getTime();
  return !Number.isFinite(expiresMs) || expiresMs > Date.now();
}

export async function updateUserProStatus(
  userId: string,
  isPro: boolean,
  plan: string = isPro ? 'musicpro' : 'free'
): Promise<boolean> {
  if (!userId) return false;
  try {
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('profiles')
      .update({
        is_pro: isPro,
        pro_plan: plan,
        pro_started_at: isPro ? nowIso : null,
        pro_expires_at: null,
        updated_at: nowIso,
      })
      .eq('id', userId);
    return !error;
  } catch {
    return false;
  }
}

export interface ProfileStats {
  reviews: number;
  favorites: number;
  avgRating: number;
  friends: number;
  idols: number;
  lists: number;
}

export interface UnifiedProfileViewData {
  id?: string;
  name: string;
  username: string;
  email: string;
  phone?: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  profileVisibility: 'public' | 'private';
  emailNotif: boolean;
  communityNotif: boolean;
  releasesNotif: boolean;
  isLinkedGoogle: boolean;
  isLinkedApple: boolean;
  isPro?: boolean;
  socials: SocialLinks;
  stats: ProfileStats;
}

// Converte o registro da tabela profiles do Supabase para o formato consumido pelas telas
export function mapSupabaseProfileToView(
  profile: Partial<UserProfileData>,
  stats?: Partial<ProfileStats>
): UnifiedProfileViewData {
  return {
    id: profile.id,
    name: profile.full_name || 'Melômano',
    username: profile.username || 'user',
    email: profile.email || '',
    phone: profile.phone || '',
    bio:
      profile.bio ||
      'Entusiasta de álbuns conceituais, vinil e descobertas musicais na comunidade Musicpostr.',
    avatarUrl:
      profile.avatar_url ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500',
    bannerUrl:
      profile.banner_url ||
      'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=65&w=600&auto=format&fit=crop',
    profileVisibility: profile.profile_visibility || 'public',
    emailNotif: profile.email_notif ?? true,
    communityNotif: profile.community_notif ?? true,
    releasesNotif: profile.releases_notif ?? false,
    isLinkedGoogle: profile.is_linked_google ?? false,
    isLinkedApple: profile.is_linked_apple ?? false,
    isPro: isProfileProActive(profile),
    socials: profile.socials || {},
    stats: {
      reviews: stats?.reviews ?? 0,
      favorites: stats?.favorites ?? 0,
      avgRating: stats?.avgRating ?? 0.0,
      friends: stats?.friends ?? 0,
      idols: stats?.idols ?? 0,
      lists: stats?.lists ?? 0,
    },
  };
}

/**
 * Busca o perfil do usuário pelo seu ID no Supabase
 */
export async function getProfileById(userId: string): Promise<UserProfileData | null> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    return data;
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar perfil por ID:', error);
    return null;
  }
}

/**
 * Busca o perfil do usuário pelo seu username no Supabase
 */
export async function getProfileByUsername(username: string): Promise<UserProfileData | null> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .ilike('username', username)
      .maybeSingle();

    if (error) throw error;
    return data;
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar perfil por username:', error);
    return null;
  }
}

let isProfileStatsViewMissing = false;

async function getProfileStatsFallback(
  identifier: { userId?: string; username?: string }
): Promise<ProfileStats> {
  const emptyStats: ProfileStats = {
    reviews: 0,
    favorites: 0,
    avgRating: 0.0,
    friends: 0,
    idols: 0,
    lists: 0,
  };

  let targetUserId = identifier.userId;
  if (!targetUserId && identifier.username) {
    const profile = await getProfileByUsername(identifier.username);
    targetUserId = profile?.id;
  }

  if (!targetUserId) {
    return emptyStats;
  }

  const [reviewsRes, favoritesRes, idolsRes, listsRes, friendsRes] = await Promise.all([
    supabase.from('album_reviews').select('rating').eq('user_id', targetUserId),
    supabase
      .from('user_favorite_albums')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', targetUserId),
    supabase
      .from('user_followed_artists')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', targetUserId),
    supabase
      .from('user_lists')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', targetUserId),
    supabase
      .from('friendships')
      .select('*', { count: 'exact', head: true })
      .or(`user_id.eq.${targetUserId},friend_id.eq.${targetUserId}`)
      .eq('status', 'accepted'),
  ]);

  const ratings =
    !reviewsRes.error && Array.isArray(reviewsRes.data)
      ? reviewsRes.data
          .map((row) => Number(row.rating))
          .filter((val) => Number.isFinite(val))
      : [];

  const reviewsCount = ratings.length;
  const avgRating =
    reviewsCount > 0
      ? Number((ratings.reduce((sum, r) => sum + r, 0) / reviewsCount).toFixed(1))
      : 0.0;

  return {
    reviews: reviewsCount,
    avgRating,
    favorites: !favoritesRes.error ? favoritesRes.count ?? 0 : 0,
    idols: !idolsRes.error ? idolsRes.count ?? 0 : 0,
    lists: !listsRes.error ? listsRes.count ?? 0 : 0,
    friends: !friendsRes.error ? friendsRes.count ?? 0 : 0,
  };
}

/**
 * Busca as estatísticas consolidadas do usuário através da view v_profile_stats
 */
export async function getProfileStats(identifier: { userId?: string; username?: string }): Promise<ProfileStats> {
  if (!identifier.userId && !identifier.username) {
    return { reviews: 0, favorites: 0, avgRating: 0.0, friends: 0, idols: 0, lists: 0 };
  }

  if (isProfileStatsViewMissing) {
    return getProfileStatsFallback(identifier);
  }

  try {
    let query = supabase.from('v_profile_stats').select('*');
    if (identifier.userId) {
      query = query.eq('user_id', identifier.userId);
    } else if (identifier.username) {
      query = query.ilike('username', identifier.username);
    }

    const { data, error } = await query.maybeSingle();
    if (error) {
      if (error.code === 'PGRST205') {
        isProfileStatsViewMissing = true;
        return getProfileStatsFallback(identifier);
      }
      throw error;
    }

    if (data) {
      return {
        reviews: Number(data.reviews_count || 0),
        favorites: Number(data.favorites_count || 0),
        avgRating: Number(data.avg_rating || 0.0),
        friends: Number(data.friends_count || 0),
        idols: Number(data.idols_count || 0),
        lists: Number(data.lists_count || 0),
      };
    }
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar v_profile_stats:', error);
  }

  return { reviews: 0, favorites: 0, avgRating: 0.0, friends: 0, idols: 0, lists: 0 };
}

/**
 * Atualiza os campos do perfil na tabela `profiles`
 */
export async function updateProfile(
  userId: string,
  updates: Partial<UserProfileData>
): Promise<{ success: boolean; data?: UserProfileData; error?: any }> {
  try {
    const payload = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;

    // Sincroniza nome, username e avatar nas publicações da timeline e avaliações
    const hasIdentityUpdate =
      updates.full_name !== undefined ||
      updates.username !== undefined ||
      updates.avatar_url !== undefined;

    if (hasIdentityUpdate && data) {
      const feedIdentityUpdates: Record<string, string> = {};
      const reviewIdentityUpdates: Record<string, string> = {};

      if (data.full_name !== undefined) {
        feedIdentityUpdates.friend_name = data.full_name || data.username || 'Usuário';
        reviewIdentityUpdates.user_display_name = data.full_name || data.username || 'Usuário';
      }
      if (data.username !== undefined) {
        feedIdentityUpdates.friend_username = data.username || 'user';
        reviewIdentityUpdates.username = data.username || 'user';
      }
      if (data.avatar_url !== undefined) {
        feedIdentityUpdates.friend_avatar = data.avatar_url || '';
        reviewIdentityUpdates.user_avatar = data.avatar_url || '';
      }

      await Promise.all([
        supabase.from('feed_posts').update(feedIdentityUpdates).eq('user_id', userId),
        supabase.from('album_reviews').update(reviewIdentityUpdates).eq('user_id', userId),
      ]);
      notifyCatalogUpdated();
    }

    return { success: true, data };
  } catch (error: any) {
    console.warn('[ProfileService] Erro ao atualizar perfil:', error);
    return { success: false, error };
  }
}

/**
 * Busca as avaliações (reviews) feitas pelo usuário
 */
export async function getUserReviews(identifier: { userId?: string; username?: string }): Promise<MyReviewRecord[]> {
  try {
    let query = supabase
      .from('album_reviews')
      .select(`
        *,
        album:albums(
          id,
          title,
          artist_name,
          cover_xl,
          cover_big,
          cover_medium,
          release_date,
          genre_name
        )
      `)
      .order('created_at', { ascending: false });

    if (identifier.userId) {
      query = query.eq('user_id', identifier.userId);
    } else if (identifier.username) {
      query = query.ilike('username', identifier.username);
    }

    const { data, error } = await query;
    if (error) throw error;

    if (data && data.length > 0) {
      return data.map((item: any) => ({
        id: item.id,
        albumId: item.album_id,
        albumTitle: item.album?.title || 'Álbum',
        artistName: item.album?.artist_name || 'Artista',
        coverUrl: item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '',
        rating: Number(item.rating),
        comment: item.comment,
        favoriteTrack: item.favorite_track || undefined,
        date: formatSocialDate(item.created_at, { isEdited: Boolean(item.is_edited) }),
        isEdited: Boolean(item.is_edited),
        likesCount: Number(item.likes_count || 0),
        commentsCount: Number(item.comments_count || 0),
      }));
    }
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar reviews do Supabase:', error);
  }

  return [];
}

/**
 * Busca os álbuns favoritos do usuário
 */
export async function getUserFavoriteAlbums(identifier: { userId?: string; username?: string }): Promise<FavoriteAlbumRecord[]> {
  try {
    let targetUserId = identifier.userId;
    if (!targetUserId && identifier.username) {
      const profile = await getProfileByUsername(identifier.username);
      targetUserId = profile?.id;
    }
    if (!targetUserId) return [];

    const { data, error } = await supabase
      .from('user_favorite_albums')
      .select(`
        id,
        album_id,
        created_at,
        album:albums(
          id,
          title,
          artist_name,
          cover_xl,
          cover_big,
          cover_medium,
          release_date,
          genre_name,
          community_rating
        )
      `)
      .eq('user_id', targetUserId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    if (data && data.length > 0) {
      return data.map((item: any) => ({
        id: item.album?.id || item.album_id,
        title: item.album?.title || 'Álbum',
        artist: item.album?.artist_name || 'Artista',
        cover: item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '',
        rating: Number(item.album?.community_rating || 0),
      }));
    }
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar favoritos do Supabase:', error);
  }

  return [];
}

/**
 * Busca os artistas seguidos (Ídolos) pelo usuário
 */
export async function getUserFollowedArtists(identifier: { userId?: string; username?: string }): Promise<CatalogArtist[]> {
  try {
    let targetUserId = identifier.userId;
    if (!targetUserId && identifier.username) {
      const profile = await getProfileByUsername(identifier.username);
      targetUserId = profile?.id;
    }
    if (!targetUserId) return [];

    const [followedRes, superfanIds] = await Promise.all([
      supabase
        .from('user_followed_artists')
        .select(`
          id,
          artist_id,
          created_at,
          artist:artists(
            id,
            name,
            image_url,
            genre,
            country,
            nb_fans
          )
        `)
        .eq('user_id', targetUserId)
        .order('created_at', { ascending: false }),
      getSuperfanArtistIdsFromSupabase(targetUserId),
    ]);

    const { data, error } = followedRes;
    if (error) throw error;

    const superfanSet = new Set<string>(superfanIds);

    if (data && data.length > 0) {
      return data.map((item: any) => {
        const artistId = String(item.artist?.id || item.artist_id);
        return {
          id: artistId,
          name: item.artist?.name || 'Artista',
          imageUrl: item.artist?.image_url || '',
          genre: item.artist?.genre || 'Artista Oficial',
          country: item.artist?.country || '',
          nbFans: item.artist?.nb_fans || 0,
          isSuperfan: superfanSet.has(artistId),
        };
      });
    }
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar ídolos do Supabase:', error);
  }

  return [];
}

/**
 * Busca as listas criadas pelo usuário
 */
export async function getUserListsFromSupabase(identifier: { userId?: string; username?: string }): Promise<UserListRecord[]> {
  try {
    let targetUserId = identifier.userId;
    if (!targetUserId && identifier.username) {
      const profile = await getProfileByUsername(identifier.username);
      targetUserId = profile?.id;
    }
    if (!targetUserId) return [];

    const { data, error } = await supabase
      .from('user_lists')
      .select('*')
      .eq('user_id', targetUserId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    if (data && data.length > 0) {
      const listIds = data.map((item: any) => String(item.id));
      const { data: itemsData } = await supabase
        .from('user_list_items')
        .select(`
          list_id,
          album_id,
          album_title,
          album_cover,
          position,
          added_at,
          album:albums(
            id,
            title,
            artist_name,
            cover_medium,
            cover_big,
            cover_xl
          )
        `)
        .in('list_id', listIds)
        .order('position', { ascending: true })
        .order('added_at', { ascending: true });

      const albumsByList = new Map<
        string,
        { id: string; title: string; artist?: string; cover: string }[]
      >();
      const countsByList = new Map<string, number>();

      if (Array.isArray(itemsData)) {
        for (const row of itemsData as any[]) {
          const lid = String(row.list_id);
          countsByList.set(lid, (countsByList.get(lid) || 0) + 1);
          const current = albumsByList.get(lid) || [];
          if (current.length < 4) {
            const albumObj = Array.isArray(row.album) ? row.album[0] : row.album;
            current.push({
              id: String(albumObj?.id || row.album_id || ''),
              title: albumObj?.title || row.album_title || 'Álbum',
              artist: albumObj?.artist_name || undefined,
              cover:
                albumObj?.cover_big ||
                albumObj?.cover_medium ||
                albumObj?.cover_xl ||
                row.album_cover ||
                '',
            });
            albumsByList.set(lid, current);
          }
        }
      }

      return data.map((item: any) => {
        const lid = String(item.id);
        const listAlbums = albumsByList.get(lid) || [];
        const realCount = countsByList.get(lid);
        return {
          id: lid,
          title: item.title || item.name || 'Lista',
          count: typeof realCount === 'number' ? realCount : item.items_count || 0,
          description: item.description || '',
          createdAt: item.created_label || formatSocialDate(item.created_at),
          isDefault: item.is_default || false,
          albums: listAlbums,
        };
      });
    }
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar listas do Supabase:', error);
  }

  return [];
}

/**
 * Busca a rede de amigos aceitos do usuário no Supabase
 */
export async function getUserFriends(identifier: { userId?: string; username?: string }): Promise<FriendProfileRecord[]> {
  try {
    let targetUserId = identifier.userId;
    if (!targetUserId && identifier.username) {
      const profile = await getProfileByUsername(identifier.username);
      targetUserId = profile?.id;
    }
    if (!targetUserId) return [];

    const { data, error } = await supabase
      .from('friendships')
      .select('user_id, friend_id')
      .or(`user_id.eq.${targetUserId},friend_id.eq.${targetUserId}`)
      .eq('status', 'accepted');

    if (error) throw error;

    const friendIds = Array.from(
      new Set(
        (data || [])
          .map((row: any) =>
            row.user_id === targetUserId ? row.friend_id : row.user_id
          )
          .filter(Boolean)
      )
    );

    if (friendIds.length === 0) return [];

    const [profilesRes, reviewsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .in('id', friendIds),
      supabase
        .from('album_reviews')
        .select('user_id')
        .in('user_id', friendIds),
    ]);

    if (profilesRes.error) throw profilesRes.error;

    const reviewsCountByUserId = new Map<string, number>();
    if (!reviewsRes.error && Array.isArray(reviewsRes.data)) {
      for (const row of reviewsRes.data as { user_id?: string }[]) {
        if (!row.user_id) continue;
        const uid = String(row.user_id);
        reviewsCountByUserId.set(uid, (reviewsCountByUserId.get(uid) || 0) + 1);
      }
    }

    const profilesData = profilesRes.data;
    if (profilesData && profilesData.length > 0) {
      return profilesData.map((p: any) => ({
        id: p.id,
        name: p.full_name || p.username || 'Usuário',
        username: p.username || 'user',
        avatar:
          p.avatar_url ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500',
        reviewsCount: reviewsCountByUserId.get(String(p.id)) || 0,
      }));
    }
  } catch (error) {
    console.warn('[ProfileService] Erro ao buscar amigos do Supabase:', error);
  }

  return [];
}

/**
 * Exclui uma avaliação feita pelo usuário no Supabase e remove da timeline (feed_posts)
 */
export async function deleteReviewFromSupabase(reviewId: string, userId?: string): Promise<boolean> {
  try {
    const { data: reviewRow } = await supabase
      .from('album_reviews')
      .select('album_id, user_id')
      .eq('id', reviewId)
      .maybeSingle();

    let feedQuery = supabase.from('feed_posts').delete().eq('review_id', reviewId);
    if (userId) {
      feedQuery = feedQuery.eq('user_id', userId);
    }
    await feedQuery;

    // Fallback para posts antigos na timeline sem review_id vinculado
    const effectiveUserId = userId || reviewRow?.user_id;
    if (effectiveUserId && reviewRow?.album_id) {
      await supabase
        .from('feed_posts')
        .delete()
        .eq('user_id', effectiveUserId)
        .eq('album_id', reviewRow.album_id)
        .eq('activity_type', 'review');
    }

    let query = supabase.from('album_reviews').delete().eq('id', reviewId);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) throw error;

    // Recalcula a nota da comunidade após excluir a avaliação
    if (reviewRow?.album_id) {
      const { data: remaining } = await supabase
        .from('album_reviews')
        .select('rating')
        .eq('album_id', reviewRow.album_id);

      const ratings = Array.isArray(remaining)
        ? remaining
            .map((r: any) => Number(r.rating))
            .filter((v) => Number.isFinite(v) && v > 0)
        : [];

      const totalReviews = ratings.length;
      const communityRating =
        totalReviews > 0
          ? Number((ratings.reduce((acc, r) => acc + r, 0) / totalReviews).toFixed(1))
          : 0;

      await supabase
        .from('albums')
        .update({
          total_reviews: totalReviews,
          community_rating: communityRating,
        })
        .eq('id', reviewRow.album_id);
    }

    notifyCatalogUpdated();
    return true;
  } catch (error) {
    console.warn('[ProfileService] Erro ao excluir review do Supabase:', error);
    return false;
  }
}

export type UserRelationshipStatus =
  | 'none'
  | 'friends'
  | 'pending_sent'
  | 'pending_received'
  | 'blocked_by_me'
  | 'blocked_by_them';

export interface FriendRequestRecord {
  id: string;
  requesterId: string;
  name: string;
  username: string;
  avatar: string;
  createdAt?: string;
}

/**
 * Consulta o estado de relacionamento entre dois usuários (amizade, solicitação ou bloqueio)
 */
export async function getRelationshipStatus(
  currentUserId: string,
  targetUserId: string
): Promise<UserRelationshipStatus> {
  if (!currentUserId || !targetUserId || currentUserId === targetUserId) {
    return 'none';
  }
  try {
    const { data, error } = await supabase
      .from('friendships')
      .select('user_id, friend_id, status')
      .or(
        `and(user_id.eq.${currentUserId},friend_id.eq.${targetUserId}),and(user_id.eq.${targetUserId},friend_id.eq.${currentUserId})`
      );

    if (error || !Array.isArray(data) || data.length === 0) {
      return 'none';
    }

    const myRow = data.find((r: any) => r.user_id === currentUserId);
    const theirRow = data.find((r: any) => r.user_id === targetUserId);

    if (myRow?.status === 'blocked') return 'blocked_by_me';
    if (theirRow?.status === 'blocked') return 'blocked_by_them';
    if (myRow?.status === 'accepted' || theirRow?.status === 'accepted') {
      return 'friends';
    }
    if (myRow?.status === 'pending') return 'pending_sent';
    if (theirRow?.status === 'pending') return 'pending_received';
    return 'none';
  } catch (err) {
    console.warn('[ProfileService] Erro ao consultar relacionamento:', err);
    return 'none';
  }
}

/**
 * Lista solicitações de amizade pendentes recebidas pelo usuário
 */
export async function getPendingFriendRequests(
  currentUserId: string
): Promise<FriendRequestRecord[]> {
  if (!currentUserId) return [];
  try {
    const { data, error } = await supabase
      .from('friendships')
      .select('id, user_id, created_at')
      .eq('friend_id', currentUserId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data) || data.length === 0) return [];

    const requesterIds = Array.from(
      new Set(data.map((r: any) => r.user_id).filter(Boolean))
    );
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', requesterIds);

    const profileById = new Map<string, any>();
    for (const p of profilesData || []) {
      profileById.set(p.id, p);
    }

    return data.map((row: any) => {
      const p = profileById.get(row.user_id);
      return {
        id: String(row.id),
        requesterId: String(row.user_id),
        name: p?.full_name || p?.username || 'Usuário',
        username: p?.username || 'user',
        avatar:
          p?.avatar_url ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500',
        createdAt: row.created_at,
      };
    });
  } catch (err) {
    console.warn('[ProfileService] Erro ao buscar solicitações pendentes:', err);
    return [];
  }
}

/**
 * Envia solicitação de amizade (ou aceita automaticamente se já houver solicitação recebida)
 */
export async function sendFriendRequest(
  currentUserId: string,
  targetUserId: string
): Promise<{ ok: boolean; status: UserRelationshipStatus; error?: string }> {
  if (!currentUserId || !targetUserId || currentUserId === targetUserId) {
    return { ok: false, status: 'none', error: 'Usuário inválido.' };
  }
  try {
    const current = await getRelationshipStatus(currentUserId, targetUserId);
    if (current === 'blocked_by_me' || current === 'blocked_by_them') {
      return { ok: false, status: current, error: 'Não é possível adicionar este usuário.' };
    }
    if (current === 'friends') {
      return { ok: true, status: 'friends' };
    }
    if (current === 'pending_received') {
      const accepted = await acceptFriendRequest(currentUserId, targetUserId);
      return {
        ok: accepted,
        status: accepted ? 'friends' : 'pending_received',
      };
    }

    const { error } = await supabase.from('friendships').upsert(
      {
        user_id: currentUserId,
        friend_id: targetUserId,
        status: 'pending',
      },
      { onConflict: 'user_id,friend_id' }
    );
    if (error) throw error;

    notifyCatalogUpdated();
    return { ok: true, status: 'pending_sent' };
  } catch (err: any) {
    console.warn('[ProfileService] Erro ao enviar solicitação de amizade:', err);
    return { ok: false, status: 'none', error: err?.message };
  }
}

/**
 * Aceita uma solicitação de amizade recebida
 */
export async function acceptFriendRequest(
  currentUserId: string,
  requesterId: string
): Promise<boolean> {
  if (!currentUserId || !requesterId) return false;
  try {
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('user_id', requesterId)
      .eq('friend_id', currentUserId)
      .eq('status', 'pending');

    if (error) throw error;

    notifyCatalogUpdated();
    return true;
  } catch (err) {
    console.warn('[ProfileService] Erro ao aceitar amizade:', err);
    return false;
  }
}

/**
 * Remove amizade existente ou cancela/recusa solicitação pendente
 */
export async function removeOrCancelFriendship(
  currentUserId: string,
  targetUserId: string
): Promise<boolean> {
  if (!currentUserId || !targetUserId) return false;
  try {
    const [res1, res2] = await Promise.all([
      supabase
        .from('friendships')
        .delete()
        .eq('user_id', currentUserId)
        .eq('friend_id', targetUserId),
      supabase
        .from('friendships')
        .delete()
        .eq('user_id', targetUserId)
        .eq('friend_id', currentUserId)
        .in('status', ['pending', 'accepted']),
    ]);

    if (res1.error && res2.error) {
      throw res1.error;
    }

    notifyCatalogUpdated();
    return true;
  } catch (err) {
    console.warn('[ProfileService] Erro ao remover/cancelar amizade:', err);
    return false;
  }
}

/**
 * Lista usuários bloqueados pelo usuário atual no Supabase
 */
export async function getBlockedUsersFromSupabase(
  currentUserId: string
): Promise<{ id: string; username: string; name: string; avatar: string }[]> {
  if (!currentUserId) return [];
  try {
    const { data, error } = await supabase
      .from('friendships')
      .select('friend_id')
      .eq('user_id', currentUserId)
      .eq('status', 'blocked');

    if (error || !Array.isArray(data) || data.length === 0) return [];

    const blockedIds = Array.from(
      new Set(data.map((r: any) => r.friend_id).filter(Boolean))
    );
    if (blockedIds.length === 0) return [];

    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', blockedIds);

    return (profilesData || []).map((p: any) => ({
      id: String(p.id),
      username: p.username || 'user',
      name: p.full_name || p.username || 'Usuário',
      avatar:
        p.avatar_url ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500',
    }));
  } catch (err) {
    console.warn('[ProfileService] Erro ao listar usuários bloqueados:', err);
    return [];
  }
}

/**
 * Bloqueia um usuário (desfaz amizade se existir, sincroniza com Configurações e oculta da timeline/comunidades)
 */
export async function blockUser(
  currentUserId: string,
  targetUserId: string,
  targetUsername?: string
): Promise<boolean> {
  if (!currentUserId || !targetUserId || currentUserId === targetUserId) {
    return false;
  }
  try {
    // Remove eventual amizade recebida do outro usuário
    await supabase
      .from('friendships')
      .delete()
      .eq('user_id', targetUserId)
      .eq('friend_id', currentUserId)
      .in('status', ['pending', 'accepted']);

    const { error } = await supabase.from('friendships').upsert(
      {
        user_id: currentUserId,
        friend_id: targetUserId,
        status: 'blocked',
      },
      { onConflict: 'user_id,friend_id' }
    );

    if (error) throw error;

    let resolvedUsername = targetUsername;
    if (!resolvedUsername) {
      const targetProfile = await getProfileById(targetUserId);
      resolvedUsername = targetProfile?.username;
    }
    if (resolvedUsername) {
      await syncBlockedUserInSettings(currentUserId, resolvedUsername, true);
    }

    notifyCatalogUpdated();
    return true;
  } catch (err) {
    console.warn('[ProfileService] Erro ao bloquear usuário:', err);
    return false;
  }
}

/**
 * Desbloqueia um usuário previamente bloqueado pelo usuário atual e sincroniza com Configurações
 */
export async function unblockUser(
  currentUserId: string,
  targetUserId: string,
  targetUsername?: string
): Promise<boolean> {
  if (!currentUserId || !targetUserId) return false;
  try {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('user_id', currentUserId)
      .eq('friend_id', targetUserId)
      .eq('status', 'blocked');

    if (error) throw error;

    let resolvedUsername = targetUsername;
    if (!resolvedUsername) {
      const targetProfile = await getProfileById(targetUserId);
      resolvedUsername = targetProfile?.username;
    }
    if (resolvedUsername) {
      await syncBlockedUserInSettings(currentUserId, resolvedUsername, false);
    }

    notifyCatalogUpdated();
    return true;
  } catch (err) {
    console.warn('[ProfileService] Erro ao desbloquear usuário:', err);
    return false;
  }
}

export interface UserSearchResult {
  id: string;
  username: string;
  name: string;
  avatar: string;
  bio?: string;
}

/**
 * Busca usuários na tabela `profiles` pelo @username ou nome (para menções @ e aba de buscas)
 */
export async function searchUsersByUsername(
  rawQuery: string,
  limit = 10
): Promise<UserSearchResult[]> {
  const clean = rawQuery.trim().replace(/^@+/, '');
  try {
    let query = supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url, bio')
      .limit(limit);

    if (clean) {
      query = query.or(`username.ilike.%${clean}%,full_name.ilike.%${clean}%`);
    } else {
      query = query.order('created_at', { ascending: false });
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];

    return data
      .filter((p: any) => Boolean(p?.username))
      .map((p: any) => ({
        id: String(p.id),
        username: String(p.username),
        name: p.full_name || p.username || 'Usuário',
        avatar:
          p.avatar_url ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500',
        bio: p.bio || undefined,
      }));
  } catch (err) {
    console.warn('[ProfileService] Erro ao buscar usuários:', err);
    return [];
  }
}

/**
 * Registra uma denúncia contra um perfil na tabela `user_reports`
 */
export async function reportUser(
  reporterId: string,
  reportedUserId: string,
  reason: string,
  details?: string
): Promise<boolean> {
  if (!reporterId || !reportedUserId || reporterId === reportedUserId) {
    return false;
  }
  try {
    const { error } = await supabase.from('user_reports').insert({
      reporter_id: reporterId,
      reported_user_id: reportedUserId,
      reason,
      details: details?.trim() || null,
    });
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[ProfileService] Erro ao denunciar usuário:', err);
    return false;
  }
}
