import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { AppEvents } from './storage';

export type AudienceOption = 'everyone' | 'friends' | 'nobody';
export type FeedSortOption = 'for_you' | 'recent' | 'friends_only';
export type ActivityCardMode = 'full' | 'social' | 'compact';
export type RatingScaleOption = '5_stars' | '10_points' | '100_points';
export type StreamingServiceOption = 'spotify' | 'apple_music' | 'youtube_music' | 'deezer' | 'tidal';
export type ImageQualityOption = 'auto' | 'high' | 'data_saver';
export type FontScaleOption = 'compact' | 'default' | 'large';
export type AppLanguageOption = 'pt-BR' | 'en-US' | 'es-ES';
export type DailyLimitOption = 'off' | '30m' | '1h' | '2h';
export type AppAccentColorOption = 'purple' | 'emerald' | 'rose' | 'blue' | 'amber' | 'cyan';
export type ActivityStatusOption = 'online' | 'away' | 'offline';
export type AppIconVariantOption =
  | 'classic'
  | 'gold'
  | 'neon'
  | 'minimal'
  | 'christmas'
  | 'halloween'
  | 'grammy'
  | 'vma'
  | 'retro'
  | 'urban'
  | 'space'
  | 'billboard'
  | 'ama'
  | 'bet'
  | 'mama'
  | 'melon'
  | 'pride'
  | 'jukebox'
  | 'cd'
  | 'vinyl';

export const FREE_SUPERFAN_LIMIT = 3;
export const FREE_LISTS_LIMIT = 3;

export const APP_ACCENT_COLORS: Record<
  AppAccentColorOption,
  { label: string; dark: string; light: string }
> = {
  purple: { label: 'Roxo Musicpostr', dark: '#8b5cf6', light: '#7c3aed' },
  emerald: { label: 'Esmeralda', dark: '#10b981', light: '#059669' },
  rose: { label: 'Rosa Rubi', dark: '#f43f5e', light: '#e11d48' },
  blue: { label: 'Azul Royal', dark: '#3b82f6', light: '#2563eb' },
  amber: { label: 'Dourado Pro', dark: '#f59e0b', light: '#d97706' },
  cyan: { label: 'Ciano Neon', dark: '#06b6d4', light: '#0891b2' },
};

export interface ExtendedSettings {
  // Perfil extra
  pronouns: string;
  location: string;
  // Segurança
  twoFactorEnabled: boolean;
  loginAlerts: boolean;
  suspiciousLoginApproval: boolean;
  // Privacidade & Interações
  whoCanComment: AudienceOption;
  whoCanMention: AudienceOption;
  whoCanMessage: AudienceOption;
  showOnlineStatus: boolean;
  showListeningActivity: boolean;
  discoverableByContact: boolean;
  allowSearchEngineIndexing: boolean;
  // Moderação & Bem-Estar
  blockedUsers: string[];
  mutedUsers: string[];
  mutedWords: string[];
  hideExplicitContent: boolean;
  hideReleaseSpoilers: boolean;
  dailyUsageLimit: DailyLimitOption;
  // Notificações granulares
  pushNotifEnabled: boolean;
  quietHoursEnabled: boolean;
  notifLikes: boolean;
  notifComments: boolean;
  notifNewFollowers: boolean;
  notifMentions: boolean;
  notifFollowedLists: boolean;
  notifWeeklyDigest: boolean;
  // Conteúdo, Feed & Música
  defaultFeedSort: FeedSortOption;
  activityCardMode: ActivityCardMode;
  ratingScale: RatingScaleOption;
  showCommunityRatingBeforeReview: boolean;
  preferredStreaming: StreamingServiceOption;
  autoplayPreviews: boolean;
  imageQuality: ImageQualityOption;
  // Aparência & Acessibilidade
  language: AppLanguageOption;
  fontScale: FontScaleOption;
  reduceMotion: boolean;
  highContrast: boolean;
  hapticFeedback: boolean;
  // Conexões musicais extras
  isLinkedSpotify: boolean;
  isLinkedLastfm: boolean;
  // Musicpro
  isPro: boolean;
  appAccentColor: AppAccentColorOption;
  activityStatus: ActivityStatusOption;
  showNowPlaying: boolean;
  nowPlayingTrack: string;
  nowPlayingArtist: string;
  appIconVariant: AppIconVariantOption;
  superfanAwardsNotif: boolean;
}

export const DEFAULT_EXTENDED_SETTINGS: ExtendedSettings = {
  pronouns: '',
  location: '',
  twoFactorEnabled: false,
  loginAlerts: true,
  suspiciousLoginApproval: true,
  whoCanComment: 'everyone',
  whoCanMention: 'everyone',
  whoCanMessage: 'friends',
  showOnlineStatus: true,
  showListeningActivity: true,
  discoverableByContact: false,
  allowSearchEngineIndexing: true,
  blockedUsers: [],
  mutedUsers: [],
  mutedWords: [],
  hideExplicitContent: false,
  hideReleaseSpoilers: false,
  dailyUsageLimit: 'off',
  pushNotifEnabled: true,
  quietHoursEnabled: false,
  notifLikes: true,
  notifComments: true,
  notifNewFollowers: true,
  notifMentions: true,
  notifFollowedLists: true,
  notifWeeklyDigest: false,
  defaultFeedSort: 'for_you',
  activityCardMode: 'full',
  ratingScale: '10_points',
  showCommunityRatingBeforeReview: true,
  preferredStreaming: 'spotify',
  autoplayPreviews: false,
  imageQuality: 'auto',
  language: 'pt-BR',
  fontScale: 'default',
  reduceMotion: false,
  highContrast: false,
  hapticFeedback: true,
  isLinkedSpotify: false,
  isLinkedLastfm: false,
  isPro: false,
  appAccentColor: 'purple',
  activityStatus: 'online',
  showNowPlaying: false,
  nowPlayingTrack: '',
  nowPlayingArtist: '',
  appIconVariant: 'classic',
  superfanAwardsNotif: true,
};

const EXTENDED_SETTINGS_KEY = 'musicpostr_extended_settings_v1';
const isWebSSR = Platform.OS === 'web' && typeof window === 'undefined';

export async function loadExtendedSettings(userId?: string): Promise<ExtendedSettings> {
  if (isWebSSR) return { ...DEFAULT_EXTENDED_SETTINGS };
  try {
    const key = userId ? `${EXTENDED_SETTINGS_KEY}_${userId}` : EXTENDED_SETTINGS_KEY;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return { ...DEFAULT_EXTENDED_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ExtendedSettings>;
    return { ...DEFAULT_EXTENDED_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_EXTENDED_SETTINGS };
  }
}

export async function saveExtendedSettings(
  settings: ExtendedSettings,
  userId?: string
): Promise<boolean> {
  if (isWebSSR) return true;
  try {
    const key = userId ? `${EXTENDED_SETTINGS_KEY}_${userId}` : EXTENDED_SETTINGS_KEY;
    await AsyncStorage.setItem(key, JSON.stringify(settings));
    AppEvents.emit('musicpostr:settings-updated');
    return true;
  } catch {
    return false;
  }
}

export function normalizeHandleTag(username: string): string {
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  return clean ? `@${clean}` : '';
}

export async function syncBlockedUserInSettings(
  userId: string | undefined,
  username: string | undefined,
  isBlocked: boolean
): Promise<void> {
  if (!username) return;
  const tag = normalizeHandleTag(username);
  if (!tag) return;
  const current = await loadExtendedSettings(userId);
  const existing = current.blockedUsers || [];
  const next = isBlocked
    ? existing.some((u) => normalizeHandleTag(u) === tag)
      ? existing
      : [tag, ...existing]
    : existing.filter((u) => normalizeHandleTag(u) !== tag);

  if (next.length !== existing.length || isBlocked) {
    await saveExtendedSettings({ ...current, blockedUsers: next }, userId);
  }
}

export async function syncMutedUserInSettings(
  userId: string | undefined,
  username: string | undefined,
  isMuted: boolean
): Promise<void> {
  if (!username) return;
  const tag = normalizeHandleTag(username);
  if (!tag) return;
  const current = await loadExtendedSettings(userId);
  const existing = current.mutedUsers || [];
  const next = isMuted
    ? existing.some((u) => normalizeHandleTag(u) === tag)
      ? existing
      : [tag, ...existing]
    : existing.filter((u) => normalizeHandleTag(u) !== tag);

  await saveExtendedSettings({ ...current, mutedUsers: next }, userId);
}

export async function isUserMutedInSettings(
  userId: string | undefined,
  username: string | undefined
): Promise<boolean> {
  if (!username) return false;
  const tag = normalizeHandleTag(username);
  if (!tag) return false;
  const current = await loadExtendedSettings(userId);
  return (current.mutedUsers || []).some((u) => normalizeHandleTag(u) === tag);
}

export async function getMutedUsernamesFromSettings(
  userId?: string
): Promise<Set<string>> {
  const current = await loadExtendedSettings(userId);
  const result = new Set<string>();
  for (const item of current.mutedUsers || []) {
    const clean = item.trim().replace(/^@+/, '').toLowerCase();
    if (clean) result.add(clean);
  }
  return result;
}

export async function getMutedWordsFromSettings(userId?: string): Promise<string[]> {
  const current = await loadExtendedSettings(userId);
  return (current.mutedWords || [])
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
}

export async function getTemporaryCacheCount(): Promise<number> {
  if (isWebSSR) return 0;
  try {
    const keys = await AsyncStorage.getAllKeys();
    return keys.filter(
      (k) =>
        k.includes('cache') ||
        k.includes('cover_') ||
        k.includes('artist_img_') ||
        k.includes('musicbrainz_')
    ).length;
  } catch {
    return 0;
  }
}

export async function clearTemporaryCache(): Promise<number> {
  if (isWebSSR) return 0;
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter(
      (k) =>
        k.includes('cache') ||
        k.includes('cover_') ||
        k.includes('artist_img_') ||
        k.includes('musicbrainz_')
    );
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
    try {
      const { Image } = await import('expo-image');
      await Promise.all([
        Image.clearMemoryCache?.(),
        Image.clearDiskCache?.(),
      ]);
    } catch {
      // ignore if unsupported on current runtime
    }
    return cacheKeys.length;
  } catch {
    return 0;
  }
}

export async function clearUserLocalData(userId?: string): Promise<void> {
  if (isWebSSR) return;
  try {
    const keys = await AsyncStorage.getAllKeys();
    const toRemove = keys.filter(
      (k) =>
        (userId && k.includes(userId)) ||
        k === EXTENDED_SETTINGS_KEY ||
        k.includes('cache') ||
        k.includes('cover_') ||
        k.includes('artist_img_')
    );
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    // ignore
  }
}
