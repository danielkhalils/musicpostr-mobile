import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { supabase } from './supabase';
import { getUserFriends } from './profile.service';
import { optimizeCoverUrl } from './coverArt.service';
import { AppEvents } from './storage';

export const LISTENING_STORIES_UPDATED_EVENT = 'musicpostr:listening-stories-updated';

/** Janela de permanência do estado "Tocando agora" após o usuário pausar/parar (3 minutos). */
export const NOW_PLAYING_GRACE_MS = 3 * 60 * 1000;
/** Retenção máxima do histórico do Music Story (24 horas). */
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const LOCAL_TRACKS_PREFIX = '@musicpostr:story_tracks_v1:';

export interface ListeningStoryTrack {
  id: string;
  userId: string;
  trackTitle: string;
  artistName: string;
  albumTitle?: string;
  albumCover?: string;
  durationSec?: number;
  sourceApp: string;
  isCover?: boolean;
  coverLabel?: string;
  playedAt: string;
  expiresAt: string;
}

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
  durationSec?: number;
  sourceApp: string;
  isCover?: boolean;
  coverLabel?: string;
  isPlaying: boolean;
  playingUntil?: string;
  updatedAt: string;
  expiresAt: string;
  tracksCount?: number;
  isOwn?: boolean;
}

export interface LocalNowPlayingResult {
  supported: boolean;
  needsPermission?: boolean;
  trackTitle?: string;
  artistName?: string;
  albumTitle?: string;
  artworkUrl?: string;
  durationSec?: number;
  sourceApp?: string;
  isPlaying?: boolean;
  reason?: string;
}

export interface ResolvedTrackMetadata {
  coverUrl?: string;
  albumTitle?: string;
  durationSec?: number;
}

const metadataCache = new Map<string, ResolvedTrackMetadata>();

/**
 * Formata duração individual de faixa em mm:ss (ex: 3:02).
 */
export function formatTrackDuration(durationSec?: number | null): string {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) {
    return '--:--';
  }
  const total = Math.round(durationSec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Formata a soma de duração de todas as faixas do Music Story (ex: "4 músicas, 14 min").
 */
export function formatStorySummaryDuration(
  tracks: { durationSec?: number }[]
): string {
  const count = tracks.length;
  const countLabel = count === 1 ? '1 música' : `${count} músicas`;
  const totalSec = tracks.reduce(
    (acc, t) => acc + (t.durationSec && t.durationSec > 0 ? t.durationSec : 0),
    0
  );
  if (totalSec <= 0) return countLabel;
  const totalMins = Math.max(1, Math.round(totalSec / 60));
  if (totalMins < 60) {
    return `${countLabel}, ${totalMins} min`;
  }
  const hrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  return remMins > 0
    ? `${countLabel}, ${hrs} h ${remMins} min`
    : `${countLabel}, ${hrs} h`;
}

/**
 * Verifica se o Music Story deve exibir o estado ativo "Tocando agora"
 * (respeitando a janela de 3 minutos após pausar/parar).
 */
export function isStoryCurrentlyPlaying(
  story: Pick<ListeningStoryItem, 'isPlaying' | 'playingUntil' | 'updatedAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!story || !story.isPlaying) return false;
  if (story.playingUntil) {
    const untilTs = new Date(story.playingUntil).getTime();
    if (Number.isFinite(untilTs)) {
      return nowMs < untilTs;
    }
  }
  const updatedTs = new Date(story.updatedAt).getTime();
  if (!Number.isFinite(updatedTs)) return false;
  // Tolerância de 3m30s caso playing_until não exista em registros legados
  return nowMs - updatedTs < NOW_PLAYING_GRACE_MS + 30_000;
}

// ---------------------------------------------------------------------------
// Cache local de 24h (garante histórico imediato e limpeza local de expirados)
// ---------------------------------------------------------------------------
async function readLocalStoryTracks(userId: string): Promise<ListeningStoryTrack[]> {
  try {
    const raw = await AsyncStorage.getItem(`${LOCAL_TRACKS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const active = parsed.filter((item: any) => {
      const exp = new Date(item?.expiresAt || 0).getTime();
      return Number.isFinite(exp) && exp > now;
    });
    if (active.length !== parsed.length) {
      await AsyncStorage.setItem(`${LOCAL_TRACKS_PREFIX}${userId}`, JSON.stringify(active));
    }
    return active;
  } catch {
    return [];
  }
}

async function writeLocalStoryTracks(
  userId: string,
  tracks: ListeningStoryTrack[]
): Promise<void> {
  try {
    const now = Date.now();
    const active = tracks
      .filter((t) => new Date(t.expiresAt).getTime() > now)
      .slice(0, 120);
    await AsyncStorage.setItem(`${LOCAL_TRACKS_PREFIX}${userId}`, JSON.stringify(active));
  } catch {
    // ignore
  }
}

async function clearLocalStoryTracks(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${LOCAL_TRACKS_PREFIX}${userId}`);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Listener nativo Android MediaSessionManager
// ---------------------------------------------------------------------------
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
    if (!res) return;
    onTrackChanged({
      supported: true,
      trackTitle: res.trackTitle ? String(res.trackTitle).trim() : undefined,
      artistName: res.artistName ? String(res.artistName).trim() : '',
      albumTitle: res.albumTitle ? String(res.albumTitle).trim() : undefined,
      artworkUrl:
        res.artworkUrl && /^https?:\/\//i.test(String(res.artworkUrl))
          ? String(res.artworkUrl).trim()
          : undefined,
      durationSec:
        typeof res.durationSec === 'number' && res.durationSec > 0
          ? Math.round(res.durationSec)
          : undefined,
      sourceApp: res.sourceApp ? String(res.sourceApp).trim() : 'Streaming',
      isPlaying: Boolean(res.isPlaying ?? false),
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
          artworkUrl:
            res.artworkUrl && /^https?:\/\//i.test(String(res.artworkUrl))
              ? String(res.artworkUrl).trim()
              : undefined,
          durationSec:
            typeof res.durationSec === 'number' && res.durationSec > 0
              ? Math.round(res.durationSec)
              : undefined,
          sourceApp: res.sourceApp ? String(res.sourceApp).trim() : 'Player Local',
          isPlaying: Boolean(res.isPlaying ?? true),
        };
      }
      return {
        supported: true,
        isPlaying: false,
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
      'A captura automática de áudio local requer um build nativo Android com Acesso às Notificações.',
  };
}

// ---------------------------------------------------------------------------
// Normalização, detecção de cover/terceiros e matching estrito de artista+faixa
// ---------------------------------------------------------------------------
function normalizeStrictText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTrackNoise(value: string): string {
  return String(value || '')
    .replace(/\s*[\(\[](?:official\s*(?:music\s*)?video|audio|lyric(?:s)?(?:\s*video)?|visualizer|hd|4k|explicit|clean|remaster(?:ed)?(?:\s*\d{4})?|live|ao\s*vivo|acoustic|ac[uú]stico|cover|vers[aã]o|tribute|tributo|feat\.?[^)\]]*|ft\.?[^)\]]*)[\)\]]/gi, '')
    .replace(/\s+-\s+(?:official\s*video|audio|lyric\s*video|cover|live|ao\s*vivo)$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitArtistTokens(artist: string): string[] {
  return String(artist || '')
    .replace(/\s+-\s+topic$/i, '')
    .split(/\s*(?:,|&|feat\.?|ft\.?|with|x|\+|\/)\s*/i)
    .map((part) => normalizeStrictText(part))
    .filter((part) => part.length >= 2);
}

function strictArtistMatches(heardArtist: string, candidateArtist: string): boolean {
  const normHeard = normalizeStrictText(heardArtist.replace(/\s+-\s+topic$/i, ''));
  const normCand = normalizeStrictText(candidateArtist);
  if (!normHeard || !normCand) return false;
  if (normHeard === normCand) return true;

  const heardTokens = splitArtistTokens(heardArtist);
  const candTokens = splitArtistTokens(candidateArtist);
  if (heardTokens.length === 0 || candTokens.length === 0) return false;

  // Verifica se o artista principal ou qualquer artista listado coincide exatamente
  for (const h of heardTokens) {
    for (const c of candTokens) {
      if (h === c) return true;
    }
  }
  return false;
}

function strictTrackMatches(heardTrack: string, candidateTrack: string): boolean {
  const normHeard = normalizeStrictText(stripTrackNoise(heardTrack));
  const normCand = normalizeStrictText(stripTrackNoise(candidateTrack));
  if (!normHeard || !normCand) return false;
  if (normHeard === normCand) return true;
  if (normHeard.length >= 4 && normCand.includes(normHeard)) return true;
  if (normCand.length >= 4 && normHeard.includes(normCand)) return true;
  return false;
}

/**
 * Identifica se a faixa ouvida é um cover ou interpretação de terceiros.
 */
export function detectTrackCoverInfo(
  trackTitle?: string | null,
  artistName?: string | null,
  albumTitle?: string | null
): { isCover: boolean; coverLabel?: string } {
  const combined = `${trackTitle || ''} ${albumTitle || ''}`.trim();
  if (!combined) return { isCover: false };

  const hasCoverKeyword =
    /\b(cover|covers|tribute|tributo|karaoke|originally\s+by|original\s+de|in\s+the\s+style\s+of|vers[aã]o\s+cover|piano\s+cover|acoustic\s+cover|guitar\s+cover|vocal\s+cover)\b/i.test(
      combined
    );

  if (hasCoverKeyword) {
    return { isCover: true, coverLabel: 'Cover / Terceiros' };
  }

  // Detecta padrão "(Artista Original)" quando diferente do artista ouvido
  const byMatch = combined.match(/\((?:by|por)\s+([^)]+)\)/i);
  if (byMatch?.[1] && artistName) {
    if (!strictArtistMatches(artistName, byMatch[1])) {
      return { isCover: true, coverLabel: 'Cover / Terceiros' };
    }
  }

  return { isCover: false };
}

// ---------------------------------------------------------------------------
// Enriquecimento de metadados via APIs públicas (Deezer + iTunes) com validação estrita
// ---------------------------------------------------------------------------
export async function resolveTrackMetadataForStory(
  trackTitle: string,
  artistName: string,
  preferredAlbumTitle?: string
): Promise<ResolvedTrackMetadata> {
  const cleanTrack = trackTitle.trim();
  const cleanArtist = artistName.replace(/\s+-\s+topic$/i, '').trim();
  if (!cleanTrack || !cleanArtist || cleanArtist.toLowerCase() === 'artista') {
    return {};
  }

  const strippedTrack = stripTrackNoise(cleanTrack) || cleanTrack;
  const cacheKey = `${normalizeStrictText(strippedTrack)}|${normalizeStrictText(cleanArtist)}`;
  const cached = metadataCache.get(cacheKey);
  if (cached) return cached;

  let result: ResolvedTrackMetadata = {};

  // 1. Deezer Search API (busca estruturada por artista + faixa, validando correspondência exata)
  try {
    const structuredQuery = `artist:"${cleanArtist}" track:"${strippedTrack}"`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(structuredQuery)}&limit=8`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      const list: any[] = Array.isArray(json?.data) ? json.data : [];
      const exact = list.find(
        (item) =>
          strictArtistMatches(cleanArtist, String(item?.artist?.name || '')) &&
          strictTrackMatches(cleanTrack, String(item?.title || ''))
      );
      if (exact) {
        const rawArt = String(
          exact?.album?.cover_medium || exact?.album?.cover_big || exact?.album?.cover || ''
        );
        const isValidCover = Boolean(rawArt && !/\/images\/cover\/\//.test(rawArt));
        result = {
          coverUrl: isValidCover ? optimizeCoverUrl(rawArt, '250') || rawArt : undefined,
          albumTitle: exact?.album?.title ? String(exact.album.title) : undefined,
          durationSec:
            typeof exact?.duration === 'number' && exact.duration > 0
              ? Math.round(exact.duration)
              : undefined,
        };
      }
    }
  } catch {
    // fallback para iTunes abaixo
  }

  // 2. Fallback via iTunes Search API — SOMENTE aceita se artista E faixa coincidirem estritamente
  if (!result.coverUrl || !result.durationSec) {
    try {
      const query = `${cleanArtist} ${strippedTrack}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=8`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.ok) {
        const json = await res.json();
        const list: any[] = Array.isArray(json?.results) ? json.results : [];
        const exact =
          list.find(
            (item) =>
              strictArtistMatches(cleanArtist, String(item?.artistName || '')) &&
              strictTrackMatches(cleanTrack, String(item?.trackName || '')) &&
              (!preferredAlbumTitle ||
                normalizeStrictText(String(item?.collectionName || '')) ===
                  normalizeStrictText(preferredAlbumTitle))
          ) ||
          list.find(
            (item) =>
              strictArtistMatches(cleanArtist, String(item?.artistName || '')) &&
              strictTrackMatches(cleanTrack, String(item?.trackName || ''))
          );

        if (exact) {
          const rawArt = String(exact.artworkUrl100 || exact.artworkUrl60 || '');
          const itunesCover = rawArt ? optimizeCoverUrl(rawArt, '250') || rawArt : undefined;
          const itunesDur =
            typeof exact.trackTimeMillis === 'number' && exact.trackTimeMillis > 0
              ? Math.round(exact.trackTimeMillis / 1000)
              : undefined;
          result = {
            coverUrl: result.coverUrl || itunesCover,
            albumTitle:
              result.albumTitle ||
              (exact.collectionName ? String(exact.collectionName) : undefined),
            durationSec: result.durationSec || itunesDur,
          };
        }
      }
    } catch {
      // ignore
    }
  }

  // Salva em cache mesmo se vazio para evitar repetir requisições inúteis de covers/faixas sem catálogo
  metadataCache.set(cacheKey, result);
  return result;
}

/** Alias legado compatível */
export async function resolveTrackCoverForStory(
  trackTitle: string,
  artistName: string
): Promise<{ coverUrl?: string; albumTitle?: string; durationSec?: number }> {
  return resolveTrackMetadataForStory(trackTitle, artistName);
}

// ---------------------------------------------------------------------------
// Limpeza definitiva de registros expirados (>24h) na base de dados
// ---------------------------------------------------------------------------
export async function purgeExpiredStoriesForUser(userId?: string | null): Promise<void> {
  if (!userId) return;
  const nowIso = new Date().toISOString();
  try {
    await Promise.allSettled([
      supabase
        .from('user_listening_story_tracks')
        .delete()
        .eq('user_id', userId)
        .lte('expires_at', nowIso),
      supabase
        .from('user_listening_stories')
        .delete()
        .eq('user_id', userId)
        .lte('expires_at', nowIso),
      readLocalStoryTracks(userId),
    ]);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Carregamento dos Stories ativos da tela inicial (últimas 24h)
// ---------------------------------------------------------------------------
export async function fetchHomeListeningStories(
  userId?: string | null
): Promise<ListeningStoryItem[]> {
  if (!userId) return [];
  try {
    // Remove automaticamente qualquer registro expirado (>24h) da base do usuário
    void purgeExpiredStoriesForUser(userId);

    const friends = await getUserFriends({ userId });
    const targetIds = Array.from(
      new Set([userId, ...friends.map((f) => f.id).filter(Boolean)])
    );

    const nowIso = new Date().toISOString();

    // Tenta buscar com as novas colunas (duration_sec, playing_until); se a migration 11 ainda não foi rodada, faz fallback seguro
    let data: any[] | null = null;
    const primaryQuery = await supabase
      .from('user_listening_stories')
      .select(
        'id, user_id, track_title, artist_name, album_title, album_cover, duration_sec, source_app, is_playing, playing_until, updated_at, expires_at'
      )
      .in('user_id', targetIds)
      .gt('expires_at', nowIso)
      .order('updated_at', { ascending: false })
      .limit(30);

    if (primaryQuery.error) {
      const fallbackQuery = await supabase
        .from('user_listening_stories')
        .select(
          'id, user_id, track_title, artist_name, album_title, album_cover, source_app, is_playing, updated_at, expires_at'
        )
        .in('user_id', targetIds)
        .gt('expires_at', nowIso)
        .order('updated_at', { ascending: false })
        .limit(30);
      if (fallbackQuery.error || !Array.isArray(fallbackQuery.data)) return [];
      data = fallbackQuery.data;
    } else {
      data = primaryQuery.data;
    }

    if (!Array.isArray(data) || data.length === 0) return [];

    const storyUserIds = Array.from(
      new Set(data.map((r: any) => String(r.user_id)).filter(Boolean))
    );

    // Conta quantas faixas ativas (24h) cada usuário tem na tabela de histórico
    const countMap = new Map<string, number>();
    try {
      const { data: trackRows } = await supabase
        .from('user_listening_story_tracks')
        .select('user_id')
        .in('user_id', storyUserIds)
        .gt('expires_at', nowIso);
      for (const row of (trackRows || []) as any[]) {
        const uid = String(row.user_id);
        countMap.set(uid, (countMap.get(uid) || 0) + 1);
      }
    } catch {
      // ignore if table not migrated yet
    }

    // Pré-popula com dados dos amigos já carregados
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
      const trackTitle = String(row.track_title || '');
      const artistName = String(row.artist_name || '');
      const albumTitle = row.album_title ? String(row.album_title) : undefined;
      const coverInfo = detectTrackCoverInfo(trackTitle, artistName, albumTitle);
      return {
        id: String(row.id),
        userId: uid,
        username: prof?.username || 'user',
        displayName: prof?.full_name || prof?.username || 'Usuário',
        avatarUrl: prof?.avatar_url || undefined,
        isPro: Boolean(prof?.is_pro),
        trackTitle,
        artistName,
        albumTitle,
        albumCover: row.album_cover ? String(row.album_cover) : undefined,
        durationSec: typeof row.duration_sec === 'number' ? row.duration_sec : undefined,
        sourceApp: String(row.source_app || 'Streaming'),
        isCover: coverInfo.isCover,
        coverLabel: coverInfo.coverLabel,
        isPlaying: Boolean(row.is_playing ?? true),
        playingUntil: row.playing_until ? String(row.playing_until) : undefined,
        updatedAt: String(row.updated_at || nowIso),
        expiresAt: String(row.expires_at || nowIso),
        tracksCount: Math.max(1, countMap.get(uid) || 1),
        isOwn: uid === userId,
      };
    });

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

// ---------------------------------------------------------------------------
// Histórico completo de 24h de um usuário (para a modal estilo playlist)
// ---------------------------------------------------------------------------
export async function fetchUserStoryTracks(
  targetUserId: string,
  fallbackStory?: ListeningStoryItem | null
): Promise<ListeningStoryTrack[]> {
  if (!targetUserId) return [];
  const nowIso = new Date().toISOString();

  let dbTracks: ListeningStoryTrack[] = [];
  try {
    const { data, error } = await supabase
      .from('user_listening_story_tracks')
      .select(
        'id, user_id, track_title, artist_name, album_title, album_cover, duration_sec, source_app, played_at, expires_at'
      )
      .eq('user_id', targetUserId)
      .gt('expires_at', nowIso)
      .order('played_at', { ascending: false })
      .limit(100);

    if (!error && Array.isArray(data)) {
      dbTracks = data.map((r: any) => {
        const trackTitle = String(r.track_title || '');
        const artistName = String(r.artist_name || '');
        const albumTitle = r.album_title ? String(r.album_title) : undefined;
        const coverInfo = detectTrackCoverInfo(trackTitle, artistName, albumTitle);
        return {
          id: String(r.id),
          userId: String(r.user_id),
          trackTitle,
          artistName,
          albumTitle,
          albumCover: r.album_cover ? String(r.album_cover) : undefined,
          durationSec: typeof r.duration_sec === 'number' ? r.duration_sec : undefined,
          sourceApp: String(r.source_app || 'Streaming'),
          isCover: coverInfo.isCover,
          coverLabel: coverInfo.coverLabel,
          playedAt: String(r.played_at || nowIso),
          expiresAt: String(r.expires_at || nowIso),
        };
      });
    }
  } catch {
    // ignore
  }

  if (dbTracks.length > 0) {
    return dbTracks;
  }

  // Fallback para cache local (próprio usuário caso a tabela nova ainda não exista no Supabase)
  const localTracks = await readLocalStoryTracks(targetUserId);
  if (localTracks.length > 0) {
    return localTracks;
  }

  // Último fallback: exibe ao menos a faixa atual de user_listening_stories
  if (fallbackStory && fallbackStory.trackTitle) {
    return [
      {
        id: fallbackStory.id,
        userId: fallbackStory.userId,
        trackTitle: fallbackStory.trackTitle,
        artistName: fallbackStory.artistName,
        albumTitle: fallbackStory.albumTitle,
        albumCover: fallbackStory.albumCover,
        durationSec: fallbackStory.durationSec,
        sourceApp: fallbackStory.sourceApp,
        playedAt: fallbackStory.updatedAt,
        expiresAt: fallbackStory.expiresAt,
      },
    ];
  }

  return [];
}

/**
 * Enriquecimento sob demanda de capa/álbum/duração nas APIs públicas (Deezer / iTunes)
 * para qualquer faixa do histórico que ainda esteja sem metadados completos.
 */
export async function enrichStoryTracksWithApis(
  tracks: ListeningStoryTrack[]
): Promise<ListeningStoryTrack[]> {
  const enriched = await Promise.all(
    tracks.map(async (t) => {
      const coverInfo = detectTrackCoverInfo(t.trackTitle, t.artistName, t.albumTitle);
      if (t.albumCover && t.durationSec && t.durationSec > 0) {
        return { ...t, isCover: coverInfo.isCover, coverLabel: coverInfo.coverLabel };
      }
      const meta = await resolveTrackMetadataForStory(
        t.trackTitle,
        t.artistName,
        t.albumTitle
      );
      return {
        ...t,
        albumCover: t.albumCover || meta.coverUrl,
        albumTitle: t.albumTitle || meta.albumTitle,
        durationSec: t.durationSec || meta.durationSec,
        isCover: coverInfo.isCover,
        coverLabel: coverInfo.coverLabel,
      };
    })
  );
  return enriched;
}

// ---------------------------------------------------------------------------
// Publicação, Heartbeat (enquanto toca), Grace Period (3 min) e Exclusão
// ---------------------------------------------------------------------------
export async function publishListeningStory(params: {
  userId: string;
  trackTitle: string;
  artistName: string;
  albumTitle?: string;
  albumCover?: string;
  durationSec?: number;
  sourceApp?: string;
}): Promise<{ success: boolean; error?: string }> {
  const track = params.trackTitle.trim();
  const artist = params.artistName.trim();
  if (!track || !artist) {
    return { success: false, error: 'Informe o nome da música e o artista.' };
  }

  // Limpa da base registros já vencidos (>24h)
  void purgeExpiredStoriesForUser(params.userId);

  let coverUrl = params.albumCover;
  let albumTitle = params.albumTitle;
  let durationSec = params.durationSec;

  if (!coverUrl || !durationSec) {
    const resolved = await resolveTrackMetadataForStory(track, artist, albumTitle);
    if (!coverUrl) coverUrl = resolved.coverUrl;
    if (!albumTitle) albumTitle = resolved.albumTitle;
    if (!durationSec) durationSec = resolved.durationSec;
  }

  const now = new Date();
  const playingUntil = new Date(now.getTime() + NOW_PLAYING_GRACE_MS);
  const expires = new Date(now.getTime() + STORY_TTL_MS);

  // 1. Atualiza o card principal (user_listening_stories)
  const fullPayload = {
    user_id: params.userId,
    track_title: track,
    artist_name: artist,
    album_title: albumTitle || null,
    album_cover: coverUrl || null,
    duration_sec: durationSec ?? null,
    source_app: params.sourceApp || 'Streaming',
    is_playing: true,
    playing_until: playingUntil.toISOString(),
    updated_at: now.toISOString(),
    expires_at: expires.toISOString(),
  };

  let upsertErr = (
    await supabase
      .from('user_listening_stories')
      .upsert(fullPayload, { onConflict: 'user_id' })
  ).error;

  if (upsertErr) {
    // Fallback compatível caso as colunas novas ainda não tenham sido aplicadas no banco
    const legacyPayload = {
      user_id: params.userId,
      track_title: track,
      artist_name: artist,
      album_title: albumTitle || null,
      album_cover: coverUrl || null,
      source_app: params.sourceApp || 'Streaming',
      is_playing: true,
      updated_at: now.toISOString(),
      expires_at: expires.toISOString(),
    };
    upsertErr = (
      await supabase
        .from('user_listening_stories')
        .upsert(legacyPayload, { onConflict: 'user_id' })
    ).error;
  }

  if (upsertErr) {
    return { success: false, error: upsertErr.message };
  }

  // 2. Adiciona ao histórico de 24h (evita duplicar consecutivamente a mesma faixa em <3 min)
  const localExisting = await readLocalStoryTracks(params.userId);
  const latestLocal = localExisting[0];
  const isDuplicateLatest =
    latestLocal &&
    latestLocal.trackTitle.toLowerCase() === track.toLowerCase() &&
    latestLocal.artistName.toLowerCase() === artist.toLowerCase() &&
    now.getTime() - new Date(latestLocal.playedAt).getTime() < NOW_PLAYING_GRACE_MS;

  if (!isDuplicateLatest) {
    let insertedId = `local_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      const { data: inserted } = await supabase
        .from('user_listening_story_tracks')
        .insert({
          user_id: params.userId,
          track_title: track,
          artist_name: artist,
          album_title: albumTitle || null,
          album_cover: coverUrl || null,
          duration_sec: durationSec ?? null,
          source_app: params.sourceApp || 'Streaming',
          played_at: now.toISOString(),
          expires_at: expires.toISOString(),
        })
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        insertedId = String(inserted.id);
      }
    } catch {
      // mantém no cache local se a tabela ainda não existir no Supabase
    }

    const newLocalEntry: ListeningStoryTrack = {
      id: insertedId,
      userId: params.userId,
      trackTitle: track,
      artistName: artist,
      albumTitle,
      albumCover: coverUrl,
      durationSec,
      sourceApp: params.sourceApp || 'Streaming',
      playedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };
    await writeLocalStoryTracks(params.userId, [newLocalEntry, ...localExisting]);
  }

  AppEvents.emit(LISTENING_STORIES_UPDATED_EVENT);
  return { success: true };
}

/**
 * Mantém o status "Tocando agora" ativo enquanto o usuário continua ouvindo a mesma faixa.
 */
export async function refreshListeningStoryHeartbeat(userId: string): Promise<void> {
  if (!userId) return;
  const now = new Date();
  const playingUntil = new Date(now.getTime() + NOW_PLAYING_GRACE_MS);
  try {
    const res = await supabase
      .from('user_listening_stories')
      .update({
        is_playing: true,
        playing_until: playingUntil.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq('user_id', userId);
    if (res.error) {
      await supabase
        .from('user_listening_stories')
        .update({
          is_playing: true,
          updated_at: now.toISOString(),
        })
        .eq('user_id', userId);
    }
  } catch {
    // ignore
  }
}

/**
 * Marca que o usuário parou de ouvir após passar a janela de 3 minutos.
 * IMPORTANTE: mantém o histórico de 24h intacto na base até expirar!
 */
export async function markListeningStoryStopped(userId: string): Promise<void> {
  if (!userId) return;
  const nowIso = new Date().toISOString();
  try {
    const res = await supabase
      .from('user_listening_stories')
      .update({
        is_playing: false,
        playing_until: nowIso,
      })
      .eq('user_id', userId);
    if (res.error) {
      await supabase
        .from('user_listening_stories')
        .update({ is_playing: false })
        .eq('user_id', userId);
    }
    AppEvents.emit(LISTENING_STORIES_UPDATED_EVENT);
  } catch {
    // ignore
  }
}

/**
 * Exclui uma única música do histórico de 24h do Music Story do usuário.
 * Se for a última música restante, exclui também o card principal do Music Story.
 */
export async function deleteListeningStoryTrack(
  userId: string,
  trackId: string
): Promise<{ success: boolean; remainingCount: number }> {
  if (!userId || !trackId) return { success: false, remainingCount: 0 };

  try {
    // Remove da tabela de histórico (se for UUID real do banco)
    if (!trackId.startsWith('local_')) {
      await supabase
        .from('user_listening_story_tracks')
        .delete()
        .eq('user_id', userId)
        .eq('id', trackId);
    }

    // Remove também do cache local
    const localTracks = await readLocalStoryTracks(userId);
    const updatedLocal = localTracks.filter((t) => t.id !== trackId);
    await writeLocalStoryTracks(userId, updatedLocal);

    // Recarrega o restante das faixas ativas (24h)
    const remaining = await fetchUserStoryTracks(userId);
    const filteredRemaining = remaining.filter((t) => t.id !== trackId);

    if (filteredRemaining.length === 0) {
      // Não restou nenhuma música no histórico de 24h -> limpa o Story completo
      await clearListeningStory(userId);
      return { success: true, remainingCount: 0 };
    }

    // Atualiza o card principal para refletir a faixa mais recente restante
    const newest = filteredRemaining[0];
    const updateRes = await supabase
      .from('user_listening_stories')
      .update({
        track_title: newest.trackTitle,
        artist_name: newest.artistName,
        album_title: newest.albumTitle || null,
        album_cover: newest.albumCover || null,
        duration_sec: newest.durationSec ?? null,
        source_app: newest.sourceApp || 'Streaming',
        updated_at: newest.playedAt,
        expires_at: newest.expiresAt,
      })
      .eq('user_id', userId);

    if (updateRes.error) {
      await supabase
        .from('user_listening_stories')
        .update({
          track_title: newest.trackTitle,
          artist_name: newest.artistName,
          album_title: newest.albumTitle || null,
          album_cover: newest.albumCover || null,
          source_app: newest.sourceApp || 'Streaming',
          updated_at: newest.playedAt,
          expires_at: newest.expiresAt,
        })
        .eq('user_id', userId);
    }

    AppEvents.emit(LISTENING_STORIES_UPDATED_EVENT);
    return { success: true, remainingCount: filteredRemaining.length };
  } catch {
    return { success: false, remainingCount: 0 };
  }
}

/**
 * Exclui o Music Story completo (card principal + todo o histórico de 24h).
 */
export async function clearListeningStory(userId: string): Promise<boolean> {
  if (!userId) return false;
  try {
    await Promise.allSettled([
      supabase.from('user_listening_story_tracks').delete().eq('user_id', userId),
      supabase.from('user_listening_stories').delete().eq('user_id', userId),
      clearLocalStoryTracks(userId),
    ]);
    AppEvents.emit(LISTENING_STORIES_UPDATED_EVENT);
    return true;
  } catch {
    return false;
  }
}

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
