import { decodeDisplayText, safeSemanticKey } from '@/utils/text';
import {
  getFallbackImageUrl,
  getReleaseCoverUrl,
  getReleaseGroupCoverUrl,
} from './coverArt.service';
import { AppEvents, Storage } from './storage';

export { getFallbackImageUrl };

const MB_API_BASE = 'https://musicbrainz.org/ws/2';

const STORAGE_KEYS = {
  API_CACHE_PREFIX: 'musicpostr_mb_cache_v6_',
  TIMELINE_INTRO_PENDING: 'musicpostr_timeline_intro_pending_v1',
};

const API_CACHE_TTL = 1000 * 60 * 60 * 12; // 12 horas

export interface CatalogTrack {
  id: string;
  title: string;
  duration: number; // segundos
  artist: {
    id?: string;
    name: string;
  };
  album: {
    id: string;
    title: string;
    cover_medium: string;
    cover_big?: string;
  };
}

export interface AlbumUserReview {
  id: string | number;
  userId?: string;
  user: string;
  username?: string;
  avatar?: string;
  comment: string;
  rating: number;
  favoriteTrack?: string;
  date?: string;
  likes?: number;
  likedByMe?: boolean;
  commentsCount?: number;
}

export interface CatalogAlbum {
  id: string;
  releaseId?: string;
  title: string;
  cover_xl: string;
  cover_big: string;
  cover_medium: string;
  cover_small?: string;
  release_date: string;
  record_type: 'album' | 'ep' | 'single';
  genreName: string;
  label: string;
  artist: {
    id: string;
    name: string;
  };
  artistCountry?: string;
  communityRating: number;
  totalReviews: number;
  listenersCount: number;
  listenedByMe?: boolean;
  isFavorite?: boolean;
  reviews?: AlbumUserReview[];
  tracks?: {
    data: {
      id: string;
      title: string;
      duration: number;
    }[];
  };
}

export interface CatalogArtist {
  id: string;
  name: string;
  imageUrl: string;
  genre: string;
  country?: string;
  nbFans: number;
  type?: string;
  isSuperfan?: boolean;
}

export type FeedActivityType = 'review' | 'favorite' | 'follow_idol' | 'superfan' | 'list';

export interface FeedPostItem {
  id: string;
  userId?: string;
  reviewId?: string;
  activityType?: FeedActivityType;
  friendName: string;
  friendUsername: string;
  friendAvatar: string;
  authorIsPro?: boolean;
  albumTitle: string;
  artistName: string;
  albumCover: string;
  albumId: string;
  artistId?: string;
  artistGenre?: string;
  rating: number;
  comment: string;
  favoriteTrack?: string;
  timeAgo: string;
  likesCount: number;
  isLiked: boolean;
  isEdited?: boolean;
  comments: {
    id: string;
    userId?: string;
    parentCommentId?: string;
    isEdited?: boolean;
    author: string;
    avatar: string;
    text: string;
    time: string;
  }[];
}

export interface MyReviewRecord {
  id: string;
  albumId: string;
  albumTitle: string;
  artistName: string;
  coverUrl: string;
  rating: number;
  comment: string;
  favoriteTrack?: string;
  date: string;
  isEdited?: boolean;
  likesCount?: number;
  commentsCount?: number;
}

export interface FavoriteAlbumRecord {
  id: string;
  title: string;
  artist: string;
  cover: string;
  year?: string;
  rating: number;
}

export interface UserListRecord {
  id: string;
  title: string;
  count: number;
  description: string;
  createdAt: string;
  isDefault?: boolean;
  albums?: { id: string; title: string; artist?: string; cover: string }[];
}

export interface AlbumAward {
  id: string;
  ceremony: 'grammy' | 'vma' | 'billboard' | 'oscar' | 'brit';
  ceremonyName: string;
  awardName?: string;
  category: string;
  year: string;
  isWinner: boolean;
  result?: 'winner' | 'nominee';
  notes?: string;
  description?: string;
  logoUrl?: string;
}

export const CEREMONY_LOGOS: Record<string, string> = {
  grammy:
    'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b4/Grammy_Award_icon.svg/240px-Grammy_Award_icon.svg.png',
  vma: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/MTV_Video_Music_Awards_Logo.svg/300px-MTV_Video_Music_Awards_Logo.svg.png',
  billboard:
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Billboard_Music_Awards_Logo.svg/320px-Billboard_Music_Awards_Logo.svg.png',
  brit: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Brit_Awards_trophy_symbol.png/240px-Brit_Awards_trophy_symbol.png',
  oscar:
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7f/Academy_Award_trophy.svg/200px-Academy_Award_trophy.svg.png',
  ama: 'https://upload.wikimedia.org/wikipedia/en/thumb/8/80/American_Music_Awards_logo.svg/320px-American_Music_Awards_logo.svg.png',
  latin_grammy:
    'https://upload.wikimedia.org/wikipedia/en/thumb/1/15/Latin_Grammy_Awards_logo.svg/280px-Latin_Grammy_Awards_logo.svg.png',
};

const memoryApiCache = new Map<string, any>();
const inflightRequests = new Map<string, Promise<any>>();

export function subscribeAlbumsUpdated(listener: () => void): () => void {
  return AppEvents.on('musicpostr:albums-updated', listener);
}

export function notifyCatalogUpdated(): void {
  AppEvents.emit('musicpostr:albums-updated');
}

export function triggerTimelineIntroOnSignup(): void {
  try {
    Storage.setItem(STORAGE_KEYS.TIMELINE_INTRO_PENDING, 'true');
  } catch {
    // ignore
  }
}

export function consumeTimelineIntroOnce(): boolean {
  try {
    const val = Storage.getItem(STORAGE_KEYS.TIMELINE_INTRO_PENDING);
    if (val === 'true') {
      Storage.removeItem(STORAGE_KEYS.TIMELINE_INTRO_PENDING);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function readApiCache<T>(key: string): T | null {
  if (memoryApiCache.has(key)) {
    return memoryApiCache.get(key) as T;
  }
  try {
    const raw = Storage.getItem(STORAGE_KEYS.API_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: T; timestamp: number };
    if (Date.now() - parsed.timestamp > API_CACHE_TTL) {
      Storage.removeItem(STORAGE_KEYS.API_CACHE_PREFIX + key);
      return null;
    }
    memoryApiCache.set(key, parsed.data);
    return parsed.data;
  } catch {
    return null;
  }
}

function writeApiCache<T>(key: string, data: T): void {
  memoryApiCache.set(key, data);
  try {
    Storage.setItem(
      STORAGE_KEYS.API_CACHE_PREFIX + key,
      JSON.stringify({ data, timestamp: Date.now() })
    );
  } catch {
    // ignore
  }
}

async function mbFetchJson(pathAndQuery: string): Promise<any | null> {
  const cached = readApiCache<any>(pathAndQuery);
  if (cached) return cached;

  const existingPromise = inflightRequests.get(pathAndQuery);
  if (existingPromise) return existingPromise;

  const requestPromise = (async () => {
    const attemptFetch = async (): Promise<{ status: number; data: any | null }> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(`${MB_API_BASE}/${pathAndQuery}`, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'MusicpostrMobile/1.2.0 (https://musicpostr.com)',
          },
          signal: controller.signal,
        });
        if (!res.ok) return { status: res.status, data: null };
        const data = await res.json();
        return { status: res.status, data };
      } catch {
        return { status: 0, data: null };
      } finally {
        clearTimeout(timeoutId);
      }
    };

    try {
      let result = await attemptFetch();
      // MusicBrainz retorna 503/429 quando excede 1 req/s — aguarda e tenta novamente uma vez
      if (result.status === 503 || result.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 950));
        result = await attemptFetch();
      }
      if (result.data && !result.data.unavailable && !result.data.error) {
        writeApiCache(pathAndQuery, result.data);
      }
      return result.data;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(pathAndQuery);
    }
  })();

  inflightRequests.set(pathAndQuery, requestPromise);
  return requestPromise;
}

const GENRE_KEYWORDS: Record<string, string[]> = {
  Pop: ['pop', 'synth-pop', 'dance-pop', 'electropop', 'indie pop', 'art pop', 'teen pop'],
  Rock: [
    'rock',
    'alternative rock',
    'progressive rock',
    'hard rock',
    'classic rock',
    'post-punk',
    'metal',
    'punk',
  ],
  'Hip-Hop': ['hip hop', 'hip-hop', 'rap', 'trap', 'conscious hip hop', 'boom bap'],
  Eletrônica: [
    'electronic',
    'house',
    'techno',
    'electro',
    'edm',
    'ambient',
    'hyperpop',
    'dance',
    'drum and bass',
  ],
  Indie: ['indie', 'indie rock', 'shoegaze', 'dream pop', 'lo-fi', 'alternative', 'psychedelic'],
  'R&B': ['r&b', 'rnb', 'soul', 'neo-soul', 'contemporary r&b', 'funk'],
  'Samba e pagode': ['samba', 'pagode', 'mpb', 'bossa nova', 'choro', 'brazilian'],
};

function mapTagsToGenre(tags?: { name: string }[]): string {
  if (tags && tags.length > 0) {
    const joined = tags.map((t) => t.name.toLowerCase()).join(' ');
    for (const [genre, keywords] of Object.entries(GENRE_KEYWORDS)) {
      if (keywords.some((kw) => joined.includes(kw))) {
        return genre;
      }
    }
    return tags[0].name;
  }
  return 'Música';
}

function normalizeRecordType(
  primaryType?: string,
  secondaryTypes?: string[]
): 'album' | 'ep' | 'single' {
  const pt = (primaryType || '').toLowerCase();
  if (pt === 'ep') return 'ep';
  if (pt === 'single') return 'single';
  if (secondaryTypes?.some((s) => s.toLowerCase() === 'ep')) return 'ep';
  if (secondaryTypes?.some((s) => s.toLowerCase() === 'single')) return 'single';
  return 'album';
}

function formatArtistCredit(artistCredit?: any[]): { id: string; name: string } {
  if (!Array.isArray(artistCredit) || artistCredit.length === 0) {
    return { id: '', name: 'Artista Desconhecido' };
  }
  const firstArtist = artistCredit[0]?.artist || artistCredit[0];
  const fullName = artistCredit
    .map((ac) => (ac.name || ac.artist?.name || '') + (ac.joinphrase || ''))
    .join('')
    .trim();
  return {
    id: firstArtist?.id || '',
    name: fullName || firstArtist?.name || 'Artista',
  };
}

export function mapReleaseGroupToCatalogAlbum(rg: any): CatalogAlbum {
  const id = String(rg.id);
  const artist = formatArtistCredit(rg['artist-credit']);
  const recordType = normalizeRecordType(rg['primary-type'], rg['secondary-types']);
  const genreName = mapTagsToGenre(rg.tags || rg.genres);

  return {
    id,
    title: rg.title || 'Álbum',
    release_date: rg['first-release-date'] || rg.date || '',
    record_type: recordType,
    genreName,
    label: 'Oficial',
    artist,
    cover_xl: getReleaseGroupCoverUrl(id, '500'),
    cover_big: getReleaseGroupCoverUrl(id, '250'),
    cover_medium: getReleaseGroupCoverUrl(id, '250'),
    communityRating: 0,
    totalReviews: 0,
    listenersCount: 0,
    listenedByMe: false,
    isFavorite: false,
    reviews: [],
    tracks: { data: [] },
  };
}

const apiAlbumCache = new Map<string, CatalogAlbum>();

function mapDeezerAlbumItem(
  item: any,
  genreName: string,
  rankIndex: number,
  total: number
): CatalogAlbum {
  return {
    id: `dz-album-${item.id}`,
    title: String(item.title),
    cover_xl: item.cover_xl || item.cover_big || item.cover_medium || '',
    cover_big: item.cover_big || item.cover_medium || item.cover_xl || '',
    cover_medium: item.cover_medium || item.cover_big || item.cover_xl || '',
    cover_small: item.cover_small || item.cover_medium || '',
    artist: {
      id: item.artist?.id ? `dz-artist-${item.artist.id}` : '',
      name: item.artist?.name || 'Artista',
    },
    release_date: item.release_date || '',
    record_type: item.record_type === 'ep' ? 'ep' : 'album',
    genreName,
    label: 'Oficial',
    communityRating: 0,
    totalReviews: 0,
    listenersCount: Number(
      item.fans || (item.position ? (total + 1 - item.position) * 1000 : (total - rankIndex) * 500)
    ),
    listenedByMe: false,
    isFavorite: false,
    tracks: { data: [] },
    reviews: [],
  };
}

const DEEZER_GENRE_ID_MAP: Record<string, number> = {
  pop: 132,
  rock: 152,
  'hip-hop': 116,
  'hip hop': 116,
  rap: 116,
  trap: 116,
  'r&b': 165,
  rnb: 165,
  soul: 169,
  eletronica: 106,
  electronic: 106,
  dance: 113,
  jazz: 129,
  metal: 464,
  indie: 85,
  alternativo: 85,
  alternative: 85,
  mpb: 75,
  brasileira: 75,
  brasil: 75,
  samba: 75,
  pagode: 75,
  sertanejo: 75,
  funk: 75,
  reggae: 144,
  classica: 98,
  classical: 98,
  latina: 197,
  latin: 197,
  folk: 466,
  blues: 153,
  country: 84,
  'k-pop': 132,
  kpop: 132,
};

const ITUNES_GENRE_ID_MAP: Record<string, number> = {
  pop: 14,
  rock: 21,
  'hip-hop': 18,
  'hip hop': 18,
  rap: 18,
  trap: 18,
  'r&b': 15,
  rnb: 15,
  soul: 15,
  eletronica: 7,
  electronic: 7,
  dance: 17,
  jazz: 11,
  metal: 1153,
  punk: 1006,
  indie: 20,
  alternativo: 20,
  alternative: 20,
  mpb: 1122,
  brasileira: 1122,
  brasil: 1122,
  samba: 1122,
  pagode: 1122,
  'bossa nova': 1122,
  sertanejo: 1122,
  funk: 1122,
  reggae: 24,
  classica: 5,
  classical: 5,
  latina: 12,
  latin: 12,
  folk: 10,
  blues: 2,
  country: 6,
  'k-pop': 51,
  kpop: 51,
};

const STRICTLY_BRAZILIAN_GENRES = new Set([
  'mpb',
  'brasileira',
  'brasil',
  'samba',
  'pagode',
  'bossa nova',
  'sertanejo',
  'funk',
  'forro',
  'axe',
  'piseiro',
  'arrocha',
]);

function normalizeGenreLookupKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export type RankingRegionScope = 'international' | 'local';

const LOCAL_BR_KEYWORDS = [
  'mpb',
  'brasil',
  'brasileir',
  'sertanejo',
  'pagode',
  'samba',
  'bossa',
  'forro',
  'axe',
  'funk',
  'piseiro',
  'arrocha',
  'nacional',
  'baile funk',
  'som livre',
  'deckdisc',
  'kondzilla',
  'biscoito fino',
  '30praum',
  'mainstreet',
  'lab fantasma',
  'gr6',
  'love funk',
];

const KNOWN_BRAZILIAN_ARTISTS = [
  'anitta',
  'luisa sonza',
  'pabllo vittar',
  'jao',
  'iza',
  'liniker',
  'ludmilla',
  'gloria groove',
  'matue',
  'teto',
  'wiu',
  'veigh',
  'bk',
  'djonga',
  'emicida',
  'criolo',
  'racionais',
  'filipe ret',
  'l7nnon',
  'orochi',
  'baco exu do blues',
  'caetano veloso',
  'gilberto gil',
  'chico buarque',
  'gal costa',
  'elis regina',
  'tim maia',
  'jorge ben',
  'djavan',
  'marisa monte',
  'milton nascimento',
  'rita lee',
  'legiao urbana',
  'charlie brown',
  'pitty',
  'los hermanos',
  'titas',
  'paralamas',
  'skank',
  'jota quest',
  'sepultura',
  'angra',
  'henrique & juliano',
  'henrique e juliano',
  'jorge & mateus',
  'jorge e mateus',
  'gusttavo lima',
  'marilia mendonca',
  'ana castela',
  'ze neto',
  'maiara',
  'luan santana',
  'chitaozinho',
  'menos e mais',
  'thiaguinho',
  'pericles',
  'ferrugem',
  'sorriso maroto',
  'zeca pagodinho',
  'alcione',
  'exaltasamba',
  'seu jorge',
  'marina sena',
  'duda beat',
  'rubel',
  'lagum',
  'melim',
  'anavitoria',
  'vitor kley',
  'nando reis',
  'alceu valenca',
  'elba ramalho',
  'ivete sangalo',
  'claudia leitte',
  'wesley safadao',
  'joao gomes',
  'nattan',
  'ze vaqueiro',
  'mc hariel',
  'mc ryan',
  'mc ig',
  'mc daniel',
  'mc kevin',
  'mc cabelinho',
  'pedro sampaio',
  'alok',
  'vintage culture',
  'belchior',
  'raul seixas',
  'cazuza',
  'cassia eller',
  'lulu santos',
  'roberto carlos',
  'baianasystem',
  'planet hemp',
  'o rappa',
  'natiruts',
  'maneva',
  'armandinho',
  'nx zero',
  'fresno',
  'cpm 22',
  'raimundos',
  'turma do pagode',
  'dilsinho',
  'mumuzinho',
  'pixote',
  'simone mendes',
  'carol biazin',
  'urias',
  'duquesa',
  'ajuliacosta',
  'kayblack',
  'tz da coronel',
  'poze do rodo',
  'oruam',
  'xama',
  'don l',
  'rashid',
  'projota',
  'hungria',
  'tribo da periferia',
  'sabotage',
  'ze ramalho',
  'luiz gonzaga',
  'tom jobim',
  'vinicius de moraes',
  'joao gilberto',
  'cartola',
  'maria bethania',
  'ney matogrosso',
  'novos baianos',
  'secos & molhados',
  'os mutantes',
  'terno rei',
  'o terno',
  'tim bernardes',
  'jovem dionisio',
  'dennis dj',
  'mc livinho',
  'mc pedrinho',
  'mc paiva',
  'mc ph',
  'kevinho',
  'chico science',
  'nacao zumbi',
  'maria gadu',
  'ana carolina',
  'vanessa da mata',
  'delacruz',
  'luccas carlos',
  'engenheiros do hawaii',
  'barao vermelho',
  'kid abelha',
  'capital inicial',
  'bruno & marrone',
  'matheus & kauan',
  'hugo & guilherme',
  'murilo huff',
  'lauana prado',
  'gustavo mioto',
  'mari fernandez',
  'xand aviao',
  'calcinha preta',
  'leo santana',
  'daniela mercury',
];

export function isLocalBrazilianAlbum(album: CatalogAlbum): boolean {
  const country = normalizeGenreLookupKey(album.artistCountry || '');
  if (country === 'br' || country === 'brasil' || country === 'brazil') {
    return true;
  }

  const genre = normalizeGenreLookupKey(album.genreName || '');
  const label = normalizeGenreLookupKey(album.label || '');
  if (LOCAL_BR_KEYWORDS.some((kw) => genre.includes(kw) || label.includes(kw))) {
    return true;
  }

  const artistName = normalizeGenreLookupKey(album.artist?.name || '');
  if (
    artistName &&
    KNOWN_BRAZILIAN_ARTISTS.some(
      (brArtist) =>
        artistName === brArtist ||
        artistName.startsWith(`${brArtist} `) ||
        artistName.includes(` ${brArtist}`) ||
        artistName.includes(`${brArtist},`) ||
        artistName.includes(`${brArtist} &`)
    )
  ) {
    return true;
  }

  return false;
}

const RANKING_CACHE_TTL_MS = 1000 * 60 * 5; // 5 minutos
const rankingMemoryCache = new Map<string, { data: CatalogAlbum[]; cachedAt: number }>();

function getRankingCache(key: string): CatalogAlbum[] | null {
  const entry = rankingMemoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > RANKING_CACHE_TTL_MS) {
    rankingMemoryCache.delete(key);
    return null;
  }
  return entry.data;
}

function setRankingCache(key: string, data: CatalogAlbum[]): void {
  if (data.length === 0) return;
  rankingMemoryCache.set(key, { data, cachedAt: Date.now() });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 5500): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function upgradeItunesArtworkUrl(rawUrl: string | undefined, size: number): string {
  if (!rawUrl) return '';
  const suffix = size <= 400 ? `${size}x${size}bb-80` : `${size}x${size}bb`;
  return rawUrl.replace(/\/\d+x\d+bb(?:-\d+)?(\.[a-z0-9]+)$/i, `/${suffix}$1`);
}

function cleanCopyrightLabel(raw?: string): string {
  if (!raw) return 'Oficial';
  const cleaned = raw
    .replace(/^[℗©(P)(C)\s0-9-]+/i, '')
    .split(/\s*[,;|]\s*|\s+under\s+exclusive\s+license\s+/i)[0]
    .trim();
  return cleaned || 'Oficial';
}

function isBlockedCompilationArtist(artistName: string): boolean {
  const norm = normalizeGenreLookupKey(artistName);
  return (
    !norm ||
    norm === 'various artists' ||
    norm === 'varios artistas' ||
    norm === 'unknown' ||
    norm === '[unknown]'
  );
}

function buildAlbumDedupKey(title: string, artistName: string): string {
  return `${normalizeGenreLookupKey(title)}::${normalizeGenreLookupKey(artistName)}`;
}

async function fetchAppleMostPlayedAlbums(
  country: 'us' | 'br',
  limit = 50,
  forceRefresh = false
): Promise<CatalogAlbum[]> {
  const safeLimit = Math.min(Math.max(limit, 10), 100);
  const cacheKey = `apple_mp_${country}_${safeLimit}`;
  if (!forceRefresh) {
    const cached = getRankingCache(cacheKey);
    if (cached) return cached;
  }

  const endpoints = [
    `https://rss.marketingtools.apple.com/api/v2/${country}/music/most-played/${safeLimit}/albums.json`,
    `https://rss.applemarketingtools.com/api/v2/${country}/music/most-played/${safeLimit}/albums.json`,
  ];

  for (const url of endpoints) {
    const json = await fetchJsonWithTimeout(url, 5500);
    const results: any[] = Array.isArray(json?.feed?.results)
      ? json.feed.results
      : [];
    if (results.length === 0) continue;

    const mapped: CatalogAlbum[] = [];
    for (let idx = 0; idx < results.length; idx++) {
      const item = results[idx];
      if (!item?.id || !item?.name) continue;
      const artistName = String(item.artistName || 'Artista').trim();
      if (isBlockedCompilationArtist(artistName)) continue;

      const rawGenres: any[] = Array.isArray(item.genres) ? item.genres : [];
      const pickedGenre =
        rawGenres.find((g) => {
          const n = normalizeGenreLookupKey(String(g?.name || ''));
          return n && n !== 'music' && n !== 'musica';
        })?.name ||
        rawGenres[0]?.name ||
        (country === 'br' ? 'Brasil' : 'Popular');

      const coverSmall = String(item.artworkUrl100 || '');
      const coverMedium = upgradeItunesArtworkUrl(coverSmall, 200) || coverSmall;
      const coverBig = upgradeItunesArtworkUrl(coverSmall, 400) || coverMedium;

      const alb: CatalogAlbum = {
        id: `it-album-${item.id}`,
        title: decodeDisplayText(item.name) || String(item.name).trim(),
        cover_xl: coverBig,
        cover_big: coverBig,
        cover_medium: coverMedium,
        cover_small: coverSmall,
        artist: {
          id: `dz-name-${encodeURIComponent(decodeDisplayText(artistName))}`,
          name: decodeDisplayText(artistName) || artistName,
        },
        artistCountry: country === 'br' ? 'BR' : 'US',
        release_date: String(item.releaseDate || '').slice(0, 10),
        record_type: 'album',
        genreName: String(pickedGenre),
        label: 'Oficial',
        communityRating: 0,
        totalReviews: 0,
        listenersCount: Math.max(1000, (results.length - idx) * 2500),
        listenedByMe: false,
        isFavorite: false,
        tracks: { data: [] },
        reviews: [],
      };
      apiAlbumCache.set(alb.id, alb);
      mapped.push(alb);
    }
    if (mapped.length > 0) {
      setRankingCache(cacheKey, mapped);
      return mapped;
    }
  }
  return [];
}

async function fetchItunesRssTopAlbums(
  country: 'us' | 'br',
  limit = 50,
  genreId?: number,
  forceRefresh = false
): Promise<CatalogAlbum[]> {
  const safeLimit = Math.min(Math.max(limit, 10), 100);
  const cacheKey = `itunes_rss_${country}_${safeLimit}_${genreId || 'all'}`;
  if (!forceRefresh) {
    const cached = getRankingCache(cacheKey);
    if (cached) return cached;
  }

  const genreSegment = genreId ? `/genre=${genreId}` : '';
  const json = await fetchJsonWithTimeout(
    `https://itunes.apple.com/${country}/rss/topalbums/limit=${safeLimit}${genreSegment}/json`,
    5500
  );
  if (!json) return [];

  const rawEntries = json?.feed?.entry;
  const entries: any[] = Array.isArray(rawEntries)
    ? rawEntries
    : rawEntries
      ? [rawEntries]
      : [];

  const mapped: CatalogAlbum[] = [];
  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    const albumId = entry?.id?.attributes?.['im:id'];
    const title = entry?.['im:name']?.label;
    if (!albumId || !title) continue;

    const artistName = String(entry?.['im:artist']?.label || 'Artista').trim();
    if (isBlockedCompilationArtist(artistName)) continue;

    const imgs: any[] = Array.isArray(entry?.['im:image'])
      ? entry['im:image']
      : [];
    const largestImg = String(imgs[imgs.length - 1]?.label || '');
    const coverSmall = String(imgs[0]?.label || largestImg);
    const coverMedium = upgradeItunesArtworkUrl(largestImg, 200) || largestImg;
    const coverBig = upgradeItunesArtworkUrl(largestImg, 400) || coverMedium;

    const genreLabel =
      entry?.category?.attributes?.label ||
      (country === 'br' ? 'Brasil' : 'Popular');
    const releaseDate = String(entry?.['im:releaseDate']?.label || '').slice(0, 10);
    const label = cleanCopyrightLabel(entry?.rights?.label);

    const alb: CatalogAlbum = {
      id: `it-album-${albumId}`,
      title: String(title).trim(),
      cover_xl: coverBig,
      cover_big: coverBig,
      cover_medium: coverMedium,
      cover_small: coverSmall,
      artist: {
        id: `dz-name-${encodeURIComponent(artistName)}`,
        name: artistName,
      },
      artistCountry: country === 'br' ? 'BR' : 'US',
      release_date: releaseDate,
      record_type: 'album',
      genreName: String(genreLabel),
      label,
      communityRating: 0,
      totalReviews: 0,
      listenersCount: Math.max(1000, (entries.length - idx) * 2000),
      listenedByMe: false,
      isFavorite: false,
      tracks: { data: [] },
      reviews: [],
    };
    apiAlbumCache.set(alb.id, alb);
    mapped.push(alb);
  }
  if (mapped.length > 0) {
    setRankingCache(cacheKey, mapped);
  }
  return mapped;
}

async function fetchItunesSearchAlbums(
  term: string,
  country: 'us' | 'br',
  limit = 50,
  fallbackGenre?: string
): Promise<CatalogAlbum[]> {
  const q = term.trim();
  if (!q) return [];
  const safeLimit = Math.min(Math.max(limit, 5), 50);
  const json = await fetchJsonWithTimeout(
    `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&media=music&entity=album&limit=${safeLimit}`,
    5500
  );
  if (!json) return [];

  const results: any[] = Array.isArray(json?.results) ? json.results : [];
  const mapped: CatalogAlbum[] = [];
  for (let idx = 0; idx < results.length; idx++) {
    const item = results[idx];
    if (!item?.collectionId || !item?.collectionName) continue;
    const artistName = String(item.artistName || 'Artista').trim();
    if (isBlockedCompilationArtist(artistName)) continue;

    const coverSmall = String(item.artworkUrl100 || item.artworkUrl60 || '');
    const coverMedium = upgradeItunesArtworkUrl(coverSmall, 200) || coverSmall;
    const coverBig = upgradeItunesArtworkUrl(coverSmall, 400) || coverMedium;
    const trackCount = Number(item.trackCount || 0);

    const alb: CatalogAlbum = {
      id: `it-album-${item.collectionId}`,
      title: String(item.collectionName).trim(),
      cover_xl: coverBig,
      cover_big: coverBig,
      cover_medium: coverMedium,
      cover_small: coverSmall,
      artist: {
        id: `dz-name-${encodeURIComponent(artistName)}`,
        name: artistName,
      },
      artistCountry: country === 'br' ? 'BR' : 'US',
      release_date: String(item.releaseDate || '').slice(0, 10),
      record_type: trackCount > 0 && trackCount <= 5 ? 'ep' : 'album',
      genreName: String(item.primaryGenreName || fallbackGenre || (country === 'br' ? 'Brasil' : 'Música')),
      label: cleanCopyrightLabel(item.copyright),
      communityRating: 0,
      totalReviews: 0,
      listenersCount: Math.max(500, (results.length - idx) * 1200),
      listenedByMe: false,
      isFavorite: false,
      tracks: { data: [] },
      reviews: [],
    };
    apiAlbumCache.set(alb.id, alb);
    mapped.push(alb);
  }
  return mapped;
}

export async function searchAlbumsForRankingFromApi(
  query: string,
  region: RankingRegionScope = 'international',
  limit = 30
): Promise<CatalogAlbum[]> {
  const q = query.trim();
  if (!q) return [];
  const country: 'us' | 'br' = region === 'local' ? 'br' : 'us';

  const itunesResults = await fetchItunesSearchAlbums(q, country, limit);
  if (itunesResults.length > 0) {
    return itunesResults.slice(0, limit);
  }

  try {
    const res = await fetch(
      `https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=${limit}`
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list: any[] = Array.isArray(json?.data) ? json.data : [];
    return list
      .filter((item) => item && item.id && item.title)
      .map((item, idx) => {
        const mapped = mapDeezerAlbumItem(
          item,
          region === 'local' ? 'Brasil' : 'Música',
          idx,
          limit
        );
        apiAlbumCache.set(mapped.id, mapped);
        return mapped;
      });
  } catch {
    return [];
  }
}

export async function fetchPopularAlbumsFromApi(
  limit = 50,
  region: RankingRegionScope = 'international',
  forceRefresh = false
): Promise<CatalogAlbum[]> {
  const cacheKey = `popular_${region}_${limit}`;
  if (!forceRefresh) {
    const cached = getRankingCache(cacheKey);
    if (cached) return cached;
  }

  try {
    if (region === 'international') {
      const usMostPlayed = await fetchAppleMostPlayedAlbums('us', limit, forceRefresh);
      if (usMostPlayed.length > 0) {
        const result = usMostPlayed.slice(0, limit);
        setRankingCache(cacheKey, result);
        return result;
      }
      const usRss = await fetchItunesRssTopAlbums('us', limit, undefined, forceRefresh);
      if (usRss.length > 0) {
        const result = usRss.slice(0, limit);
        setRankingCache(cacheKey, result);
        return result;
      }
    } else {
      const [brMostPlayed, brBrazilianRss, usMostPlayed] = await Promise.all([
        fetchAppleMostPlayedAlbums('br', limit, forceRefresh),
        fetchItunesRssTopAlbums('br', limit, 1122, forceRefresh),
        fetchAppleMostPlayedAlbums('us', 50, false),
      ]);

      const usKeys = new Set<string>();
      const usIds = new Set<string>();
      for (const alb of usMostPlayed) {
        usIds.add(alb.id);
        usKeys.add(buildAlbumDedupKey(alb.title, alb.artist.name));
      }

      const collected: CatalogAlbum[] = [];
      const seenIds = new Set<string>();
      const seenKeys = new Set<string>();

      const appendUnique = (items: CatalogAlbum[], excludeUsOverlap: boolean) => {
        for (const alb of items) {
          const dedupKey = buildAlbumDedupKey(alb.title, alb.artist.name);
          if (seenIds.has(alb.id) || seenKeys.has(dedupKey)) continue;
          if (excludeUsOverlap && (usIds.has(alb.id) || usKeys.has(dedupKey))) continue;
          seenIds.add(alb.id);
          seenKeys.add(dedupKey);
          collected.push({ ...alb, artistCountry: 'BR' });
          if (collected.length >= limit) break;
        }
      };

      appendUnique(brMostPlayed, true);
      appendUnique(brBrazilianRss, false);

      if (collected.length > 0) {
        const result = collected.slice(0, limit);
        setRankingCache(cacheKey, result);
        return result;
      }
    }

    const chartGenreId = region === 'local' ? 75 : 0;
    const json = await fetchJsonWithTimeout(
      `https://api.deezer.com/chart/${chartGenreId}/albums?limit=${limit}`,
      5500
    );
    const list: any[] = Array.isArray(json?.data) ? json.data : [];

    const mapped: CatalogAlbum[] = list
      .filter((item) => item && item.id && item.title)
      .map((item, idx) =>
        mapDeezerAlbumItem(
          item,
          region === 'local' ? 'Brasil' : 'Popular',
          idx,
          limit
        )
      );

    for (const alb of mapped) {
      apiAlbumCache.set(alb.id, alb);
    }
    setRankingCache(cacheKey, mapped);
    return mapped;
  } catch {
    return [];
  }
}

export async function fetchTopAlbumsByGenreFromApi(
  genreName: string,
  limit = 50,
  region: RankingRegionScope = 'international',
  forceRefresh = false
): Promise<CatalogAlbum[]> {
  const key = normalizeGenreLookupKey(genreName);
  const cacheKey = `genre_${region}_${key}_${limit}`;
  if (!forceRefresh) {
    const cached = getRankingCache(cacheKey);
    if (cached) return cached;
  }

  const itunesGenreId = ITUNES_GENRE_ID_MAP[key];
  const dzGenreId = DEEZER_GENRE_ID_MAP[key];
  const isStrictlyBrGenre = STRICTLY_BRAZILIAN_GENRES.has(key);

  const collected: CatalogAlbum[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  const appendAlbums = (items: CatalogAlbum[], excludeKeys?: Set<string>) => {
    for (const alb of items) {
      const dedupKey = buildAlbumDedupKey(alb.title, alb.artist.name);
      if (seenIds.has(alb.id) || seenKeys.has(dedupKey)) continue;
      if (excludeKeys && excludeKeys.has(dedupKey)) continue;
      seenIds.add(alb.id);
      seenKeys.add(dedupKey);
      collected.push(alb);
      if (collected.length >= limit) break;
    }
  };

  try {
    if (region === 'local') {
      if (isStrictlyBrGenre) {
        const [brSearch, brBrazilianRss] = await Promise.all([
          fetchItunesSearchAlbums(genreName, 'br', limit, genreName),
          fetchItunesRssTopAlbums('br', limit, 1122, forceRefresh),
        ]);
        appendAlbums(brSearch);
        const matchingFromRss = brBrazilianRss.filter((alb) =>
          normalizeGenreLookupKey(alb.genreName).includes(key)
        );
        appendAlbums(matchingFromRss);
        appendAlbums(brBrazilianRss);
      } else {
        const [brSearch, brRss, usRss] = await Promise.all([
          fetchItunesSearchAlbums(`${genreName} brasil`, 'br', limit, genreName),
          itunesGenreId
            ? fetchItunesRssTopAlbums('br', 50, itunesGenreId, forceRefresh)
            : Promise.resolve([]),
          itunesGenreId
            ? fetchItunesRssTopAlbums('us', 50, itunesGenreId, false)
            : Promise.resolve([]),
        ]);
        const usOverlap = new Set(
          usRss.map((a) => buildAlbumDedupKey(a.title, a.artist.name))
        );
        appendAlbums(brSearch);
        appendAlbums(brRss, usOverlap);
      }
    } else {
      const [usRss, usSearch] = await Promise.all([
        itunesGenreId && itunesGenreId !== 1122
          ? fetchItunesRssTopAlbums('us', limit, itunesGenreId, forceRefresh)
          : Promise.resolve([]),
        fetchItunesSearchAlbums(genreName, 'us', 35, genreName),
      ]);
      appendAlbums(usRss);
      appendAlbums(usSearch);

      if (collected.length < 15 && dzGenreId) {
        const chartJson = await fetchJsonWithTimeout(
          `https://api.deezer.com/chart/${dzGenreId}/albums?limit=${limit}`,
          5000
        );
        if (Array.isArray(chartJson?.data)) {
          const mapped = chartJson.data
            .filter((item: any) => item && item.id && item.title)
            .map((item: any, idx: number) => {
              const alb = mapDeezerAlbumItem(item, genreName, idx, limit);
              apiAlbumCache.set(alb.id, alb);
              return alb;
            });
          appendAlbums(mapped);
        }
      }
    }
  } catch {
    // ignore
  }

  const result = collected.slice(0, limit);
  setRankingCache(cacheKey, result);
  return result;
}

export async function fetchNewAlbumReleasesFromApi(
  limit = 50,
  region: RankingRegionScope = 'international',
  genreName?: string,
  forceRefresh = false
): Promise<CatalogAlbum[]> {
  const cleanGenre = genreName && genreName !== 'Todos' ? genreName.trim() : '';
  const genreKey = cleanGenre ? normalizeGenreLookupKey(cleanGenre) : '';
  const cacheKey = `releases_${region}_${genreKey || 'all'}_${limit}`;
  if (!forceRefresh) {
    const cached = getRankingCache(cacheKey);
    if (cached) return cached;
  }

  const itunesGenreId = genreKey ? ITUNES_GENRE_ID_MAP[genreKey] : undefined;
  const isStrictlyBrGenre = genreKey ? STRICTLY_BRAZILIAN_GENRES.has(genreKey) : false;
  const currentYear = new Date().getFullYear();
  const prevYear = currentYear - 1;

  const collected: CatalogAlbum[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  const pushUnique = (items: CatalogAlbum[], excludeKeys?: Set<string>) => {
    for (const alb of items) {
      const dedupKey = buildAlbumDedupKey(alb.title, alb.artist.name);
      if (seenIds.has(alb.id) || seenKeys.has(dedupKey)) continue;
      if (excludeKeys && excludeKeys.has(dedupKey)) continue;
      seenIds.add(alb.id);
      seenKeys.add(dedupKey);
      collected.push(alb);
    }
  };

  try {
    if (region === 'local') {
      if (cleanGenre) {
        const [brYearSearch, brGenreRss, usGenreRss] = await Promise.all([
          fetchItunesSearchAlbums(
            isStrictlyBrGenre ? `${cleanGenre} ${currentYear}` : `${cleanGenre} brasil ${currentYear}`,
            'br',
            35,
            cleanGenre
          ),
          itunesGenreId
            ? fetchItunesRssTopAlbums('br', 50, isStrictlyBrGenre ? 1122 : itunesGenreId, forceRefresh)
            : Promise.resolve([]),
          !isStrictlyBrGenre && itunesGenreId
            ? fetchItunesRssTopAlbums('us', 50, itunesGenreId, false)
            : Promise.resolve([]),
        ]);
        const usOverlap = new Set(
          usGenreRss.map((a) => buildAlbumDedupKey(a.title, a.artist.name))
        );
        pushUnique(brYearSearch, usOverlap);
        pushUnique(brGenreRss, usOverlap);
      } else {
        // Reaproveita o cache dos storefronts BR/US + 1 busca leve do ano atual
        const [brBrazilianRss, brMostPlayed, usMostPlayed, brYearSearch] =
          await Promise.all([
            fetchItunesRssTopAlbums('br', 50, 1122, forceRefresh),
            fetchAppleMostPlayedAlbums('br', 50, forceRefresh),
            fetchAppleMostPlayedAlbums('us', 50, false),
            fetchItunesSearchAlbums(`brasil ${currentYear}`, 'br', 30, 'Brasil'),
          ]);

        const usOverlap = new Set(
          usMostPlayed.map((a) => buildAlbumDedupKey(a.title, a.artist.name))
        );
        pushUnique(brBrazilianRss);
        pushUnique(brMostPlayed, usOverlap);
        pushUnique(brYearSearch, usOverlap);
      }
    } else {
      if (cleanGenre) {
        const [usGenreRss, usYearSearch] = await Promise.all([
          itunesGenreId && itunesGenreId !== 1122
            ? fetchItunesRssTopAlbums('us', 50, itunesGenreId, forceRefresh)
            : Promise.resolve([]),
          fetchItunesSearchAlbums(`${cleanGenre} ${currentYear}`, 'us', 35, cleanGenre),
        ]);
        pushUnique(usGenreRss);
        pushUnique(usYearSearch);
      } else {
        // Reaproveita o cache do storefront US + RSS Top 50 US
        const [usMostPlayed, usTopRss] = await Promise.all([
          fetchAppleMostPlayedAlbums('us', 50, forceRefresh),
          fetchItunesRssTopAlbums('us', 50, undefined, forceRefresh),
        ]);
        pushUnique(usMostPlayed);
        pushUnique(usTopRss);
      }
    }

    if (collected.length > 0) {
      const validDated = collected
        .filter((alb) => /^\d{4}/.test(alb.release_date || ''))
        .sort((a, b) => String(b.release_date || '').localeCompare(String(a.release_date || '')));
      const undated = collected.filter((alb) => !/^\d{4}/.test(alb.release_date || ''));

      const minRecentYear = String(prevYear);
      const recent = validDated.filter((alb) => alb.release_date >= minRecentYear);
      const older = validDated.filter((alb) => alb.release_date < minRecentYear);

      const ordered = [...recent, ...older, ...undated].slice(0, limit);
      setRankingCache(cacheKey, ordered);
      return ordered;
    }
  } catch {
    // fallback para MusicBrainz
  }

  return fetchNewReleasesFromMusicBrainz(limit, region);
}

export async function fetchNewReleasesFromMusicBrainz(
  limit = 12,
  region: RankingRegionScope = 'international'
): Promise<CatalogAlbum[]> {
  const currentYear = new Date().getFullYear();
  const minYear = Math.max(2024, currentYear - 2);
  const countryClause =
    region === 'local'
      ? ' AND country:BR'
      : ' AND (country:US OR country:GB OR country:XW)';

  const query = `status:official AND primarytype:album AND date:[${minYear}-01-01 TO ${currentYear}-12-31]${countryClause} NOT artist:"Various Artists"`;
  const data = await mbFetchJson(
    `release?query=${encodeURIComponent(query)}&limit=24&fmt=json`
  );

  const results: CatalogAlbum[] = [];
  const seenReleaseGroups = new Set<string>();

  if (data && Array.isArray(data.releases) && data.releases.length > 0) {
    const sortedReleases = [...data.releases].sort((a, b) => {
      const aArt = a['cover-art-archive']?.artwork ? 1 : 0;
      const bArt = b['cover-art-archive']?.artwork ? 1 : 0;
      if (bArt !== aArt) return bArt - aArt;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });

    for (const rel of sortedReleases) {
      const rgId = rel['release-group']?.id || rel.id;
      if (!rgId || seenReleaseGroups.has(rgId)) continue;

      const artist = formatArtistCredit(rel['artist-credit']);
      if (
        !artist.name ||
        artist.name.toLowerCase().includes('various artists') ||
        artist.name.toLowerCase().includes('[unknown]')
      ) {
        continue;
      }

      seenReleaseGroups.add(rgId);
      const hasReleaseArtwork = rel['cover-art-archive']?.artwork === true;
      const cover250 = hasReleaseArtwork
        ? getReleaseCoverUrl(rel.id, '250')
        : getReleaseGroupCoverUrl(rgId, '250');
      const cover500 = hasReleaseArtwork
        ? getReleaseCoverUrl(rel.id, '500')
        : getReleaseGroupCoverUrl(rgId, '500');

      const labelInfo = rel['label-info']?.[0]?.label?.name || 'Oficial';

      results.push({
        id: String(rgId),
        releaseId: rel.id,
        title: rel.title || 'Álbum',
        release_date: rel.date || `${currentYear}`,
        record_type: normalizeRecordType(rel['release-group']?.['primary-type']),
        genreName: 'Música',
        label: labelInfo,
        artist,
        cover_xl: cover500,
        cover_big: cover250,
        cover_medium: cover250,
        communityRating: 0,
        totalReviews: 0,
        listenersCount: 0,
        listenedByMe: false,
        isFavorite: false,
        reviews: [],
        tracks: { data: [] },
      });

      if (results.length >= limit) break;
    }
  }

  return results;
}

export async function searchAlbumsInMusicBrainz(
  query: string,
  limit = 15,
  offset = 0
): Promise<{ albums: CatalogAlbum[]; total: number }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { albums: [], total: 0 };
  }

  const data = await mbFetchJson(
    `release-group?query=${encodeURIComponent(trimmed)}&limit=${limit}&offset=${offset}&fmt=json`
  );

  if (!data || !Array.isArray(data['release-groups'])) {
    return { albums: [], total: 0 };
  }

  const mapped = data['release-groups'].map((rg: any) => mapReleaseGroupToCatalogAlbum(rg));

  return {
    albums: mapped,
    total: typeof data.count === 'number' ? data.count : mapped.length,
  };
}

export async function searchArtistsInMusicBrainz(
  query: string,
  limit = 18,
  offset = 0
): Promise<{ artists: CatalogArtist[]; total: number }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { artists: [], total: 0 };
  }

  const blockedNames = new Set([
    'various artists',
    'unknown',
    '[unknown]',
    'various',
    'none',
    'anonymous',
    'vários artistas',
    'varios artistas',
    'artista desconhecido',
  ]);
  const noiseArtistRegex = /\b(karaoke|tribute|made famous by|in the style of|lullaby)\b/i;

  const normalizeName = (raw: string) => safeSemanticKey(raw);

  const normQuery = normalizeName(trimmed);

  // Busca em paralelo no Deezer (com contagem real `nb_album > 0`) e no MusicBrainz (metadados editoriais)
  const [dzJson, mbData] = await Promise.all([
    fetchJsonWithTimeout(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(trimmed)}&limit=25`,
      5000
    ),
    mbFetchJson(
      `artist?query=${encodeURIComponent(trimmed)}&limit=${limit}&offset=${offset}&fmt=json`
    ).catch(() => null),
  ]);

  // 1. Filtra artistas oficiais do Deezer com pelo menos 1 obra publicada (`nb_album > 0`)
  const dzRawList: any[] = Array.isArray(dzJson?.data) ? dzJson.data : [];
  const dzPublishedByName = new Map<string, any>();

  for (const dz of dzRawList) {
    const name = String(dz?.name || '').trim();
    const lower = name.toLowerCase();
    if (!name || blockedNames.has(lower) || noiseArtistRegex.test(name)) continue;
    const nbAlbum = Number(dz?.nb_album || 0);
    if (nbAlbum <= 0) continue; // Elimina artistas sem nenhuma obra publicada

    const key = normalizeName(name);
    if (!key) continue;
    const existing = dzPublishedByName.get(key);
    if (!existing || Number(dz.nb_fan || 0) > Number(existing.nb_fan || 0)) {
      dzPublishedByName.set(key, dz);
    }
  }

  // 2. Processa candidatos do MusicBrainz, mantendo SOMENTE quem tem obra publicada confirmada
  const mbRawList: any[] = Array.isArray(mbData?.artists) ? mbData.artists : [];
  const mbCandidatesByName = new Map<string, any>();

  for (const artist of mbRawList) {
    const name = String(artist?.name || '').trim();
    const lower = name.toLowerCase();
    if (!name || name.startsWith('[') || blockedNames.has(lower) || noiseArtistRegex.test(name)) {
      continue;
    }
    const key = normalizeName(name);
    if (!key) continue;
    const prev = mbCandidatesByName.get(key);
    const curScore =
      Number(artist.score || 0) +
      (Array.isArray(artist.tags) ? artist.tags.length * 3 : 0) +
      (artist.country ? 5 : 0) +
      (artist.type ? 4 : 0);
    const prevScore = prev
      ? Number(prev.score || 0) +
        (Array.isArray(prev.tags) ? prev.tags.length * 3 : 0) +
        (prev.country ? 5 : 0) +
        (prev.type ? 4 : 0)
      : -1;
    if (!prev || curScore > prevScore) {
      mbCandidatesByName.set(key, artist);
    }
  }

  // Verifica no máximo 3 candidatos fortes do MusicBrainz que não apareceram no Deezer para confirmar que têm release-groups publicados
  const unmatchedStrongMb = Array.from(mbCandidatesByName.entries())
    .filter(([key, art]) => {
      if (dzPublishedByName.has(key)) return false;
      const score = Number(art.score || 0);
      const hasMeta = Boolean(art.type && (art.country || (Array.isArray(art.tags) && art.tags.length > 0)));
      return score >= 90 && hasMeta;
    })
    .slice(0, 3);

  const verifiedUnmatchedKeys = new Set<string>();
  if (unmatchedStrongMb.length > 0) {
    const checks = await Promise.all(
      unmatchedStrongMb.map(async ([key, art]) => {
        const rgRes = await mbFetchJson(
          `release-group?artist=${encodeURIComponent(String(art.id))}&limit=1&fmt=json`
        ).catch(() => null);
        const count = Number(rgRes?.['release-group-count'] || 0);
        return count > 0 ? key : null;
      })
    );
    for (const okKey of checks) {
      if (okKey) verifiedUnmatchedKeys.add(okKey);
    }
  }

  // 3. Consolida lista final sem duplicatas (1 entrada por nome normalizado)
  const mergedByName = new Map<string, CatalogArtist & { _rankScore: number }>();

  // Primeiro: todos os artistas com obra publicada confirmada no Deezer (enriquecidos com MusicBrainz quando existir)
  for (const [key, dz] of dzPublishedByName.entries()) {
    const mb = mbCandidatesByName.get(key);
    const genre =
      mb?.tags && mb.tags.length > 0
        ? mb.tags
            .slice(0, 2)
            .map((t: any) => t.name)
            .join(' / ')
        : mb?.disambiguation || 'Artista';

    const exactBonus = key === normQuery ? 10_000_000 : key.startsWith(normQuery) ? 1_000_000 : 0;
    const fans = Number(dz.nb_fan || 0);

    mergedByName.set(key, {
      id: mb?.id ? String(mb.id) : `dz-artist-${dz.id}`,
      name: String(mb?.name || dz.name),
      imageUrl: dz.picture_xl || dz.picture_big || dz.picture_medium || '',
      genre,
      country: mb?.country || mb?.area?.name || '',
      nbFans: fans,
      type: mb?.type ? translateArtistType(mb.type) : 'Artista',
      _rankScore: exactBonus + fans + Number(dz.nb_album || 0) * 50,
    });
  }

  // Segundo: candidatos do MusicBrainz verificados com release-groups publicados
  for (const key of verifiedUnmatchedKeys) {
    if (mergedByName.has(key)) continue;
    const mb = mbCandidatesByName.get(key);
    if (!mb) continue;
    const genre =
      mb.tags && mb.tags.length > 0
        ? mb.tags
            .slice(0, 2)
            .map((t: any) => t.name)
            .join(' / ')
        : mb.disambiguation || 'Artista';
    const exactBonus = key === normQuery ? 10_000_000 : key.startsWith(normQuery) ? 1_000_000 : 0;

    mergedByName.set(key, {
      id: String(mb.id),
      name: String(mb.name),
      imageUrl: '',
      genre,
      country: mb.country || mb.area?.name || '',
      nbFans: 0,
      type: mb.type ? translateArtistType(mb.type) : 'Artista',
      _rankScore: exactBonus + Number(mb.score || 0),
    });
  }

  const sorted: CatalogArtist[] = Array.from(mergedByName.values())
    .sort((a, b) => b._rankScore - a._rankScore)
    .slice(0, limit)
    .map(({ _rankScore: _unused, ...artist }) => artist);

  return {
    artists: sorted,
    total: sorted.length,
  };
}

export async function searchTracksInMusicBrainz(
  query: string,
  limit = 10
): Promise<CatalogTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const data = await mbFetchJson(
    `recording?query=${encodeURIComponent(trimmed)}&limit=${limit}&fmt=json`
  );

  if (!data || !Array.isArray(data.recordings)) {
    return [];
  }

  const tracks: CatalogTrack[] = [];
  for (const rec of data.recordings) {
    const artist = formatArtistCredit(rec['artist-credit']);
    const firstRelease = rec.releases?.[0];
    const releaseGroupId = firstRelease?.['release-group']?.id || firstRelease?.id || '';
    const albumTitle = firstRelease?.title || 'Single';

    tracks.push({
      id: String(rec.id),
      title: rec.title,
      duration: rec.length ? Math.round(rec.length / 1000) : 0,
      artist,
      album: {
        id: String(releaseGroupId),
        title: albumTitle,
        cover_medium: releaseGroupId
          ? getReleaseGroupCoverUrl(releaseGroupId, '250')
          : getFallbackImageUrl(rec.id || rec.title, 'album'),
        cover_big: releaseGroupId
          ? getReleaseGroupCoverUrl(releaseGroupId, '250')
          : getFallbackImageUrl(rec.id || rec.title, 'album'),
      },
    });
  }

  return tracks;
}

export interface MusicBrainzArtistDetails {
  id: string;
  name: string;
  bannerUrl: string;
  genre: string;
  country: string;
  label?: string;
  activeYears: string;
  type: string;
  disambiguation: string;
  wikipediaUrl?: string;
  wikidataId?: string;
  officialWebsite?: string;
  albums: CatalogAlbum[];
  epsAndSingles: CatalogAlbum[];
}

function formatLifeSpan(lifeSpan?: { begin?: string | null; end?: string | null; ended?: boolean }): string {
  if (!lifeSpan?.begin) return '';
  const beginYear = String(lifeSpan.begin).substring(0, 4);
  if (!/^\d{4}$/.test(beginYear)) return '';
  if (lifeSpan.end) {
    const endYear = String(lifeSpan.end).substring(0, 4);
    if (/^\d{4}$/.test(endYear)) {
      return `${beginYear} – ${endYear}`;
    }
  }
  return lifeSpan.ended ? `${beginYear} – Encerrado` : `${beginYear} – presente`;
}

function translateArtistType(rawType?: string | null): string {
  switch ((rawType || '').toLowerCase()) {
    case 'person':
    case 'artist':
      return 'Artista';
    case 'group':
      return 'Banda';
    case 'orchestra':
      return 'Banda';
    case 'choir':
      return 'Banda';
    case 'character':
      return 'Artista';
    default:
      return '';
  }
}

const COUNTRY_CODE_PT: Record<string, string> = {
  US: 'Estados Unidos',
  GB: 'Reino Unido',
  BR: 'Brasil',
  CA: 'Canadá',
  AU: 'Austrália',
  KR: 'Coreia do Sul',
  JP: 'Japão',
  FR: 'França',
  DE: 'Alemanha',
  ES: 'Espanha',
  MX: 'México',
  CO: 'Colômbia',
  AR: 'Argentina',
  IT: 'Itália',
  SE: 'Suécia',
  IE: 'Irlanda',
  NZ: 'Nova Zelândia',
  PR: 'Porto Rico',
  PT: 'Portugal',
  JM: 'Jamaica',
  BB: 'Barbados',
  NG: 'Nigéria',
  ZA: 'África do Sul',
  NL: 'Países Baixos',
  BE: 'Bélgica',
  NO: 'Noruega',
  DK: 'Dinamarca',
  IS: 'Islândia',
  CH: 'Suíça',
  AT: 'Áustria',
  CL: 'Chile',
  PE: 'Peru',
  UY: 'Uruguai',
};

function normalizeCountryName(areaName?: string, countryCode?: string): string {
  const code = String(countryCode || '').toUpperCase().trim();
  if (code && COUNTRY_CODE_PT[code]) {
    return COUNTRY_CODE_PT[code];
  }
  const area = String(areaName || '').trim();
  if (area.toLowerCase() === 'united states') return 'Estados Unidos';
  if (area.toLowerCase() === 'united kingdom') return 'Reino Unido';
  if (area.toLowerCase() === 'brazil') return 'Brasil';
  if (area.toLowerCase() === 'canada') return 'Canadá';
  if (area.toLowerCase() === 'australia') return 'Austrália';
  if (area.toLowerCase() === 'south korea') return 'Coreia do Sul';
  if (area.toLowerCase() === 'japan') return 'Japão';
  if (area.toLowerCase() === 'france') return 'França';
  if (area.toLowerCase() === 'germany') return 'Alemanha';
  if (area.toLowerCase() === 'spain') return 'Espanha';
  if (area.toLowerCase() === 'italy') return 'Itália';
  if (area.toLowerCase() === 'sweden') return 'Suécia';
  if (area.toLowerCase() === 'ireland') return 'Irlanda';
  return area || code || '';
}

const deezerLabelCache = new Map<string, string>();
const inflightDeezerLabel = new Map<string, Promise<string>>();

export async function fetchOfficialArtistLabelFromDeezer(artistName: string): Promise<string> {
  const q = artistName.trim();
  if (!q) return '';
  const key = q.toLowerCase();
  if (deezerLabelCache.has(key)) return deezerLabelCache.get(key)!;
  const pending = inflightDeezerLabel.get(key);
  if (pending) return pending;

  const task = (async (): Promise<string> => {
    try {
      // 1. Localiza o perfil oficial exato do artista no Deezer
      const artistJson = await fetchJsonWithTimeout(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=10`
      );
      const candidates: any[] = Array.isArray(artistJson?.data) ? artistJson.data : [];
      const exactMatches = candidates.filter(
        (c) => String(c?.name || '').trim().toLowerCase() === key
      );
      const exactArtist =
        exactMatches.sort((a, b) => Number(b?.nb_fan || 0) - Number(a?.nb_fan || 0))[0] ||
        candidates[0];
      if (!exactArtist?.id) {
        deezerLabelCache.set(key, '');
        return '';
      }

      // 2. Busca os álbuns oficiais do próprio artista e ordena pelo lançamento mais recente
      const albumsJson = await fetchJsonWithTimeout(
        `https://api.deezer.com/artist/${encodeURIComponent(String(exactArtist.id))}/albums?limit=25`
      );
      const rawAlbums: any[] = Array.isArray(albumsJson?.data) ? albumsJson.data : [];
      if (rawAlbums.length === 0) {
        deezerLabelCache.set(key, '');
        return '';
      }

      const studioAlbums = rawAlbums.filter((a) => a?.record_type === 'album');
      const pool = (studioAlbums.length > 0 ? studioAlbums : rawAlbums)
        .slice()
        .sort((a, b) => String(b?.release_date || '').localeCompare(String(a?.release_date || '')));

      // Busca detalhes dos 3 lançamentos mais recentes em PARALELO (3x mais rápido)
      const topCandidates = pool.slice(0, 3).filter((c) => Boolean(c?.id));
      const detailList = await Promise.all(
        topCandidates.map((c) =>
          fetchJsonWithTimeout(`https://api.deezer.com/album/${encodeURIComponent(String(c.id))}`)
        )
      );

      for (const albJson of detailList) {
        const rawLabel = typeof albJson?.label === 'string' ? albJson.label.trim() : '';
        if (
          rawLabel &&
          !/^(self-released|independente|not on label|unknown)$/i.test(rawLabel)
        ) {
          const cleaned = rawLabel
            .split(/\s*[,;|]\s*|\s+under\s+exclusive\s+license\s+|\s+a\s+division\s+of\s+/i)[0]
            .replace(/^[℗©(P)(C)\s0-9-]+/i, '')
            .trim();
          const finalLabel = cleaned || rawLabel;
          deezerLabelCache.set(key, finalLabel);
          return finalLabel;
        }
      }
      deezerLabelCache.set(key, '');
      return '';
    } catch {
      return '';
    } finally {
      inflightDeezerLabel.delete(key);
    }
  })();

  inflightDeezerLabel.set(key, task);
  return task;
}

function deriveAnnualActivePeriod(
  lifeSpan: any,
  artistType: string | undefined,
  releases: CatalogAlbum[]
): string {
  const years = releases
    .map((r) => Number(String(r.release_date || '').slice(0, 4)))
    .filter((y) => Number.isFinite(y) && y >= 1950 && y <= new Date().getFullYear());
  const earliestReleaseYear = years.length > 0 ? Math.min(...years) : null;

  const isPerson = String(artistType || '').toLowerCase() === 'Artista';
  const beginYear = lifeSpan?.begin ? Number(String(lifeSpan.begin).slice(0, 4)) : null;
  const endYear = lifeSpan?.end ? Number(String(lifeSpan.end).slice(0, 4)) : null;
  const ended = Boolean(lifeSpan?.ended);

  // Para artistas solo (Artista), o life-span.begin do MusicBrainz é a data de nascimento;
  // priorizamos o ano do primeiro lançamento oficial para o período de atividade anual.
  const startYear =
    isPerson && earliestReleaseYear
      ? earliestReleaseYear
      : beginYear || earliestReleaseYear;

  if (!startYear) return '';
  if (ended && endYear) return `${startYear} – ${endYear}`;
  return `${startYear} – presente`;
}

export async function fetchSimilarArtistsFromApi(
  artistName: string,
  limit = 10
): Promise<CatalogArtist[]> {
  const q = artistName.trim();
  if (!q) return [];
  try {
    const searchRes = await fetch(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=1`
    );
    if (!searchRes.ok) return [];
    const searchJson = await searchRes.json();
    const firstArtist = Array.isArray(searchJson?.data) ? searchJson.data[0] : null;
    if (!firstArtist?.id) return [];

    const relRes = await fetch(
      `https://api.deezer.com/artist/${encodeURIComponent(String(firstArtist.id))}/related?limit=${limit}`
    );
    if (!relRes.ok) return [];
    const relJson = await relRes.json();
    const list: any[] = Array.isArray(relJson?.data) ? relJson.data : [];

    const seen = new Set<string>();
    const results: CatalogArtist[] = [];
    for (const item of list) {
      const name = String(item?.name || '').trim();
      const norm = name.toLowerCase();
      if (!name || seen.has(norm)) continue;
      seen.add(norm);
      results.push({
        id: `dz-artist-${item.id}`,
        name,
        imageUrl: item.picture_xl || item.picture_big || item.picture_medium || '',
        genre: 'Artista',
        nbFans: Number(item.nb_fan || 0),
        country: '',
        type: 'Artista',
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function fetchArtistDetailsFromMusicBrainz(
  artistId: string
): Promise<MusicBrainzArtistDetails | null> {
  let effectiveArtistId = artistId;
  if (effectiveArtistId.startsWith('dz-name-')) {
    const rawName = decodeURIComponent(effectiveArtistId.replace('dz-name-', '')).trim();
    try {
      const searchRes = await fetch(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(rawName)}&limit=5`
      );
      if (searchRes.ok) {
        const searchJson = await searchRes.json();
        const items: any[] = Array.isArray(searchJson?.data) ? searchJson.data : [];
        const exact =
          items.find((it) => String(it?.name || '').toLowerCase() === rawName.toLowerCase()) ||
          items[0];
        if (exact?.id) {
          effectiveArtistId = `dz-artist-${exact.id}`;
        }
      }
    } catch {
      // ignore
    }
  }

  // Suporte direto a artistas vindos da API do Deezer (ex.: Artistas parecidos / Populares / Gravadoras)
  if (effectiveArtistId.startsWith('dz-artist-')) {
    const dzId = effectiveArtistId.replace('dz-artist-', '');
    try {
      const [artRes, albRes] = await Promise.all([
        fetch(`https://api.deezer.com/artist/${encodeURIComponent(dzId)}`),
        fetch(`https://api.deezer.com/artist/${encodeURIComponent(dzId)}/albums?limit=100`),
      ]);
      if (artRes.ok) {
        const art = await artRes.json();
        if (art && art.id && !art.error) {
          const albJson = albRes.ok ? await albRes.json() : { data: [] };
          const rawAlbs: any[] = Array.isArray(albJson?.data) ? albJson.data : [];
          const mappedAlbs: CatalogAlbum[] = rawAlbs
            .filter(
              (a) =>
                a &&
                a.id &&
                a.title &&
                (a.record_type === 'album' || a.record_type === 'ep' || a.record_type === 'single')
            )
            .map((a) => {
              const alb: CatalogAlbum = {
                id: `dz-album-${a.id}`,
                title: String(a.title),
                cover_xl: a.cover_xl || a.cover_big || a.cover_medium || '',
                cover_big: a.cover_big || a.cover_medium || a.cover_xl || '',
                cover_medium: a.cover_medium || a.cover_big || a.cover_xl || '',
                cover_small: a.cover_small || a.cover_medium || '',
                artist: { id: artistId, name: String(art.name || 'Artista') },
                release_date: a.release_date || '',
                record_type:
                  a.record_type === 'single'
                    ? 'single'
                    : a.record_type === 'ep'
                      ? 'ep'
                      : 'album',
                genreName: 'Música',
                label: 'Oficial',
                communityRating: 0,
                totalReviews: 0,
                listenersCount: Number(a.fans || 0),
                listenedByMe: false,
                isFavorite: false,
                tracks: { data: [] },
                reviews: [],
              };
              apiAlbumCache.set(alb.id, alb);
              return alb;
            })
            .sort((a, b) => String(b.release_date || '').localeCompare(String(a.release_date || '')));

          // Enriquecimento de metadados oficiais via MusicBrainz (país, gênero, atividade, tipo)
          let enrichedGenre = 'Artista';
          let enrichedCountry = '';
          let enrichedActiveYears = '';
          let enrichedType = 'Artista';
          let enrichedDisambiguation = '';

          try {
            const mbSearch = await mbFetchJson(
              `artist?query=${encodeURIComponent(`artist:"${String(art.name || '')}"`)}&limit=1&fmt=json`
            );
            const mbArtist = Array.isArray(mbSearch?.artists) ? mbSearch.artists[0] : null;
            if (mbArtist) {
              if (Array.isArray(mbArtist.tags) && mbArtist.tags.length > 0) {
                enrichedGenre = mbArtist.tags
                  .slice(0, 3)
                  .map((t: any) =>
                    String(t.name || '')
                      .split(' ')
                      .map((w: string) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
                      .join(' ')
                  )
                  .join(' • ');
              }
              enrichedCountry = mbArtist.area?.name || mbArtist['begin-area']?.name || mbArtist.country || '';
              enrichedActiveYears = formatLifeSpan(mbArtist['life-span']);
              enrichedType = translateArtistType(mbArtist.type);
              enrichedDisambiguation = mbArtist.disambiguation || '';
            }
          } catch {
            // non-blocking
          }

          const officialAlbums = mappedAlbs.filter((a) => a.record_type === 'album');
          const officialEpsAndSingles = mappedAlbs.filter(
            (a) => a.record_type === 'ep' || a.record_type === 'single'
          );
          const dzLabel = await fetchOfficialArtistLabelFromDeezer(String(art.name || ''));

          return {
            id: artistId,
            name: String(art.name || 'Artista'),
            bannerUrl: art.picture_xl || art.picture_big || art.picture_medium || '',
            genre: enrichedGenre,
            country: normalizeCountryName(enrichedCountry, ''),
            label: dzLabel || undefined,
            activeYears:
              deriveAnnualActivePeriod(null, undefined, [...officialAlbums, ...officialEpsAndSingles]) ||
              enrichedActiveYears,
            type: enrichedType,
            disambiguation: enrichedDisambiguation,
            albums: officialAlbums,
            epsAndSingles: officialEpsAndSingles,
          };
        }
      }
    } catch {
      return null;
    }
    return null;
  }
  const artistData = await mbFetchJson(
    `artist/${artistId}?inc=release-groups+tags+genres+url-rels&fmt=json`
  );

  if (!artistData || !artistData.id) {
    return null;
  }

  const artistName = artistData.name || 'Artista';
  const beginArea = artistData['begin-area']?.name || '';
  const mainArea = artistData.area?.name || '';
  const countryCode = artistData.country || '';
  const country = normalizeCountryName(mainArea || beginArea, countryCode);

  const rawGenres: { name: string; count?: number }[] = Array.isArray(artistData.genres)
    ? artistData.genres
    : [];
  const rawTags: { name: string; count?: number }[] = Array.isArray(artistData.tags)
    ? artistData.tags
    : [];
  const genrePool = (rawGenres.length > 0 ? rawGenres : rawTags)
    .slice()
    .sort((a, b) => (b.count || 0) - (a.count || 0));

  const genre = genrePool.length
    ? genrePool
        .slice(0, 3)
        .map((t) =>
          t.name
            .split(' ')
            .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
            .join(' ')
        )
        .join(' • ')
    : 'Artista';

  const activeYears = formatLifeSpan(artistData['life-span']);
  const type = translateArtistType(artistData.type);
  const disambiguation = artistData.disambiguation || '';

  let wikipediaUrl: string | undefined;
  let wikidataId: string | undefined;
  let officialWebsite: string | undefined;
  const relations: any[] = Array.isArray(artistData.relations) ? artistData.relations : [];
  for (const rel of relations) {
    const resource = String(rel?.url?.resource || '');
    if (!resource) continue;
    if (rel.type === 'official homepage' && /^https?:\/\//i.test(resource)) {
      if (!officialWebsite) officialWebsite = resource;
    } else if (rel.type === 'wikipedia' || resource.includes('wikipedia.org/wiki/')) {
      if (!wikipediaUrl || resource.includes('pt.wikipedia.org')) {
        wikipediaUrl = resource;
      }
    } else if (rel.type === 'wikidata' || resource.includes('wikidata.org/wiki/')) {
      const match = resource.match(/\/(Q\d+)$/i);
      if (match?.[1]) wikidataId = match[1].toUpperCase();
    }
  }

  let releaseGroups: any[] = artistData['release-groups'] || [];

  // O endpoint artist?inc=release-groups retorna no máximo 25 itens.
  // Busca a discografia completa (álbuns, EPs e singles oficiais, paginando até 200 itens).
  if (releaseGroups.length >= 25) {
    const fullRgData = await mbFetchJson(
      `release-group?artist=${artistId}&limit=100&offset=0&fmt=json`
    );
    if (fullRgData && Array.isArray(fullRgData['release-groups'])) {
      releaseGroups = fullRgData['release-groups'];
      const totalCount = Number(fullRgData['release-group-count'] || 0);
      if (totalCount > 100) {
        const page2 = await mbFetchJson(
          `release-group?artist=${artistId}&limit=100&offset=100&fmt=json`
        );
        if (page2 && Array.isArray(page2['release-groups'])) {
          releaseGroups = [...releaseGroups, ...page2['release-groups']];
        }
      }
    }
  }

  const uniqueMap = new Map<string, any>();
  for (const rg of releaseGroups) {
    const secondaryTypes: string[] = Array.isArray(rg['secondary-types'])
      ? rg['secondary-types'].map((s: string) => s.toLowerCase())
      : [];
    const primaryType = String(rg['primary-type'] || '').toLowerCase();

    // Mantém todas as obras oficiais: álbuns, EPs e singles (sem compilações, ao vivo, remixes, bootlegs)
    if (primaryType !== 'album' && primaryType !== 'ep' && primaryType !== 'single') {
      continue;
    }
    if (secondaryTypes.length > 0) {
      continue;
    }

    const normTitle = safeSemanticKey(rg.title);
    if (!normTitle) continue;
    const dedupeKey = `${normalizeRecordType(rg['primary-type'], rg['secondary-types'])}::${normTitle}`;
    const existing = uniqueMap.get(dedupeKey);
    if (!existing) {
      uniqueMap.set(dedupeKey, rg);
    } else if (!existing['first-release-date'] && rg['first-release-date']) {
      uniqueMap.set(dedupeKey, rg);
    }
  }

  const allReleases = Array.from(uniqueMap.values())
    .map((rg) => {
      const mapped = mapReleaseGroupToCatalogAlbum(rg);
      return {
        ...mapped,
        artist: { id: artistId, name: artistName },
      };
    })
    .sort((a, b) => String(b.release_date || '').localeCompare(String(a.release_date || '')));

  const albums = allReleases.filter((item) => item.record_type === 'album');
  const epsAndSingles = allReleases.filter(
    (item) => item.record_type === 'ep' || item.record_type === 'single'
  );

  const bannerUrl =
    albums[0]?.cover_xl ||
    albums[0]?.cover_medium ||
    epsAndSingles[0]?.cover_medium ||
    '';

  const officialLabel = await fetchOfficialArtistLabelFromDeezer(artistName);
  const annualActiveYears =
    deriveAnnualActivePeriod(artistData['life-span'], artistData.type, allReleases) ||
    activeYears;

  return {
    id: artistId,
    name: artistName,
    bannerUrl,
    genre,
    country,
    label: officialLabel || undefined,
    activeYears: annualActiveYears,
    type,
    disambiguation,
    wikipediaUrl,
    wikidataId,
    officialWebsite,
    albums,
    epsAndSingles,
  };
}

const BIO_CACHE_PREFIX = 'musicpostr_artist_bio_v2_';
const BIO_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias
const bioMemoryCache = new Map<string, { bio: string; source: string } | null>();
const inflightBioRequests = new Map<string, Promise<{ bio: string; source: string } | null>>();

async function fetchWikiSummary(lang: 'pt' | 'en', pageTitle: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.type === 'disambiguation') return null;
    const extract = typeof data?.extract === 'string' ? data.extract.trim() : '';
    return extract.length >= 40 ? extract : null;
  } catch {
    return null;
  }
}

async function searchWikiMusicArticle(
  lang: 'pt' | 'en',
  artistName: string
): Promise<string | null> {
  try {
    const suffix = lang === 'pt' ? 'cantor OR banda OR músico' : 'singer OR band OR musician';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(
      `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        `"${artistName}" (${suffix})`
      )}&srlimit=3&format=json&origin=*`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const hits: any[] = Array.isArray(data?.query?.search) ? data.query.search : [];
    for (const hit of hits) {
      if (!hit?.title) continue;
      const summary = await fetchWikiSummary(lang, String(hit.title));
      if (summary) return summary;
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveWikiTitlesFromWikidata(
  wikidataId: string
): Promise<{ pt?: string; en?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
        wikidataId
      )}&props=sitelinks&sitefilter=ptwiki|enwiki&format=json&origin=*`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return {};
    const data = await res.json();
    const sitelinks = data?.entities?.[wikidataId]?.sitelinks;
    return {
      pt: sitelinks?.ptwiki?.title,
      en: sitelinks?.enwiki?.title,
    };
  } catch {
    return {};
  }
}

/**
 * Busca a biografia real do artista na Wikipedia (priorizando PT-BR, com fallback para EN)
 * usando os links oficiais do MusicBrainz/Wikidata ou busca direta pelo nome.
 */
export async function fetchArtistBioFromWikipedia(
  artistName: string,
  wikipediaUrl?: string,
  wikidataId?: string
): Promise<{ bio: string; source: string } | null> {
  const key = artistName.trim().toLowerCase();
  if (!key) return null;

  if (bioMemoryCache.has(key)) {
    return bioMemoryCache.get(key) ?? null;
  }

  try {
    const raw = Storage.getItem(BIO_CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        value: { bio: string; source: string } | null;
        cachedAt: number;
      };
      if (Date.now() - parsed.cachedAt < BIO_CACHE_TTL_MS) {
        bioMemoryCache.set(key, parsed.value);
        return parsed.value;
      }
      Storage.removeItem(BIO_CACHE_PREFIX + key);
    }
  } catch {
    // ignore
  }

  const pending = inflightBioRequests.get(key);
  if (pending) return pending;

  const task = (async (): Promise<{ bio: string; source: string } | null> => {
    let result: { bio: string; source: string } | null = null;

    // 1. Se temos Wikidata ID do MusicBrainz, resolvemos diretamente o artigo PT e EN exato
    if (wikidataId) {
      const titles = await resolveWikiTitlesFromWikidata(wikidataId);
      if (titles.pt) {
        const ptBio = await fetchWikiSummary('pt', titles.pt);
        if (ptBio) result = { bio: ptBio, source: 'Wikipedia (PT) & MusicBrainz' };
      }
      if (!result && titles.en) {
        const enBio = await fetchWikiSummary('en', titles.en);
        if (enBio) result = { bio: enBio, source: 'Wikipedia (EN) & MusicBrainz' };
      }
    }

    // 2. Se temos URL direta da Wikipedia do MusicBrainz
    if (!result && wikipediaUrl) {
      const match = wikipediaUrl.match(/https?:\/\/([a-z]{2})\.wikipedia\.org\/wiki\/(.+)$/i);
      if (match?.[1] && match?.[2]) {
        const lang = match[1].toLowerCase() === 'pt' ? 'pt' : 'en';
        const title = decodeURIComponent(match[2]).replace(/_/g, ' ');
        const directBio = await fetchWikiSummary(lang, title);
        if (directBio) {
          result = {
            bio: directBio,
            source: `Wikipedia (${lang.toUpperCase()}) & MusicBrainz`,
          };
        }
      }
    }

    // 3. Fallback por nome exato na Wikipedia PT e depois EN (validando contexto musical)
    if (!result) {
      const musicRegex =
        /\b(cantor|cantora|banda|músic|music|singer|songwriter|rapper|band|album|álbum|rock|pop|hip[- ]hop|dj|produtor|producer|compositor|vocalist|guitarist|mpb|samba|funk|sertanejo|jazz|soul)\b/i;

      const ptDirect = await fetchWikiSummary('pt', artistName.trim());
      if (ptDirect && musicRegex.test(ptDirect)) {
        result = { bio: ptDirect, source: 'Wikipedia (PT) & MusicBrainz' };
      } else {
        const ptSearch = await searchWikiMusicArticle('pt', artistName.trim());
        if (ptSearch) {
          result = { bio: ptSearch, source: 'Wikipedia (PT)' };
        } else {
          const enDirect = await fetchWikiSummary('en', artistName.trim());
          if (enDirect && musicRegex.test(enDirect)) {
            result = { bio: enDirect, source: 'Wikipedia (EN) & MusicBrainz' };
          } else {
            const enSearch = await searchWikiMusicArticle('en', artistName.trim());
            if (enSearch) {
              result = { bio: enSearch, source: 'Wikipedia (EN)' };
            }
          }
        }
      }
    }

    if (result) {
      bioMemoryCache.set(key, result);
      try {
        Storage.setItem(
          BIO_CACHE_PREFIX + key,
          JSON.stringify({ value: result, cachedAt: Date.now() })
        );
      } catch {
        // ignore
      }
    }
    return result;
  })();

  inflightBioRequests.set(key, task);
  try {
    return await task;
  } finally {
    inflightBioRequests.delete(key);
  }
}

export async function fetchAlbumDetailsFromMusicBrainz(
  albumId: string
): Promise<CatalogAlbum | null> {
  // Suporte direto a álbuns resolvidos por artista + título (ex.: trabalhos de produtores vindos do Genius)
  if (albumId.startsWith('search-album-')) {
    const rawPayload = albumId.slice('search-album-'.length);
    const parts = rawPayload.split('__');
    const decodedArtist = decodeDisplayText(
      (() => {
        try {
          return decodeURIComponent(parts[0] || '');
        } catch {
          return parts[0] || '';
        }
      })()
    );
    const decodedTitle = decodeDisplayText(
      (() => {
        try {
          return decodeURIComponent(parts.slice(1).join('__') || '');
        } catch {
          return parts.slice(1).join('__') || '';
        }
      })()
    );
    const searchTerm = [decodedTitle, decodedArtist].filter(Boolean).join(' ').trim();
    if (searchTerm) {
      // 1. Tenta resolver via Deezer (rápido e completo com tracklist + capas HD)
      try {
        const dzRes = await fetchJsonWithTimeout(
          `https://api.deezer.com/search/album?q=${encodeURIComponent(searchTerm)}&limit=6`,
          5500
        );
        const dzHits: any[] = Array.isArray(dzRes?.data) ? dzRes.data : [];
        const normTitle = safeSemanticKey(decodedTitle);
        const normArtist = safeSemanticKey(decodedArtist);
        const bestDz =
          dzHits.find(
            (h) =>
              safeSemanticKey(String(h?.title || '')) === normTitle &&
              (!normArtist || safeSemanticKey(String(h?.artist?.name || '')).includes(normArtist))
          ) ||
          dzHits.find((h) => safeSemanticKey(String(h?.title || '')).includes(normTitle)) ||
          dzHits[0];
        if (bestDz?.id) {
          const resolved = await fetchAlbumDetailsFromMusicBrainz(`dz-album-${bestDz.id}`);
          if (resolved) return resolved;
        }
      } catch {
        // ignore
      }

      // 2. Fallback via iTunes Search API
      try {
        const itRes = await fetchJsonWithTimeout(
          `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&entity=album&limit=5`,
          5500
        );
        const itHits: any[] = Array.isArray(itRes?.results) ? itRes.results : [];
        const normTitle = safeSemanticKey(decodedTitle);
        const bestIt =
          itHits.find((h) => safeSemanticKey(String(h?.collectionName || '')) === normTitle) ||
          itHits[0];
        if (bestIt?.collectionId) {
          const resolved = await fetchAlbumDetailsFromMusicBrainz(
            `it-album-${bestIt.collectionId}`
          );
          if (resolved) return resolved;
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  // Suporte direto a álbuns vindos da Apple Music / iTunes API (ex.: Rankings Internacionais e Locais)
  if (albumId.startsWith('it-album-')) {
    const itId = albumId.replace('it-album-', '');
    try {
      const res = await fetch(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(itId)}&entity=song`
      );
      if (res.ok) {
        const json = await res.json();
        const results: any[] = Array.isArray(json?.results) ? json.results : [];
        const collection = results.find(
          (r) => r?.wrapperType === 'collection' || r?.collectionType === 'Album'
        );
        const tracks = results
          .filter((r) => r?.wrapperType === 'track' && r?.trackName)
          .map((t, idx) => ({
            id: `it-track-${t.trackId || idx + 1}`,
            title: String(t.trackName),
            duration: t.trackTimeMillis ? Math.round(Number(t.trackTimeMillis) / 1000) : 0,
          }));

        if (collection) {
          const cached = apiAlbumCache.get(albumId);
          const artistName = String(
            collection.artistName || cached?.artist?.name || 'Artista'
          ).trim();
          const coverSmall = String(collection.artworkUrl100 || cached?.cover_small || '');
          const coverMedium =
            upgradeItunesArtworkUrl(coverSmall, 300) || cached?.cover_medium || coverSmall;
          const coverBig =
            upgradeItunesArtworkUrl(coverSmall, 600) || cached?.cover_big || coverMedium;

          const albumResult: CatalogAlbum = {
            id: albumId,
            title: String(collection.collectionName || cached?.title || 'Álbum'),
            cover_xl: coverBig,
            cover_big: coverBig,
            cover_medium: coverMedium,
            cover_small: coverSmall,
            artist: {
              id: `dz-name-${encodeURIComponent(artistName)}`,
              name: artistName,
            },
            artistCountry: cached?.artistCountry,
            release_date: String(
              collection.releaseDate || cached?.release_date || ''
            ).slice(0, 10),
            record_type:
              Number(collection.trackCount || tracks.length) > 0 &&
              Number(collection.trackCount || tracks.length) <= 5
                ? 'ep'
                : 'album',
            genreName: String(
              collection.primaryGenreName || cached?.genreName || 'Música'
            ),
            label: cleanCopyrightLabel(collection.copyright || cached?.label),
            communityRating: cached?.communityRating || 0,
            totalReviews: cached?.totalReviews || 0,
            listenersCount: cached?.listenersCount || 0,
            listenedByMe: false,
            isFavorite: false,
            tracks: { data: tracks },
            reviews: [],
          };
          apiAlbumCache.set(albumId, albumResult);
          return albumResult;
        }
      }
    } catch {
      // fallback para cache em memória
    }
    return apiAlbumCache.get(albumId) || null;
  }

  // Suporte direto a álbuns vindos da API do Deezer (ex.: aba Populares do Ranking)
  if (albumId.startsWith('dz-album-')) {
    const dzId = albumId.replace('dz-album-', '');
    try {
      const res = await fetch(`https://api.deezer.com/album/${encodeURIComponent(dzId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.id && !data.error) {
          const tracksData = Array.isArray(data.tracks?.data)
            ? data.tracks.data.map((t: any) => ({
                id: `dz-track-${t.id}`,
                title: String(t.title || 'Faixa'),
                duration: Number(t.duration || 0),
              }))
            : [];

          const genreName =
            Array.isArray(data.genres?.data) && data.genres.data[0]?.name
              ? String(data.genres.data[0].name)
              : 'Música';

          const albumResult: CatalogAlbum = {
            id: albumId,
            title: String(data.title || 'Álbum'),
            cover_xl: data.cover_xl || data.cover_big || data.cover_medium || '',
            cover_big: data.cover_big || data.cover_medium || data.cover_xl || '',
            cover_medium: data.cover_medium || data.cover_big || data.cover_xl || '',
            cover_small: data.cover_small || data.cover_medium || '',
            artist: {
              id: data.artist?.id ? `dz-artist-${data.artist.id}` : '',
              name: data.artist?.name || 'Artista',
            },
            release_date: data.release_date || '',
            record_type: data.record_type === 'ep' ? 'ep' : 'album',
            genreName,
            label: data.label || 'Oficial',
            communityRating: 0,
            totalReviews: 0,
            listenersCount: Number(data.fans || 0),
            listenedByMe: false,
            isFavorite: false,
            tracks: { data: tracksData },
            reviews: [],
          };
          apiAlbumCache.set(albumId, albumResult);
          return albumResult;
        }
      }
    } catch {
      // fallback para cache em memória
    }
    return apiAlbumCache.get(albumId) || null;
  }

  let releaseGroupId = albumId;
  let targetReleaseId = '';
  let title = '';
  let releaseDate = '';
  let recordType: 'album' | 'ep' | 'single' = 'album';
  let artist = { id: '', name: 'Artista' };
  let genreName = 'Música';
  let label = 'Oficial';

  const rgData = await mbFetchJson(
    `release-group/${albumId}?inc=artist-credits+releases+tags+genres&fmt=json`
  );

  if (rgData && rgData.id) {
    releaseGroupId = rgData.id;
    title = rgData.title || '';
    releaseDate = rgData['first-release-date'] || '';
    recordType = normalizeRecordType(rgData['primary-type'], rgData['secondary-types']);
    artist = formatArtistCredit(rgData['artist-credit']);
    if (rgData.tags?.length || rgData.genres?.length) {
      genreName = mapTagsToGenre(rgData.tags || rgData.genres);
    }

    const releasesList: any[] = rgData.releases || [];
    if (releasesList.length > 0) {
      const officialRelease =
        releasesList.find(
          (r) =>
            String(r.status || '').toLowerCase() === 'official' &&
            (r.country === 'US' || r.country === 'XW' || r.country === 'GB' || r.country === 'BR')
        ) ||
        releasesList.find((r) => String(r.status || '').toLowerCase() === 'official') ||
        releasesList[0];

      targetReleaseId = officialRelease.id;
    }
  } else {
    targetReleaseId = albumId;
  }

  const tracksList: { id: string; title: string; duration: number }[] = [];

  if (targetReleaseId) {
    const releaseDetails = await mbFetchJson(
      `release/${targetReleaseId}?inc=recordings+labels&fmt=json`
    );

    if (releaseDetails && releaseDetails.id) {
      if (!title) title = releaseDetails.title || '';
      if (!releaseDate) releaseDate = releaseDetails.date || '';
      if (releaseDetails['release-group']?.id) {
        releaseGroupId = releaseDetails['release-group'].id;
        recordType = normalizeRecordType(
          releaseDetails['release-group']['primary-type'],
          releaseDetails['release-group']['secondary-types']
        );
      }
      if (!artist.id && releaseDetails['artist-credit']) {
        artist = formatArtistCredit(releaseDetails['artist-credit']);
      }
      const foundLabel = releaseDetails['label-info']?.[0]?.label?.name;
      if (foundLabel) {
        label = foundLabel;
      }

      const mediaList: any[] = releaseDetails.media || [];
      for (const medium of mediaList) {
        const mediumTracks: any[] = medium.tracks || [];
        for (const tr of mediumTracks) {
          const durationMs = tr.length ?? tr.recording?.length ?? 0;
          tracksList.push({
            id: String(tr.recording?.id || tr.id || `${tracksList.length + 1}`),
            title: tr.title || tr.recording?.title || `Faixa ${tracksList.length + 1}`,
            duration: durationMs ? Math.round(durationMs / 1000) : 0,
          });
        }
      }
    }
  }

  if (!title) {
    return apiAlbumCache.get(albumId) || null;
  }

  return {
    id: String(releaseGroupId),
    releaseId: targetReleaseId || undefined,
    title,
    release_date: releaseDate,
    record_type: recordType,
    genreName,
    label,
    artist,
    cover_xl: getReleaseGroupCoverUrl(releaseGroupId, '500'),
    cover_big: getReleaseGroupCoverUrl(releaseGroupId, '250'),
    cover_medium: getReleaseGroupCoverUrl(releaseGroupId, '250'),
    communityRating: 0,
    totalReviews: 0,
    listenersCount: 0,
    listenedByMe: false,
    isFavorite: false,
    reviews: [],
    tracks: {
      data: tracksList,
    },
  };
}
