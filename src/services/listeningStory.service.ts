import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { supabase } from './supabase';
import { getUserFriends } from './profile.service';
import { optimizeCoverUrl } from './coverArt.service';
import { AppEvents } from './storage';

export const LISTENING_STORIES_UPDATED_EVENT = 'musicpostr:listening-stories-updated';

export interface ListeningStoryItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  isPro?: boolean;
  trackTitle: string;
  artistName: string;
  albumTitle?: string;
  albumCover?: string;
  sourceApp: string;
  isPlaying: boolean;
  updatedAt: string;
  expiresAt: string;
  isOwn?: boolean;
}

export interface LocalNowPlayingResult {
  supported: boolean;
  needsPermission?: boolean;
  trackTitle?: string;
  artistName?: string;
  albumTitle?: string;
  sourceApp?: string;
  isPlaying?: boolean;
  reason?: string;
}

/**
 * Inicia o listener nativo em tempo real (Android MediaSessionManager) para detectar
 * trocas de música automaticamente. Retorna uma função de cleanup.
 */
export function startNativeNowPlayingListener(
  onTrackChanged: (track: LocalNowPlayingResult) => void
): () => void {
  if (Platform.OS !== 'android') return () => {};
  const nativeModule = (NativeModules as any)?.MusicpostrMediaSession;
  if (!nativeModule || typeof nativeModule.startListening !== 'function') {
    return () => {};
  }

  const emitter = new NativeEventEmitter(nativeModule);
  const sub = emitter.addListener('MusicpostrNowPlayingChanged', (res: any) => {
    if (!res || !res.trackTitle) return;
    onTrackChanged({
      supported: true,
      trackTitle: String(res.trackTitle).trim(),
      artistName: String(res.artistName || '').trim(),
      albumTitle: res.albumTitle ? String(res.albumTitle).trim() : undefined,
      sourceApp: res.sourceApp ? String(res.sourceApp).trim() : 'Streaming',
      isPlaying: Boolean(res.isPlaying ?? true),
    });
  });

  Promise.resolve(nativeModule.startListening()).catch(() => {});

  return () => {
    sub.remove();
    if (typeof nativeModule.stopListening === 'function') {
      Promise.resolve(nativeModule.stopListening()).catch(() => {});
    }
  };
}

export async function openNotificationAccessSettings(): Promise<boolean> {
  try {
    const nativeModule = (NativeModules as any)?.MusicpostrMediaSession;
    if (nativeModule && typeof nativeModule.openNotificationAccessSettings === 'function') {
      await nativeModule.openNotificationAccessSettings();
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Tenta capturar automaticamente a música tocando no smartphone via módulo nativo
 * (Android NotificationListenerService / MediaSessionManager em Development Build).
 * No Expo Go / iOS (sandbox do sistema) retorna `supported: false` com explicação clara.
 */
export async function detectLocalNowPlaying(): Promise<LocalNowPlayingResult> {
  try {
    const nativeModule =
      (NativeModules as any)?.MusicpostrMediaSession ||
      (NativeModules as any)?.MediaSessionListener;

    if (nativeModule && typeof nativeModule.getCurrentPlayingTrack === 'function') {
      const res = await nativeModule.getCurrentPlayingTrack();
      if (res?.needsPermission) {
        return {
          supported: true,
          needsPermission: true,
          reason:
            'Habilite o Acesso às Notificações para o Musicpostr nas configurações do Android para detectar a música tocando.',
        };
      }
      if (res && res.trackTitle) {
        return {
          supported: true,
          trackTitle: String(res.trackTitle).trim(),
          artistName: String(res.artistName || '').trim(),
          albumTitle: res.albumTitle ? String(res.albumTitle).trim() : undefined,
          sourceApp: res.sourceApp ? String(res.sourceApp).trim() : 'Player Local',
          isPlaying: Boolean(res.isPlaying ?? true),
        };
      }
      return {
        supported: true,
        reason: 'Nenhuma música tocando no momento no dispositivo.',
      };
    }
  } catch {
    // fallback abaixo
  }

  if (Platform.OS === 'ios') {
    return {
      supported: false,
      reason:
        'O iOS bloqueia a leitura automática de outros apps de música por privacidade. Informe a faixa abaixo para compartilhar no seu Music Story.',
    };
  }

  return {
    supported: false,
    reason:
      'A captura automática de áudio local requer um build nativo Android com Acesso às Notificações. Você pode publicar seu Music Story manualmente abaixo.',
  };
}

/**
 * Busca a capa oficial da música/álbum no iTunes para enriquecer o Story automaticamente.
 */
export async function resolveTrackCoverForStory(
  trackTitle: string,
  artistName: string
): Promise<{ coverUrl?: string; albumTitle?: string }> {
  const query = `${trackTitle.trim()} ${artistName.trim()}`.trim();
  if (!query) return {};
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=3`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return {};
    const json = await res.json();
    const first = Array.isArray(json?.results) ? json.results[0] : null;
    if (!first) return {};
    const rawArt = String(first.artworkUrl100 || first.artworkUrl60 || '');
    return {
      coverUrl: rawArt ? optimizeCoverUrl(rawArt, '500') || rawArt : undefined,
      albumTitle: first.collectionName ? String(first.collectionName) : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Carrega o Story ativo do usuário logado e dos amigos (expiração de 24h).
 */
export async function fetchHomeListeningStories(
  userId?: string | null
): Promise<ListeningStoryItem[]> {
  if (!userId) return [];
  try {
    const friends = await getUserFriends({ userId });
    const targetIds = Array.from(
      new Set([userId, ...friends.map((f) => f.id).filter(Boolean)])
    );

    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('user_listening_stories')
      .select(
        'id, user_id, track_title, artist_name, album_title, album_cover, source_app, is_playing, updated_at, expires_at'
      )
      .in('user_id', targetIds)
      .gt('expires_at', nowIso)
      .order('updated_at', { ascending: false })
      .limit(30);

    if (error || !Array.isArray(data) || data.length === 0) return [];

    const storyUserIds = Array.from(
      new Set(data.map((r: any) => String(r.user_id)).filter(Boolean))
    );

    // Pré-popula com os dados já carregados dos amigos (garante nome/avatar mesmo se a query extra falhar)
    const profileMap = new Map<
      string,
      { username: string; full_name: string; avatar_url?: string; is_pro?: boolean }
    >();
    for (const f of friends) {
      if (f?.id) {
        profileMap.set(String(f.id), {
          username: f.username || 'user',
          full_name: f.name || f.username || 'Usuário',
          avatar_url: f.avatar || undefined,
        });
      }
    }

    // Busca perfis atualizados usando colunas garantidas da tabela profiles
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', storyUserIds);

    for (const p of (profilesData || []) as any[]) {
      const uid = String(p.id);
      const prev = profileMap.get(uid);
      profileMap.set(uid, {
        username: p.username || prev?.username || 'user',
        full_name: p.full_name || p.username || prev?.full_name || 'Usuário',
        avatar_url: p.avatar_url || prev?.avatar_url || undefined,
        is_pro: prev?.is_pro,
      });
    }

    const mapped: ListeningStoryItem[] = data.map((row: any) => {
      const uid = String(row.user_id);
      const prof = profileMap.get(uid);
      return {
        id: String(row.id),
        userId: uid,
        username: prof?.username || 'user',
        displayName: prof?.full_name || prof?.username || 'Usuário',
        avatarUrl: prof?.avatar_url || undefined,
        isPro: Boolean(prof?.is_pro),
        trackTitle: String(row.track_title || ''),
        artistName: String(row.artist_name || ''),
        albumTitle: row.album_title ? String(row.album_title) : undefined,
        albumCover: row.album_cover ? String(row.album_cover) : undefined,
        sourceApp: String(row.source_app || 'Player Local'),
        isPlaying: Boolean(row.is_playing ?? true),
        updatedAt: String(row.updated_at || nowIso),
        expiresAt: String(row.expires_at || nowIso),
        isOwn: uid === userId,
      };
    });

    // Mantém o próprio Story sempre primeiro
    mapped.sort((a, b) => {
      if (a.isOwn && !b.isOwn) return -1;
      if (!a.isOwn && b.isOwn) return 1;
      return (
        (new Date(b.updatedAt).getTime() || 0) -
        (new Date(a.updatedAt).getTime() || 0)
      );
    });

    return mapped;
  } catch {
    return [];
  }
}

export async function publishListeningStory(params: {
  userId: string;
  trackTitle: string;
  artistName: string;
  albumTitle?: string;
  albumCover?: string;
  sourceApp?: string;
}): Promise<{ success: boolean; error?: string }> {
  const track = params.trackTitle.trim();
  const artist = params.artistName.trim();
  if (!track || !artist) {
    return { success: false, error: 'Informe o nome da música e o artista.' };
  }

  let coverUrl = params.albumCover;
  let albumTitle = params.albumTitle;
  if (!coverUrl) {
    const resolved = await resolveTrackCoverForStory(track, artist);
    coverUrl = resolved.coverUrl;
    if (!albumTitle) albumTitle = resolved.albumTitle;
  }

  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const { error } = await supabase.from('user_listening_stories').upsert(
    {
      user_id: params.userId,
      track_title: track,
      artist_name: artist,
      album_title: albumTitle || null,
      album_cover: coverUrl || null,
      source_app: params.sourceApp || 'Player Local',
      is_playing: true,
      updated_at: now.toISOString(),
      expires_at: expires.toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return { success: false, error: error.message };
  }
  AppEvents.emit(LISTENING_STORIES_UPDATED_EVENT);
  return { success: true };
}

export async function clearListeningStory(userId: string): Promise<boolean> {
  if (!userId) return false;
  const { error } = await supabase
    .from('user_listening_stories')
    .delete()
    .eq('user_id', userId);
  if (!error) {
    AppEvents.emit(LISTENING_STORIES_UPDATED_EVENT);
  }
  return !error;
}

/**
 * Busca o Music Story ativo (não expirado) de um usuário específico para exibição no perfil.
 */
export async function fetchUserListeningStory(
  targetUserId?: string | null
): Promise<ListeningStoryItem | null> {
  if (!targetUserId) return null;
  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('user_listening_stories')
      .select(
        'id, user_id, track_title, artist_name, album_title, album_cover, source_app, is_playing, updated_at, expires_at'
      )
      .eq('user_id', targetUserId)
      .gt('expires_at', nowIso)
      .maybeSingle();

    if (error || !data) return null;

    return {
      id: String(data.id),
      userId: String(data.user_id),
      username: '',
      displayName: '',
      trackTitle: String(data.track_title || ''),
      artistName: String(data.artist_name || ''),
      albumTitle: data.album_title ? String(data.album_title) : undefined,
      albumCover: data.album_cover ? String(data.album_cover) : undefined,
      sourceApp: String(data.source_app || 'Streaming'),
      isPlaying: Boolean(data.is_playing ?? true),
      updatedAt: String(data.updated_at || nowIso),
      expiresAt: String(data.expires_at || nowIso),
    };
  } catch {
    return null;
  }
}
