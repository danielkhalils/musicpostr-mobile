import { Alert, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

export type SocialPlatformKey =
  | 'instagram'
  | 'tiktok'
  | 'twitter'
  | 'threads'
  | 'lastfm'
  | 'spotify'
  | 'apple_music'
  | 'youtube'
  | 'discord'
  | 'website';

export interface SocialPlatformDef {
  key: SocialPlatformKey;
  label: string;
  prefix: string;
  displayPrefix: string;
  placeholder: string;
  stripPatterns: RegExp[];
}

export const SOCIAL_PLATFORM_CONFIG: Record<SocialPlatformKey, SocialPlatformDef> = {
  instagram: {
    key: 'instagram',
    label: 'Instagram',
    prefix: 'https://instagram.com/',
    displayPrefix: 'instagram.com/',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/(www\.)?instagram\.com\//i],
  },
  tiktok: {
    key: 'tiktok',
    label: 'TikTok',
    prefix: 'https://www.tiktok.com/@',
    displayPrefix: 'tiktok.com/@',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/(www\.)?tiktok\.com\/@?/i],
  },
  twitter: {
    key: 'twitter',
    label: 'X (Twitter)',
    prefix: 'https://x.com/',
    displayPrefix: 'x.com/',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/(www\.)?(x\.com|twitter\.com)\//i],
  },
  threads: {
    key: 'threads',
    label: 'Threads',
    prefix: 'https://www.threads.net/@',
    displayPrefix: 'threads.net/@',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/(www\.)?threads\.(net|com)\/@?/i],
  },
  lastfm: {
    key: 'lastfm',
    label: 'Last.fm',
    prefix: 'https://www.last.fm/user/',
    displayPrefix: 'last.fm/user/',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/(www\.)?last\.fm\/user\//i],
  },
  spotify: {
    key: 'spotify',
    label: 'Spotify',
    prefix: 'https://open.spotify.com/user/',
    displayPrefix: 'open.spotify.com/user/',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/open\.spotify\.com\/user\//i],
  },
  apple_music: {
    key: 'apple_music',
    label: 'Apple Music',
    prefix: 'https://music.apple.com/profile/',
    displayPrefix: 'music.apple.com/profile/',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/music\.apple\.com\/profile\//i],
  },
  youtube: {
    key: 'youtube',
    label: 'YouTube',
    prefix: 'https://www.youtube.com/@',
    displayPrefix: 'youtube.com/@',
    placeholder: 'seucanal',
    stripPatterns: [/^https?:\/\/(www\.)?youtube\.com\/@?/i],
  },
  discord: {
    key: 'discord',
    label: 'Discord',
    prefix: 'https://discord.com/users/',
    displayPrefix: 'discord.com/users/',
    placeholder: 'seuuser',
    stripPatterns: [/^https?:\/\/(www\.)?discord\.(com|gg)\/(users\/)?/i],
  },
  website: {
    key: 'website',
    label: 'Site Pessoal / Portfólio',
    prefix: 'https://',
    displayPrefix: 'https://',
    placeholder: 'seusite.com',
    stripPatterns: [/^https?:\/\//i],
  },
};

/**
 * Extrai apenas o nome de usuário (handle) de um valor salvo (seja URL completa ou @handle).
 */
export function extractSocialHandle(platform: SocialPlatformKey, rawValue: string): string {
  let clean = (rawValue || '').trim();
  if (!clean) return '';

  const def = SOCIAL_PLATFORM_CONFIG[platform];
  for (const pattern of def.stripPatterns) {
    clean = clean.replace(pattern, '');
  }

  if (platform !== 'website') {
    clean = clean.replace(/^@+/, '').replace(/\/+$/, '');
  } else {
    clean = clean.replace(/\/+$/, '');
  }

  return clean;
}

/**
 * Monta a URL final pronta para navegação a partir apenas do nome de usuário informado.
 */
export function buildSocialUrl(platform: SocialPlatformKey, rawHandle: string): string {
  const handle = extractSocialHandle(platform, rawHandle);
  if (!handle) return '';
  const def = SOCIAL_PLATFORM_CONFIG[platform];
  if (platform === 'website') {
    return `${def.prefix}${handle}`;
  }
  return `${def.prefix}${encodeURIComponent(handle)}`;
}

function looksLikeDomain(value: string): boolean {
  return /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(value);
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveSocialUrl(platform: string, rawValue: string): string | null {
  const value = rawValue.trim();
  if (!value) return null;

  // Bloqueia esquemas não-HTTP (ex.: javascript:, data:, file:, tel:)
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    return isSafeHttpUrl(value) ? value : null;
  }

  if (looksLikeDomain(value)) {
    const candidate = `https://${value}`;
    return isSafeHttpUrl(candidate) ? candidate : null;
  }

  const key = platform.toLowerCase().trim().replace(/[\s.-]+/g, '_');
  const rawHandle = value.replace(/^@+/, '');
  const handle = encodeURIComponent(rawHandle);

  switch (key) {
    case 'instagram':
      return `https://instagram.com/${handle}`;
    case 'tiktok':
      return `https://www.tiktok.com/@${handle}`;
    case 'twitter':
    case 'x':
      return `https://x.com/${handle}`;
    case 'threads':
      return `https://www.threads.net/@${handle}`;
    case 'lastfm':
    case 'last_fm':
      return `https://www.last.fm/user/${handle}`;
    case 'youtube':
      return `https://www.youtube.com/@${handle}`;
    case 'spotify':
      return `https://open.spotify.com/user/${handle}`;
    case 'apple_music':
    case 'applemusic':
      return `https://music.apple.com/profile/${handle}`;
    case 'soundcloud':
      return `https://soundcloud.com/${handle}`;
    case 'twitch':
      return `https://www.twitch.tv/${handle}`;
    case 'github':
      return `https://github.com/${handle}`;
    case 'facebook':
      return `https://www.facebook.com/${handle}`;
    case 'bluesky':
    case 'bsky':
      return `https://bsky.app/profile/${handle}`;
    case 'bandcamp': {
      const safeSubdomain = rawHandle.toLowerCase().replace(/[^a-z0-9-]/g, '');
      return safeSubdomain ? `https://${safeSubdomain}.bandcamp.com` : null;
    }
    case 'discord':
      return `https://discord.com/users/${handle}`;
    default: {
      const candidate = `https://${value}`;
      return isSafeHttpUrl(candidate) ? candidate : null;
    }
  }
}

export async function openSocialLink(platform: string, rawValue: string): Promise<void> {
  const value = rawValue.trim();
  if (!value) return;

  const targetUrl = resolveSocialUrl(platform, value);

  if (!targetUrl) {
    Alert.alert('Link inválido', `Verifique o endereço informado: ${value}`);
    return;
  }

  try {
    await Linking.openURL(targetUrl);
  } catch {
    try {
      await WebBrowser.openBrowserAsync(targetUrl);
    } catch {
      Alert.alert(
        'Não foi possível abrir o link',
        `Verifique o endereço informado: ${value}`
      );
    }
  }
}
