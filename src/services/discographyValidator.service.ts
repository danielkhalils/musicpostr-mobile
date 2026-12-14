import { decodeDisplayText, safeSemanticKey } from '@/utils/text';
import { type CatalogAlbum } from './musicBrainz.service';
import {
  type DeezerAlbumCover,
  matchDeezerCover,
} from './artistImage.service';

export type VerifiedReleaseType = 'album' | 'ep' | 'single' | 'compilation';

export interface ItunesReleaseSignal {
  collectionId: number;
  title: string;
  cleanTitle: string;
  matchKey: string;
  exactKey: string;
  trackCount: number;
  releaseDate: string;
  coverMedium: string;
  coverBig: string;
  genreName: string;
  classification: VerifiedReleaseType;
}

export interface MultiSourceValidationResult {
  itunesByExact: Map<string, ItunesReleaseSignal>;
  itunesByBase: Map<string, ItunesReleaseSignal>;
  itunesAlbums: CatalogAlbum[];
  mbByBase: Map<string, VerifiedReleaseType>;
}

const VALIDATION_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas
const itunesCache = new Map<
  string,
  { items: ItunesReleaseSignal[]; cachedAt: number }
>();
const mbTypesCache = new Map<
  string,
  { map: Map<string, VerifiedReleaseType>; cachedAt: number }
>();

const MB_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeArtistKey(name: string): string {
  const decoded = decodeDisplayText(name);
  const replaced = decoded.replace(/&/g, 'and');
  return safeSemanticKey(replaced);
}

function artistMatchesTarget(candidateArtist: string, targetArtist: string): boolean {
  const target = normalizeArtistKey(targetArtist);
  const cand = normalizeArtistKey(candidateArtist);
  if (!target || !cand) return false;
  if (cand === target) return true;
  // Permite colaborações onde o artista alvo é o artista principal (ex.: "Anitta & Peso Pluma")
  const primaryCandidate = normalizeArtistKey(
    String(candidateArtist).split(/\s*(?:&|,|feat\.?|ft\.?|with|x)\s*/i)[0] || ''
  );
  return primaryCandidate === target;
}

export function cleanReleaseDisplayTitle(rawTitle: string): string {
  const decoded = decodeDisplayText(rawTitle);
  const cleaned = decoded.replace(/\s*[-–—]\s*(?:single|ep)\s*$/i, '').trim();
  return cleaned || decoded;
}

export function normalizeReleaseBaseKey(rawTitle: string): string {
  const cleaned = cleanReleaseDisplayTitle(rawTitle)
    .replace(
      /\s*\([^)]*(?:deluxe|super deluxe|remaster|edition|version|explicit|clean|bonus|expanded|anniversary|complete|standard|special|apple music|digital|target|intl|international)[^)]*\)/gi,
      ''
    )
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();
  return safeSemanticKey(cleaned || rawTitle);
}

export function normalizeReleaseExactKey(rawTitle: string): string {
  return safeSemanticKey(rawTitle);
}

const COMPILATION_OR_NOISE_PATTERNS: RegExp[] = [
  /\bgreatest\s+hits\b/i,
  /\bbest\s+of\b/i,
  /\bthe\s+essential\b/i,
  /\bessential\s+collection\b/i,
  /\banthology\b/i,
  /\bplatinum\s+collection\b/i,
  /\bultimate\s+collection\b/i,
  /\bcomplete\s+collection\b/i,
  /\bgold\s+collection\b/i,
  /\bkaraoke\b/i,
  /\btribute\s+to\b/i,
  /\bin\s+the\s+style\s+of\b/i,
  /\bmade\s+famous\s+by\b/i,
  /\btrack\s+by\s+track\b/i,
  /\bcommentary\b/i,
  /\bmegamix\b/i,
  /\bnon[- ]stop\s+mix\b/i,
  /\bgrandes\s+sucessos\b/i,
  /\bas\s+melhores\b/i,
  /\bnovo\s+millennium\b/i,
  /\bserie\s+bis\b/i,
  /\bsérie\s+bis\b/i,
  /\bsem\s+limites\b/i,
];

const EXPLICIT_SINGLE_PATTERNS: RegExp[] = [
  /\s*[-–—]\s*single\s*$/i,
  /\(\s*single(?:\s+version)?\s*\)/i,
  /\[\s*single\s*\]/i,
];

const SINGLE_VARIANT_PATTERNS: RegExp[] = [
  /\(\s*(?:sped\s*up|slowed(?:\s*\+\s*reverb)?|radio\s*edit|instrumental|a\s*cappella|acapella|club\s*mix|extended\s*mix|remix|remixes|acoustic\s+version|stripped|edit)\s*\)/i,
];

const EXPLICIT_EP_PATTERNS: RegExp[] = [
  /\s*[-–—]\s*ep\s*$/i,
  /\(\s*ep\s*\)/i,
  /\[\s*ep\s*\]/i,
  /\bep\s*$/i,
];

/**
 * Classificação local (fora da API) baseada em padrões editoriais de título e contagem de faixas.
 * Padrão da indústria (RIAA / Apple Music / Spotify / Official Charts):
 * - 1 a 3 faixas -> Single
 * - 4 a 6 faixas -> EP
 * - 7+ faixas -> Álbum Oficial (exceto se marcado explicitamente como EP ou compilação)
 */
export function classifyReleaseLocally(
  title: string,
  trackCount?: number
): VerifiedReleaseType | null {
  const t = String(title || '').trim();
  if (!t) return null;

  if (COMPILATION_OR_NOISE_PATTERNS.some((re) => re.test(t))) {
    return 'compilation';
  }
  if (EXPLICIT_SINGLE_PATTERNS.some((re) => re.test(t))) {
    return 'single';
  }
  if (EXPLICIT_EP_PATTERNS.some((re) => re.test(t))) {
    return 'ep';
  }

  if (typeof trackCount === 'number' && trackCount > 0) {
    if (trackCount <= 3) return 'single';
    if (trackCount <= 6) return 'ep';
    if (trackCount >= 7) return 'album';
  }

  if (SINGLE_VARIANT_PATTERNS.some((re) => re.test(t))) {
    return 'single';
  }

  return null;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 6000,
  headers?: Record<string, string>
): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function upgradeArtwork(rawUrl: string | undefined, size: number): string {
  if (!rawUrl) return '';
  const suffix = size <= 400 ? `${size}x${size}bb-80` : `${size}x${size}bb`;
  return rawUrl.replace(/\/\d+x\d+bb(?:-\d+)?(\.[a-z0-9]+)$/i, `/${suffix}$1`);
}

/**
 * Fonte externa #1: iTunes / Apple Music Search API.
 * Fornece `trackCount` oficial da gravadora e os sufixos obrigatórios `- Single` / `- EP`.
 */
export async function fetchItunesArtistValidation(
  artistName: string
): Promise<ItunesReleaseSignal[]> {
  const key = normalizeArtistKey(artistName);
  if (!key) return [];

  const cached = itunesCache.get(key);
  if (cached && Date.now() - cached.cachedAt < VALIDATION_TTL_MS) {
    return cached.items;
  }

  const json = await fetchJsonWithTimeout(
    `https://itunes.apple.com/search?term=${encodeURIComponent(
      artistName.trim()
    )}&media=music&entity=album&limit=100`,
    6000
  );

  const results: any[] = Array.isArray(json?.results) ? json.results : [];
  const items: ItunesReleaseSignal[] = [];

  for (const row of results) {
    if (!row?.collectionId || !row?.collectionName) continue;
    const rowArtist = String(row.artistName || '').trim();
    if (!artistMatchesTarget(rowArtist, artistName)) continue;

    const rawTitle = String(row.collectionName).trim();
    const trackCount = Number(row.trackCount || 0);
    const localClass = classifyReleaseLocally(rawTitle, trackCount);

    let classification: VerifiedReleaseType = localClass || 'album';
    if (!localClass) {
      if (trackCount > 0 && trackCount <= 3) classification = 'single';
      else if (trackCount >= 4 && trackCount <= 6) classification = 'ep';
      else classification = 'album';
    }

    const coverSmall = String(row.artworkUrl100 || row.artworkUrl60 || '');
    items.push({
      collectionId: Number(row.collectionId),
      title: rawTitle,
      cleanTitle: cleanReleaseDisplayTitle(rawTitle),
      matchKey: normalizeReleaseBaseKey(rawTitle),
      exactKey: normalizeReleaseExactKey(rawTitle),
      trackCount,
      releaseDate: String(row.releaseDate || '').slice(0, 10),
      coverMedium: upgradeArtwork(coverSmall, 250) || coverSmall,
      coverBig: upgradeArtwork(coverSmall, 400) || coverSmall,
      genreName: String(row.primaryGenreName || 'Música'),
      classification,
    });
  }

  itunesCache.set(key, { items, cachedAt: Date.now() });
  return items;
}

const DISQUALIFYING_MB_SECONDARY_TYPES = new Set([
  'compilation',
  'remix',
  'dj-mix',
  'demo',
  'interview',
  'audiobook',
  'audio drama',
  'spokenword',
  'mixtape/street',
]);

/**
 * Fonte externa #2: MusicBrainz Release-Groups (base editorial curada).
 * Garante validação independente mesmo quando o artista veio do Deezer (`dz-artist-*`) ou Supabase.
 */
export async function fetchMusicBrainzReleaseTypes(
  artistName: string,
  knownArtistId?: string
): Promise<Map<string, VerifiedReleaseType>> {
  const key = normalizeArtistKey(artistName);
  if (!key) return new Map();

  const cached = mbTypesCache.get(key);
  if (cached && Date.now() - cached.cachedAt < VALIDATION_TTL_MS) {
    return cached.map;
  }

  let mbId = knownArtistId && UUID_REGEX.test(knownArtistId) ? knownArtistId : '';
  if (!mbId) {
    const searchJson = await fetchJsonWithTimeout(
      `https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(
        `artist:"${artistName.trim()}"`
      )}&limit=5&fmt=json`,
      5500,
      MB_HEADERS
    );
    const artists: any[] = Array.isArray(searchJson?.artists)
      ? searchJson.artists
      : [];
    const exact =
      artists.find((a) => normalizeArtistKey(a?.name || '') === key) ||
      artists[0];
    if (exact?.id) {
      mbId = String(exact.id);
    }
  }

  const map = new Map<string, VerifiedReleaseType>();
  if (!mbId) {
    mbTypesCache.set(key, { map, cachedAt: Date.now() });
    return map;
  }

  const rgJson = await fetchJsonWithTimeout(
    `https://musicbrainz.org/ws/2/release-group?artist=${encodeURIComponent(
      mbId
    )}&limit=100&offset=0&fmt=json`,
    6500,
    MB_HEADERS
  );

  const rgs: any[] = Array.isArray(rgJson?.['release-groups'])
    ? rgJson['release-groups']
    : [];

  // Prioridade editorial no MusicBrainz: se um título existe como Studio Album oficial, ele tem precedência sobre single homônimo no mapa por baseKey
  const priority: Record<VerifiedReleaseType, number> = {
    album: 4,
    ep: 3,
    single: 2,
    compilation: 1,
  };

  for (const rg of rgs) {
    const title = String(rg?.title || '').trim();
    const baseKey = normalizeReleaseBaseKey(title);
    if (!baseKey) continue;

    const pt = String(rg?.['primary-type'] || '').toLowerCase();
    const sec: string[] = Array.isArray(rg?.['secondary-types'])
      ? rg['secondary-types'].map((s: string) => String(s).toLowerCase())
      : [];

    let verdict: VerifiedReleaseType | null = null;
    if (sec.some((s) => DISQUALIFYING_MB_SECONDARY_TYPES.has(s))) {
      verdict = 'compilation';
    } else if (pt === 'album' && sec.length === 0) {
      verdict = 'album';
    } else if (pt === 'ep') {
      verdict = 'ep';
    } else if (pt === 'single') {
      verdict = 'single';
    } else if (pt === 'album' && sec.includes('live')) {
      // Álbum ao vivo no MusicBrainz: não é álbum de estúdio oficial
      verdict = 'compilation';
    }

    if (!verdict) continue;
    const prev = map.get(baseKey);
    if (!prev || priority[verdict] > priority[prev]) {
      map.set(baseKey, verdict);
    }
  }

  mbTypesCache.set(key, { map, cachedAt: Date.now() });
  return map;
}

/**
 * Carrega todas as fontes de validação cruzada em paralelo (iTunes + MusicBrainz).
 */
export async function fetchMultiSourceArtistValidation(
  artistName: string,
  artistId?: string
): Promise<MultiSourceValidationResult> {
  const [itunesItems, mbByBase] = await Promise.all([
    fetchItunesArtistValidation(artistName).catch(() => []),
    fetchMusicBrainzReleaseTypes(artistName, artistId).catch(
      () => new Map<string, VerifiedReleaseType>()
    ),
  ]);

  const itunesByExact = new Map<string, ItunesReleaseSignal>();
  const itunesByBase = new Map<string, ItunesReleaseSignal>();

  const rankItunes = (item: ItunesReleaseSignal) =>
    item.classification === 'album'
      ? 400 + item.trackCount
      : item.classification === 'ep'
        ? 200 + item.trackCount
        : item.classification === 'single'
          ? 100 + item.trackCount
          : 0;

  for (const item of itunesItems) {
    if (item.exactKey && !itunesByExact.has(item.exactKey)) {
      itunesByExact.set(item.exactKey, item);
    }
    if (item.matchKey) {
      const prev = itunesByBase.get(item.matchKey);
      if (!prev || rankItunes(item) > rankItunes(prev)) {
        itunesByBase.set(item.matchKey, item);
      }
    }
  }

  const itunesAlbums: CatalogAlbum[] = itunesItems
    .filter((it) => it.classification !== 'compilation')
    .map((it) => ({
      id: `it-album-${it.collectionId}`,
      title: it.cleanTitle || it.title,
      cover_xl: it.coverBig,
      cover_big: it.coverBig,
      cover_medium: it.coverMedium,
      cover_small: it.coverMedium,
      artist: { id: artistId || '', name: artistName },
      release_date: it.releaseDate,
      record_type:
        it.classification === 'ep'
          ? 'ep'
          : it.classification === 'single'
            ? 'single'
            : 'album',
      genreName: it.genreName,
      label: 'Oficial',
      communityRating: 0,
      totalReviews: 0,
      listenersCount: 0,
      listenedByMe: false,
      isFavorite: false,
      tracks: { data: [] },
      reviews: [],
    }));

  return {
    itunesByExact,
    itunesByBase,
    itunesAlbums,
    mbByBase,
  };
}

/**
 * Reconcilia toda a discografia de um artista validando por consenso entre:
 * 1) MusicBrainz (curadoria editorial)
 * 2) iTunes / Apple Music (`trackCount` oficial + sufixo `- Single` / `- EP`)
 * 3) Deezer (`record_type` + `nb_tracks`, filtrando `compile`)
 * 4) Regras locais fora da API (padrões de título, edições deluxe, remixes, compilações)
 *
 * Garante separação estrita e mutuamente exclusiva entre `albums` (Álbuns Oficiais)
 * e `epsAndSingles` (Singles e EPs).
 */
export function reconcileArtistDiscography(params: {
  candidates: CatalogAlbum[];
  validation?: MultiSourceValidationResult | null;
  deezerAlbums?: DeezerAlbumCover[];
  deezerCoverIndex?: {
    exact: Map<string, DeezerAlbumCover>;
    base: Map<string, DeezerAlbumCover>;
  } | null;
}): {
  albums: CatalogAlbum[];
  epsAndSingles: CatalogAlbum[];
} {
  const { candidates, validation, deezerAlbums = [], deezerCoverIndex } = params;

  const deezerByExact = new Map<string, DeezerAlbumCover>();
  const deezerByBase = new Map<string, DeezerAlbumCover>();
  for (const dz of deezerAlbums) {
    const ek = normalizeReleaseExactKey(dz.title);
    const bk = normalizeReleaseBaseKey(dz.title);
    if (ek && !deezerByExact.has(ek)) deezerByExact.set(ek, dz);
    if (bk && !deezerByBase.has(bk)) deezerByBase.set(bk, dz);
  }

  const resolveVerdict = (item: CatalogAlbum): VerifiedReleaseType => {
    const exactKey = normalizeReleaseExactKey(item.title);
    const baseKey = normalizeReleaseBaseKey(item.title);

    const itExact = validation?.itunesByExact.get(exactKey);
    const itBase = validation?.itunesByBase.get(baseKey);
    const it = itExact || itBase;
    const mb = validation?.mbByBase.get(baseKey);
    const dz = deezerByExact.get(exactKey) || deezerByBase.get(baseKey);

    const knownTrackCount =
      it?.trackCount ||
      dz?.trackCount ||
      (item.tracks?.data?.length ? item.tracks.data.length : undefined);

    const local = classifyReleaseLocally(item.title, knownTrackCount);

    // 1. Filtra compilações / coletâneas / karaokê / tributos
    if (local === 'compilation') return 'compilation';
    if (mb === 'compilation' && it?.classification !== 'album') {
      return 'compilation';
    }

    // 2. Sufixos explícitos no título do próprio item (`- Single`, `- EP`, `(Remix)`, `(Sped Up)`)
    if (EXPLICIT_SINGLE_PATTERNS.some((re) => re.test(item.title))) {
      return 'single';
    }
    if (EXPLICIT_EP_PATTERNS.some((re) => re.test(item.title))) {
      return 'ep';
    }
    if (SINGLE_VARIANT_PATTERNS.some((re) => re.test(item.title))) {
      return 'single';
    }

    // 3. Consenso forte entre MusicBrainz e iTunes
    if (mb && it && mb === it.classification) {
      return mb;
    }

    // 4. Contagem oficial de faixas (iTunes/Deezer) é decisiva quando disponível
    if (it && it.trackCount > 0) {
      if (it.classification === 'single') {
        // Só mantém como álbum se o próprio item for de estúdio no MusicBrainz e tiver ID de álbum confirmado
        if (mb === 'album' && item.record_type === 'album' && !item.id.startsWith('it-album-')) {
          return 'album';
        }
        return 'single';
      }
      if (it.classification === 'ep') {
        if (mb === 'album' && it.trackCount >= 7) return 'album';
        return 'ep';
      }
      if (it.classification === 'album') {
        // Confirmação forte de álbum oficial (7+ faixas)
        if (mb === 'single' || mb === 'ep') {
          return it.trackCount >= 8 ? 'album' : mb;
        }
        return 'album';
      }
    }

    // 5. Curadoria editorial do MusicBrainz
    if (mb) {
      return mb;
    }

    // 6. Regra local com trackCount do Deezer ou heurística
    if (local) {
      return local;
    }

    // 7. Fallback controlado para o record_type original (Deezer/Supabase)
    if (dz?.record_type === 'single' || item.record_type === 'single') {
      return 'single';
    }
    if (dz?.record_type === 'ep' || item.record_type === 'ep') {
      return 'ep';
    }
    return 'album';
  };

  // Preferência de dedupe: mantém IDs do Supabase/MusicBrainz (UUID) ou com avaliações, e enriquece capas via Deezer/iTunes
  const scoreCandidate = (a: CatalogAlbum): number => {
    let score = 0;
    if (a.totalReviews > 0) score += 50;
    if (UUID_REGEX.test(a.id)) score += 30;
    else if (a.id.startsWith('dz-album-')) score += 20;
    else if (a.id.startsWith('it-album-')) score += 15;
    if (a.cover_medium || a.cover_big) score += 10;
    if (a.release_date && a.release_date.length >= 4) score += 5;
    return score;
  };

  const enrichCover = (item: CatalogAlbum): CatalogAlbum => {
    const cleanTitle = cleanReleaseDisplayTitle(item.title) || item.title;
    let updated: CatalogAlbum = { ...item, title: cleanTitle };

    if (deezerCoverIndex) {
      const matched = matchDeezerCover(cleanTitle, deezerCoverIndex);
      if (matched) {
        updated = {
          ...updated,
          cover_xl: matched.cover_xl || updated.cover_xl,
          cover_big: matched.cover_big || updated.cover_big,
          cover_medium: matched.cover_medium || updated.cover_medium,
          cover_small: matched.cover_small || updated.cover_small,
          release_date: updated.release_date || matched.release_date,
        };
      }
    }

    if (!updated.cover_medium && !updated.cover_big && validation) {
      const itMatch =
        validation.itunesByExact.get(normalizeReleaseExactKey(item.title)) ||
        validation.itunesByBase.get(normalizeReleaseBaseKey(item.title));
      if (itMatch) {
        updated = {
          ...updated,
          cover_xl: itMatch.coverBig,
          cover_big: itMatch.coverBig,
          cover_medium: itMatch.coverMedium,
          cover_small: itMatch.coverMedium,
          release_date: updated.release_date || itMatch.releaseDate,
        };
      }
    }

    return updated;
  };

  const albumsMap = new Map<string, CatalogAlbum>();
  const epsSinglesMap = new Map<string, CatalogAlbum>();

  // Passo 1: classifica todos os candidatos
  const classified: { item: CatalogAlbum; verdict: VerifiedReleaseType }[] = [];
  for (const raw of candidates) {
    if (!raw?.id || !raw?.title) continue;
    const verdict = resolveVerdict(raw);
    if (verdict === 'compilation') continue;
    classified.push({ item: raw, verdict });
  }

  // Passo 2: popula Álbuns Oficiais (deduplicados por baseKey para não duplicar edição normal + Deluxe)
  for (const { item, verdict } of classified) {
    if (verdict !== 'album') continue;
    const baseKey = normalizeReleaseBaseKey(item.title);
    if (!baseKey) continue;

    const normalized: CatalogAlbum = {
      ...enrichCover(item),
      record_type: 'album',
    };
    const existing = albumsMap.get(baseKey);
    if (!existing || scoreCandidate(normalized) > scoreCandidate(existing)) {
      albumsMap.set(baseKey, {
        ...normalized,
        cover_xl: normalized.cover_xl || existing?.cover_xl || '',
        cover_big: normalized.cover_big || existing?.cover_big || '',
        cover_medium: normalized.cover_medium || existing?.cover_medium || '',
        release_date: normalized.release_date || existing?.release_date || '',
      });
    }
  }

  // Passo 3: popula Singles e EPs (deduplicados por exactKey e evitando duplicata idêntica de álbum oficial)
  for (const { item, verdict } of classified) {
    if (verdict !== 'ep' && verdict !== 'single') continue;
    const baseKey = normalizeReleaseBaseKey(item.title);
    const exactKey = normalizeReleaseExactKey(cleanReleaseDisplayTitle(item.title));
    if (!exactKey) continue;

    // Se o mesmo ID já foi promovido a Álbum Oficial, nunca duplica em Singles/EPs
    const albumSameBase = albumsMap.get(baseKey);
    if (albumSameBase && albumSameBase.id === item.id) {
      continue;
    }

    const normalized: CatalogAlbum = {
      ...enrichCover(item),
      record_type: verdict,
    };
    const existing = epsSinglesMap.get(exactKey);
    if (!existing || scoreCandidate(normalized) > scoreCandidate(existing)) {
      epsSinglesMap.set(exactKey, {
        ...normalized,
        cover_xl: normalized.cover_xl || existing?.cover_xl || '',
        cover_big: normalized.cover_big || existing?.cover_big || '',
        cover_medium: normalized.cover_medium || existing?.cover_medium || '',
        release_date: normalized.release_date || existing?.release_date || '',
      });
    }
  }

  const sortByDateDesc = (a: CatalogAlbum, b: CatalogAlbum) =>
    String(b.release_date || '').localeCompare(String(a.release_date || ''));

  return {
    albums: Array.from(albumsMap.values()).sort(sortByDateDesc),
    epsAndSingles: Array.from(epsSinglesMap.values()).sort(sortByDateDesc),
  };
}
