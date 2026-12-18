import { decodeDisplayText, safeSemanticKey } from '@/utils/text';

export type GeniusCreditCategory =
  | 'production'
  | 'writing'
  | 'engineering'
  | 'performance'
  | 'other';

export interface GeniusCreditEntry {
  geniusArtistId?: number;
  name: string;
  roleLabel: string;
  category: GeniusCreditCategory;
  priority: number;
  photoUrl?: string | null;
}

export interface GeniusTrackCredits {
  songId: number;
  trackTitle: string;
  performers: string[];
  entries: GeniusCreditEntry[];
  description?: string;
}

export interface GeniusAlbumCredits {
  albumId?: number;
  albumName?: string;
  albumEntries: GeniusCreditEntry[];
  tracks: GeniusTrackCredits[];
}

export interface GeniusProducedAlbum {
  geniusAlbumId?: number;
  title: string;
  artistName: string;
  coverUrl: string;
  releaseDate?: string;
  roles: string[];
  isOwnWork: boolean;
}

export interface GeniusProducerProfileResult {
  geniusArtistId?: number;
  name: string;
  photoUrl?: string | null;
  bio?: string;
  albums: GeniusProducedAlbum[];
  hasMore: boolean;
  nextPage: number | null;
}

const GENIUS_OFFICIAL_API = 'https://api.genius.com';
const GENIUS_WEB_API = 'https://genius.com/api';
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12h

const albumGeniusCache = new Map<
  string,
  { data: GeniusAlbumCredits | null; cachedAt: number }
>();
const songGeniusCache = new Map<
  string,
  { data: GeniusTrackCredits | null; cachedAt: number }
>();
const songByIdCache = new Map<number, any>();
const producerProfileCache = new Map<
  string,
  { data: GeniusProducerProfileResult | null; cachedAt: number }
>();

function getGeniusAccessToken(): string {
  const token = process.env.EXPO_PUBLIC_GENIUS_ACCESS_TOKEN;
  return typeof token === 'string' ? token.trim() : '';
}

export function isGeniusOfficialTokenConfigured(): boolean {
  return getGeniusAccessToken().length > 0;
}

function buildHeaders(useOfficialAuth: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
  };
  if (useOfficialAuth) {
    const token = getGeniusAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

async function fetchGeniusJson(
  url: string,
  useOfficialAuth = false,
  timeoutMs = 7500
): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: buildHeaders(useOfficialAuth),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeGeniusPhotoUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  // Ignora avatares/capas padrão genéricos do Genius
  if (
    /default_avatar|default_cover|images\/default_/i.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

function stripEditionSuffix(title: string): string {
  const decoded = decodeDisplayText(title);
  const cleaned = decoded
    .replace(
      /\s*\([^)]*(?:deluxe|super deluxe|remaster|edition|version|explicit|clean|bonus|expanded|anniversary|complete|standard|special|feat\.|ft\.)[^)]*\)/gi,
      ''
    )
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*[-–—]\s*(?:single|ep|deluxe|remastered|expanded|explicit).*$/i, '')
    .trim();
  return cleaned || decoded;
}

function matchesArtist(candidateName: string, targetArtist: string): boolean {
  const targetKey = safeSemanticKey(targetArtist.replace(/&/g, 'and'));
  if (!targetKey) return true;
  const candKey = safeSemanticKey(candidateName.replace(/&/g, 'and'));
  if (!candKey) return false;
  if (candKey === targetKey) return true;
  if (candKey.includes(targetKey) || targetKey.includes(candKey)) return true;

  // Verifica artista principal antes de colaborações ("A & B", "A, B")
  const primary = candidateName.split(/\s*(?:&|,|feat\.?|ft\.?|with|x)\s*/i)[0] || '';
  const primaryKey = safeSemanticKey(primary);
  return Boolean(primaryKey && (primaryKey === targetKey || targetKey.includes(primaryKey)));
}

function matchesTitle(candidateTitle: string, targetTitle: string): boolean {
  const targetClean = safeSemanticKey(stripEditionSuffix(targetTitle));
  const targetExact = safeSemanticKey(targetTitle);
  const candClean = safeSemanticKey(stripEditionSuffix(candidateTitle));
  const candExact = safeSemanticKey(candidateTitle);
  if (!candClean && !candExact) return false;

  if (
    candExact === targetExact ||
    candClean === targetClean ||
    candExact === targetClean ||
    candClean === targetExact
  ) {
    return true;
  }

  if (targetClean.length >= 4 && candClean.length >= 4) {
    return candClean.includes(targetClean) || targetClean.includes(candClean);
  }
  return false;
}

/**
 * Mapeia os rótulos de `custom_performances` / `performance_groups` do Genius
 * para rótulos padronizados em português e categoria de crédito.
 */
function classifyGeniusCustomRole(rawLabel: string): {
  label: string;
  category: GeniusCreditCategory;
  priority: number;
} | null {
  const clean = decodeDisplayText(rawLabel);
  if (!clean) return null;
  const lower = clean.toLowerCase();

  // Ignora metadados não-criativos (distribuição, selo, estúdio, datas, copyright)
  if (
    /\b(label|distributor|copyright|phonographic|publisher|publishing|recorded at|mixed at|mastered at|studio|release date|catalog)\b/.test(
      lower
    )
  ) {
    return null;
  }

  // Produção
  if (/executive\s+produc/.test(lower)) {
    return { label: 'Produtor Executivo', category: 'production', priority: 94 };
  }
  if (/co[- ]?produc/.test(lower)) {
    return { label: 'Coprodutor', category: 'production', priority: 95 };
  }
  if (/vocal\s+produc/.test(lower)) {
    return { label: 'Produtor Vocal', category: 'production', priority: 88 };
  }
  if (/additional\s+produc/.test(lower)) {
    return { label: 'Produtor Adicional', category: 'production', priority: 86 };
  }
  if (/produc/.test(lower)) {
    return { label: 'Produtor', category: 'production', priority: 100 };
  }

  // Composição / Escrita / Arranjo
  if (/lyric/.test(lower)) {
    return { label: 'Letrista', category: 'writing', priority: 82 };
  }
  if (/writer|songwriter|composer|written/.test(lower)) {
    return { label: 'Compositor', category: 'writing', priority: 85 };
  }
  if (/arrang/.test(lower)) {
    return { label: 'Arranjador', category: 'writing', priority: 76 };
  }
  if (/orchestr/.test(lower)) {
    return { label: 'Orquestrador', category: 'writing', priority: 74 };
  }

  // Engenharia / Mixagem / Masterização / Programação
  if (/master/.test(lower)) {
    return { label: 'Masterização', category: 'engineering', priority: 71 };
  }
  if (/mix/.test(lower)) {
    return { label: 'Mixagem', category: 'engineering', priority: 72 };
  }
  if (/recording\s+engineer|vocal\s+engineer/.test(lower)) {
    return { label: 'Engenheiro de Gravação', category: 'engineering', priority: 69 };
  }
  if (/assistant\s+engineer/.test(lower)) {
    return { label: 'Engenheiro Assistente', category: 'engineering', priority: 65 };
  }
  if (/engineer|audio/.test(lower)) {
    return { label: 'Engenheiro de Som', category: 'engineering', priority: 69 };
  }
  if (/drum\s+program/.test(lower)) {
    return { label: 'Programação de Bateria', category: 'engineering', priority: 65 };
  }
  if (/synth.*program/.test(lower)) {
    return { label: 'Programação de Sintetizador', category: 'engineering', priority: 65 };
  }
  if (/program/.test(lower)) {
    return { label: 'Programação', category: 'engineering', priority: 66 };
  }

  // Performance / Vocais / Instrumentos
  if (/background\s+vocal|backing\s+vocal/.test(lower)) {
    return { label: 'Vocal de Apoio', category: 'performance', priority: 59 };
  }
  if (/vocal|choir|sing/.test(lower)) {
    return { label: 'Vocal', category: 'performance', priority: 60 };
  }
  if (/guitar/.test(lower)) {
    return { label: 'Guitarra', category: 'performance', priority: 58 };
  }
  if (/bass/.test(lower)) {
    return { label: 'Baixo', category: 'performance', priority: 58 };
  }
  if (/drum|percussion/.test(lower)) {
    return { label: 'Bateria e Percussão', category: 'performance', priority: 58 };
  }
  if (/piano|keyboard|synth|organ/.test(lower)) {
    return { label: 'Teclados / Piano', category: 'performance', priority: 58 };
  }
  if (/string|violin|cello|viola|harp/.test(lower)) {
    return { label: 'Cordas', category: 'performance', priority: 57 };
  }
  if (/sax|trumpet|horn|brass|flute|clarinet/.test(lower)) {
    return { label: 'Sopros', category: 'performance', priority: 57 };
  }
  if (/conduct/.test(lower)) {
    return { label: 'Maestro', category: 'performance', priority: 55 };
  }

  // Direção criativa / Arte / A&R
  if (/creative\s+direct/.test(lower)) {
    return { label: 'Direção Criativa', category: 'other', priority: 46 };
  }
  if (/art\s+direct|artwork|cover\s+art|illustr/.test(lower)) {
    return { label: 'Direção de Arte', category: 'other', priority: 45 };
  }
  if (/design/.test(lower)) {
    return { label: 'Design Gráfico', category: 'other', priority: 44 };
  }
  if (/photo/.test(lower)) {
    return { label: 'Fotografia', category: 'other', priority: 43 };
  }
  if (/\ba&r\b/.test(lower)) {
    return { label: 'A&R', category: 'other', priority: 42 };
  }

  // Preserva outros papéis instrumentais/técnicos legíveis
  return {
    label: clean.charAt(0).toUpperCase() + clean.slice(1),
    category: 'performance',
    priority: 52,
  };
}

function extractEntriesFromGeniusSong(song: any): GeniusTrackCredits | null {
  if (!song || !song.id) return null;

  const songId = Number(song.id);
  const trackTitle = decodeDisplayText(song.title || song.title_with_featured || '');
  const entries: GeniusCreditEntry[] = [];

  const pushArtistList = (
    list: any[] | undefined,
    roleLabel: string,
    category: GeniusCreditCategory,
    priority: number
  ) => {
    if (!Array.isArray(list)) return;
    for (const artist of list) {
      const name = decodeDisplayText(artist?.name);
      if (!name) continue;
      entries.push({
        geniusArtistId: typeof artist?.id === 'number' ? artist.id : undefined,
        name,
        roleLabel,
        category,
        priority,
        photoUrl: sanitizeGeniusPhotoUrl(artist?.image_url),
      });
    }
  };

  pushArtistList(song.producer_artists, 'Produtor', 'production', 100);
  pushArtistList(song.writer_artists, 'Compositor', 'writing', 85);

  // custom_performances: Mixing, Mastering, Recording Engineer, Vocals, Instruments, etc.
  if (Array.isArray(song.custom_performances)) {
    for (const perf of song.custom_performances) {
      const roleInfo = classifyGeniusCustomRole(String(perf?.label || ''));
      if (!roleInfo) continue;
      pushArtistList(
        perf?.artists,
        roleInfo.label,
        roleInfo.category,
        roleInfo.priority
      );
    }
  }

  // Intérpretes (artista principal + participações)
  const performers: string[] = [];
  const pushPerformer = (name?: string) => {
    const clean = decodeDisplayText(name);
    if (clean && !performers.includes(clean)) {
      performers.push(clean);
    }
  };

  if (Array.isArray(song.primary_artists) && song.primary_artists.length > 0) {
    for (const pa of song.primary_artists) pushPerformer(pa?.name);
  } else if (song.primary_artist?.name) {
    pushPerformer(song.primary_artist.name);
  }
  if (Array.isArray(song.featured_artists)) {
    for (const fa of song.featured_artists) pushPerformer(fa?.name);
  }

  const rawDesc =
    typeof song?.description?.plain === 'string'
      ? song.description.plain
      : typeof song?.description_preview === 'string'
        ? song.description_preview
        : '';
  const cleanedDesc = decodeDisplayText(rawDesc)
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const description =
    cleanedDesc && cleanedDesc !== '?' && cleanedDesc.length >= 20
      ? cleanedDesc.slice(0, 700)
      : undefined;

  return {
    songId,
    trackTitle,
    performers,
    entries,
    description,
  };
}

function extractEntriesFromGeniusAlbumObject(album: any): GeniusCreditEntry[] {
  if (!album) return [];
  const entries: GeniusCreditEntry[] = [];

  const pushArtistList = (
    list: any[] | undefined,
    roleLabel: string,
    category: GeniusCreditCategory,
    priority: number
  ) => {
    if (!Array.isArray(list)) return;
    for (const artist of list) {
      const name = decodeDisplayText(artist?.name);
      if (!name) continue;
      entries.push({
        geniusArtistId: typeof artist?.id === 'number' ? artist.id : undefined,
        name,
        roleLabel,
        category,
        priority,
        photoUrl: sanitizeGeniusPhotoUrl(artist?.image_url),
      });
    }
  };

  // performance_groups / song_performances no objeto de álbum do Genius
  const groups: any[] = [
    ...(Array.isArray(album.performance_groups) ? album.performance_groups : []),
    ...(Array.isArray(album.song_performances) ? album.song_performances : []),
    ...(Array.isArray(album.custom_performances) ? album.custom_performances : []),
  ];

  for (const group of groups) {
    const roleInfo = classifyGeniusCustomRole(String(group?.label || ''));
    if (!roleInfo) continue;
    pushArtistList(
      group?.artists,
      roleInfo.label,
      roleInfo.category,
      roleInfo.priority
    );
  }

  return entries;
}

async function fetchGeniusSongDetailsById(songId: number): Promise<any | null> {
  if (songByIdCache.has(songId)) {
    return songByIdCache.get(songId);
  }

  const hasToken = isGeniusOfficialTokenConfigured();
  let json: any = null;

  // 1. Tenta API oficial autenticada quando EXPO_PUBLIC_GENIUS_ACCESS_TOKEN estiver definido
  if (hasToken) {
    json = await fetchGeniusJson(
      `${GENIUS_OFFICIAL_API}/songs/${songId}?text_format=plain`,
      true,
      6500
    );
  }

  // 2. Fallback para o endpoint público da API Web do Genius
  if (!json?.response?.song) {
    json = await fetchGeniusJson(
      `${GENIUS_WEB_API}/songs/${songId}`,
      false,
      6500
    );
  }

  const song = json?.response?.song || null;
  if (song) {
    songByIdCache.set(songId, song);
  }
  return song;
}

async function searchGeniusSongId(
  trackTitle: string,
  artistName: string
): Promise<number | null> {
  const cleanTrack = stripEditionSuffix(trackTitle);
  const cleanArtist = decodeDisplayText(artistName);
  const query = cleanArtist ? `${cleanTrack} ${cleanArtist}` : cleanTrack;
  if (!query.trim()) return null;

  const hasToken = isGeniusOfficialTokenConfigured();
  let hits: any[] = [];

  if (hasToken) {
    const officialJson = await fetchGeniusJson(
      `${GENIUS_OFFICIAL_API}/search?q=${encodeURIComponent(query)}`,
      true,
      6000
    );
    if (Array.isArray(officialJson?.response?.hits)) {
      hits = officialJson.response.hits;
    }
  }

  if (hits.length === 0) {
    const webJson = await fetchGeniusJson(
      `${GENIUS_WEB_API}/search/song?per_page=6&q=${encodeURIComponent(query)}`,
      false,
      6000
    );
    const sections: any[] = Array.isArray(webJson?.response?.sections)
      ? webJson.response.sections
      : [];
    const songSection = sections.find((s) => s?.type === 'song') || sections[0];
    if (Array.isArray(songSection?.hits)) {
      hits = songSection.hits;
    }
  }

  if (hits.length === 0) return null;

  const exactMatch = hits.find((h) => {
    const r = h?.result;
    if (!r?.id) return false;
    const hitTitle = String(r.title || r.title_with_featured || '');
    const hitArtist = String(r.primary_artist?.name || r.artist_names || '');
    return matchesTitle(hitTitle, trackTitle) && matchesArtist(hitArtist, artistName);
  });

  if (exactMatch?.result?.id) return Number(exactMatch.result.id);

  // Fallback suave: ao menos artista compatível e primeiro resultado relevante
  const artistMatch = hits.find((h) => {
    const r = h?.result;
    if (!r?.id) return false;
    const hitArtist = String(r.primary_artist?.name || r.artist_names || '');
    return matchesArtist(hitArtist, artistName);
  });

  return artistMatch?.result?.id ? Number(artistMatch.result.id) : null;
}

async function searchGeniusAlbumId(
  albumTitle: string,
  artistName: string
): Promise<{ id: number; name: string } | null> {
  const cleanAlbum = stripEditionSuffix(albumTitle);
  const cleanArtist = decodeDisplayText(artistName);
  const query = cleanArtist ? `${cleanAlbum} ${cleanArtist}` : cleanAlbum;
  if (!query.trim()) return null;

  const json = await fetchGeniusJson(
    `${GENIUS_WEB_API}/search/multi?per_page=6&q=${encodeURIComponent(query)}`,
    false,
    6500
  );
  const sections: any[] = Array.isArray(json?.response?.sections)
    ? json.response.sections
    : [];

  const albumSection = sections.find((s) => s?.type === 'album');
  const albumHits: any[] = Array.isArray(albumSection?.hits) ? albumSection.hits : [];

  const matchedAlbum = albumHits.find((h) => {
    const r = h?.result;
    if (!r?.id) return false;
    const hitName = String(r.name || '');
    const hitArtist = String(r.artist?.name || '');
    return matchesTitle(hitName, albumTitle) && matchesArtist(hitArtist, artistName);
  });

  if (matchedAlbum?.result?.id) {
    return {
      id: Number(matchedAlbum.result.id),
      name: decodeDisplayText(matchedAlbum.result.name || albumTitle),
    };
  }

  // Tenta também via top_hit se for tipo album
  const topSection = sections.find((s) => s?.type === 'top_hit');
  const topHits: any[] = Array.isArray(topSection?.hits) ? topSection.hits : [];
  const topAlbum = topHits.find((h) => {
    if (h?.type !== 'album' || !h?.result?.id) return false;
    return (
      matchesTitle(String(h.result.name || ''), albumTitle) &&
      matchesArtist(String(h.result.artist?.name || ''), artistName)
    );
  });
  if (topAlbum?.result?.id) {
    return {
      id: Number(topAlbum.result.id),
      name: decodeDisplayText(topAlbum.result.name || albumTitle),
    };
  }

  return null;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });

  await Promise.all(runners);
  return results;
}

/**
 * Busca os créditos completos de uma faixa específica na API do Genius
 * (produtores, compositores, engenheiros, mixagem, masterização, músicos e fotos oficiais).
 */
export async function fetchGeniusTrackCredits(params: {
  trackTitle: string;
  artistName: string;
}): Promise<GeniusTrackCredits | null> {
  const cacheKey = `${safeSemanticKey(params.artistName)}::${safeSemanticKey(
    stripEditionSuffix(params.trackTitle)
  )}`;
  const cached = songGeniusCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const songId = await searchGeniusSongId(params.trackTitle, params.artistName);
    if (!songId) {
      songGeniusCache.set(cacheKey, { data: null, cachedAt: Date.now() });
      return null;
    }

    const song = await fetchGeniusSongDetailsById(songId);
    const extracted = extractEntriesFromGeniusSong(song);
    songGeniusCache.set(cacheKey, { data: extracted, cachedAt: Date.now() });
    return extracted;
  } catch {
    return null;
  }
}

/**
 * Busca apenas os créditos gerais de produção do álbum no Genius (/search/multi + /albums/{id})
 * sem carregar os créditos individuais de cada faixa antecipadamente (esses são carregados
 * sob demanda somente quando o usuário clica no ícone de informação da faixa).
 */
export async function fetchGeniusAlbumCredits(params: {
  albumTitle: string;
  artistName: string;
  trackTitles?: string[];
}): Promise<GeniusAlbumCredits | null> {
  const cacheKey = `${safeSemanticKey(params.artistName)}::${safeSemanticKey(
    stripEditionSuffix(params.albumTitle)
  )}`;
  const cached = albumGeniusCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const foundAlbum = await searchGeniusAlbumId(params.albumTitle, params.artistName);

    if (foundAlbum) {
      const albumDetailJson = await fetchGeniusJson(
        `${GENIUS_WEB_API}/albums/${foundAlbum.id}`,
        false,
        6500
      );

      const albumObj = albumDetailJson?.response?.album;
      const albumEntries = extractEntriesFromGeniusAlbumObject(albumObj);

      if (albumEntries.length > 0) {
        const result: GeniusAlbumCredits = {
          albumId: foundAlbum.id,
          albumName: foundAlbum.name,
          albumEntries,
          tracks: [],
        };
        albumGeniusCache.set(cacheKey, { data: result, cachedAt: Date.now() });
        return result;
      }
    }

    albumGeniusCache.set(cacheKey, { data: null, cachedAt: Date.now() });
    return null;
  } catch {
    return null;
  }
}

async function searchGeniusArtistByName(
  personName: string
): Promise<{ id: number; name: string; imageUrl: string | null } | null> {
  const cleanName = decodeDisplayText(personName);
  if (!cleanName) return null;

  const json = await fetchGeniusJson(
    `${GENIUS_WEB_API}/search/artist?per_page=8&q=${encodeURIComponent(cleanName)}`,
    false,
    6500
  );
  const sections: any[] = Array.isArray(json?.response?.sections)
    ? json.response.sections
    : [];
  const artistSection = sections.find((s) => s?.type === 'artist') || sections[0];
  const hits: any[] = Array.isArray(artistSection?.hits) ? artistSection.hits : [];

  const targetKey = safeSemanticKey(cleanName.replace(/&/g, 'and'));
  const exact = hits.find((h) => {
    const r = h?.result;
    if (!r?.id || !r?.name) return false;
    return safeSemanticKey(String(r.name).replace(/&/g, 'and')) === targetKey;
  });
  const matched =
    exact ||
    hits.find((h) => {
      const r = h?.result;
      if (!r?.id || !r?.name) return false;
      return matchesArtist(String(r.name), cleanName);
    });

  if (!matched?.result?.id) return null;
  return {
    id: Number(matched.result.id),
    name: decodeDisplayText(matched.result.name || cleanName),
    imageUrl: sanitizeGeniusPhotoUrl(matched.result.image_url),
  };
}

/**
 * Busca o perfil oficial (foto, bio) e os álbuns nos quais um produtor,
 * compositor, engenheiro ou artista trabalhou no Genius de forma paginada (10 em 10).
 */
export async function fetchGeniusProducerDiscography(params: {
  personName: string;
  geniusArtistId?: number;
  page?: number;
  perPage?: number;
}): Promise<GeniusProducerProfileResult | null> {
  const cleanName = decodeDisplayText(params.personName);
  if (!cleanName) return null;

  const page = Math.max(1, params.page ?? 1);
  const perPage = Math.max(1, Math.min(20, params.perPage ?? 10));

  const cacheKey = `${params.geniusArtistId || ''}::${safeSemanticKey(cleanName)}::p${page}::n${perPage}`;
  const cached = producerProfileCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    let artistId = params.geniusArtistId;
    let resolvedName = cleanName;
    let photoUrl: string | null = null;

    if (!artistId) {
      const found = await searchGeniusArtistByName(cleanName);
      if (found) {
        artistId = found.id;
        resolvedName = found.name;
        photoUrl = found.imageUrl;
      }
    }

    if (!artistId) {
      producerProfileCache.set(cacheKey, { data: null, cachedAt: Date.now() });
      return null;
    }

    const hasToken = isGeniusOfficialTokenConfigured();
    const [artistDetailJson, songsPopJson, albumsPageJson] = await Promise.all([
      page === 1
        ? (async () => {
            if (hasToken) {
              const authJson = await fetchGeniusJson(
                `${GENIUS_OFFICIAL_API}/artists/${artistId}?text_format=plain`,
                true,
                6500
              );
              if (authJson?.response?.artist) return authJson;
            }
            return fetchGeniusJson(
              `${GENIUS_WEB_API}/artists/${artistId}?text_format=plain`,
              false,
              6500
            );
          })()
        : Promise.resolve(null),
      (async () => {
        if (hasToken) {
          const authJson = await fetchGeniusJson(
            `${GENIUS_OFFICIAL_API}/artists/${artistId}/songs?sort=popularity&per_page=${perPage}&page=${page}`,
            true,
            7000
          );
          if (Array.isArray(authJson?.response?.songs)) return authJson;
        }
        return fetchGeniusJson(
          `${GENIUS_WEB_API}/artists/${artistId}/songs?sort=popularity&per_page=${perPage}&page=${page}`,
          false,
          7000
        );
      })(),
      fetchGeniusJson(
        `${GENIUS_WEB_API}/artists/${artistId}/albums?per_page=${perPage}&page=${page}`,
        false,
        6500
      ),
    ]);

    const artistObj = artistDetailJson?.response?.artist;
    if (artistObj) {
      resolvedName = decodeDisplayText(artistObj.name || resolvedName);
      photoUrl =
        sanitizeGeniusPhotoUrl(artistObj.image_url) ||
        photoUrl;
    }

    const bio = decodeDisplayText(
      typeof artistObj?.description?.plain === 'string'
        ? artistObj.description.plain
        : typeof artistObj?.description_preview === 'string'
          ? artistObj.description_preview
          : ''
    );

    const albumMap = new Map<
      string,
      {
        geniusAlbumId?: number;
        title: string;
        artistName: string;
        coverUrl: string;
        releaseDate?: string;
        roles: Set<string>;
        isOwnWork: boolean;
      }
    >();

    const personKey = safeSemanticKey(resolvedName.replace(/&/g, 'and'));

    const upsertAlbum = (item: {
      geniusAlbumId?: number;
      title: string;
      artistName: string;
      coverUrl?: string | null;
      releaseDate?: string;
      roles: string[];
    }) => {
      const cleanTitle = decodeDisplayText(item.title);
      const cleanArtist = decodeDisplayText(item.artistName || resolvedName);
      if (!cleanTitle) return;
      const key = `${safeSemanticKey(stripEditionSuffix(cleanTitle))}::${safeSemanticKey(
        cleanArtist.replace(/&/g, 'and')
      )}`;
      if (!key || key === '::') return;

      const isOwn =
        safeSemanticKey(cleanArtist.replace(/&/g, 'and')) === personKey ||
        matchesArtist(cleanArtist, resolvedName);

      const existing = albumMap.get(key);
      if (existing) {
        for (const r of item.roles) {
          if (r) existing.roles.add(r);
        }
        if (!existing.coverUrl && item.coverUrl) {
          existing.coverUrl = item.coverUrl;
        }
        if (!existing.releaseDate && item.releaseDate) {
          existing.releaseDate = item.releaseDate;
        }
      } else {
        albumMap.set(key, {
          geniusAlbumId: item.geniusAlbumId,
          title: cleanTitle,
          artistName: cleanArtist,
          coverUrl: sanitizeGeniusPhotoUrl(item.coverUrl) || '',
          releaseDate: item.releaseDate || undefined,
          roles: new Set(item.roles.filter(Boolean)),
          isOwnWork: isOwn,
        });
      }
    };

    // 1. Álbuns diretos da página atual no Genius (10 por página)
    const directAlbums: any[] = Array.isArray(albumsPageJson?.response?.albums)
      ? albumsPageJson.response.albums
      : [];
    for (const alb of directAlbums) {
      if (!alb?.name) continue;
      const albArtist = decodeDisplayText(alb?.artist?.name || resolvedName);
      const isOwn = matchesArtist(albArtist, resolvedName);
      upsertAlbum({
        geniusAlbumId: typeof alb.id === 'number' ? alb.id : undefined,
        title: String(alb.name),
        artistName: albArtist,
        coverUrl: alb.cover_art_url || alb.cover_art_thumbnail_url,
        releaseDate: alb.release_date_components?.year
          ? String(alb.release_date_components.year)
          : undefined,
        roles: [isOwn ? 'Artista Principal' : 'Produtor / Créditos'],
      });
    }

    // 2. Músicas creditadas da página atual (10 por página para manter o carregamento leve)
    const rawSongs: any[] = Array.isArray(songsPopJson?.response?.songs)
      ? songsPopJson.response.songs
      : [];
    const songIds = rawSongs
      .map((s) => Number(s?.id || 0))
      .filter((sid) => sid > 0)
      .slice(0, perPage);

    const detailedSongs = await mapWithConcurrency(songIds, 4, (sid) =>
      fetchGeniusSongDetailsById(sid)
    );

    for (const song of detailedSongs) {
      const alb = song?.album;
      if (!alb?.name) continue;

      const rolesForPerson: string[] = [];
      const checkListHasPerson = (list: any[] | undefined): boolean => {
        if (!Array.isArray(list)) return false;
        return list.some(
          (a) =>
            (typeof a?.id === 'number' && a.id === artistId) ||
            (a?.name && matchesArtist(String(a.name), resolvedName))
        );
      };

      if (checkListHasPerson(song.producer_artists)) {
        rolesForPerson.push('Produtor');
      }
      if (checkListHasPerson(song.writer_artists)) {
        rolesForPerson.push('Compositor');
      }
      if (Array.isArray(song.custom_performances)) {
        for (const perf of song.custom_performances) {
          if (checkListHasPerson(perf?.artists)) {
            const roleInfo = classifyGeniusCustomRole(String(perf?.label || ''));
            if (roleInfo) rolesForPerson.push(roleInfo.label);
          }
        }
      }
      if (checkListHasPerson(song.featured_artists)) {
        rolesForPerson.push('Participação');
      }
      if (
        rolesForPerson.length === 0 &&
        song.primary_artist?.name &&
        matchesArtist(String(song.primary_artist.name), resolvedName)
      ) {
        rolesForPerson.push('Artista Principal');
      }
      if (rolesForPerson.length === 0) {
        rolesForPerson.push('Créditos');
      }

      const yearFromComponents = song?.release_date_components?.year
        ? String(song.release_date_components.year)
        : typeof song?.release_date === 'string'
          ? song.release_date.slice(0, 4)
          : undefined;

      upsertAlbum({
        geniusAlbumId: typeof alb.id === 'number' ? alb.id : undefined,
        title: String(alb.name),
        artistName: String(
          alb?.artist?.name || song?.primary_artist?.name || resolvedName
        ),
        coverUrl: alb.cover_art_url || song.song_art_image_thumbnail_url,
        releaseDate: yearFromComponents,
        roles: rolesForPerson,
      });
    }

    const albums: GeniusProducedAlbum[] = Array.from(albumMap.values())
      .map((entry) => ({
        geniusAlbumId: entry.geniusAlbumId,
        title: entry.title,
        artistName: entry.artistName,
        coverUrl: entry.coverUrl,
        releaseDate: entry.releaseDate,
        roles: Array.from(entry.roles).slice(0, 3),
        isOwnWork: entry.isOwnWork,
      }))
      .sort((a, b) => {
        const yearA = Number(a.releaseDate?.slice(0, 4) || 0);
        const yearB = Number(b.releaseDate?.slice(0, 4) || 0);
        return yearB - yearA;
      });

    const songsNextPage =
      typeof songsPopJson?.response?.next_page === 'number'
        ? songsPopJson.response.next_page
        : rawSongs.length >= perPage
          ? page + 1
          : null;
    const albumsNextPage =
      typeof albumsPageJson?.response?.next_page === 'number'
        ? albumsPageJson.response.next_page
        : directAlbums.length >= perPage
          ? page + 1
          : null;
    const nextPage = songsNextPage || albumsNextPage || null;

    const result: GeniusProducerProfileResult = {
      geniusArtistId: artistId,
      name: resolvedName,
      photoUrl,
      bio: bio && bio.length > 25 && bio !== '?' ? bio : undefined,
      albums,
      hasMore: nextPage !== null,
      nextPage,
    };

    producerProfileCache.set(cacheKey, { data: result, cachedAt: Date.now() });
    return result;
  } catch {
    return null;
  }
}
