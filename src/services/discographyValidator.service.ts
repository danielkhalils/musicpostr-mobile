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
  artistName: string;
  trackCount: number;
  releaseDate: string;
  coverMedium: string;
  coverBig: string;
  genreName: string;
  classification: VerifiedReleaseType;
  fromOfficialLookup?: boolean;
}

export interface MultiSourceValidationResult {
  itunesByExact: Map<string, ItunesReleaseSignal>;
  itunesByBase: Map<string, ItunesReleaseSignal>;
  itunesAlbums: CatalogAlbum[];
  mbByBase: Map<string, VerifiedReleaseType>;
  mbDisqualifiedBase: Set<string>;
  usedOfficialItunesLookup: boolean;
}

const VALIDATION_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas
const itunesCache = new Map<
  string,
  { items: ItunesReleaseSignal[]; fromLookup: boolean; cachedAt: number }
>();
const mbTypesCache = new Map<
  string,
  {
    map: Map<string, VerifiedReleaseType>;
    disqualified: Set<string>;
    cachedAt: number;
  }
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

const VARIOUS_ARTISTS_PATTERNS = [
  /^various\s+artists?$/i,
  /^v[aá]rios\s+artistas?$/i,
  /^original\s+(?:motion\s+picture|broadway|cast|television)/i,
  /^soundtrack$/i,
];

/**
 * Verifica se o crédito de artista pertence ao artista principal alvo,
 * descartando "Various Artists", tributos e participações extras (`feat.`/`ft.`).
 */
export function artistMatchesTarget(
  candidateArtist: string,
  targetArtist: string
): boolean {
  const rawCand = decodeDisplayText(candidateArtist).trim();
  const target = normalizeArtistKey(targetArtist);
  const cand = normalizeArtistKey(rawCand);
  if (!target || !cand) return false;
  if (VARIOUS_ARTISTS_PATTERNS.some((re) => re.test(rawCand))) return false;
  if (cand === target) return true;

  // Descarta participações onde o artista alvo aparece apenas como convidado (feat./ft./with)
  const featSplit = rawCand.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i);
  const mainCredit = featSplit[0] || '';
  if (normalizeArtistKey(mainCredit) === target) return true;

  // Permite álbuns colaborativos oficiais onde ambos são artistas principais ("A & B" ou "A, B")
  const primaryParts = mainCredit
    .split(/\s*(?:&|,|\band\b|\bx\b)\s*/i)
    .map((p) => normalizeArtistKey(p))
    .filter(Boolean);

  return primaryParts.length <= 2 && primaryParts.includes(target);
}

export function cleanReleaseDisplayTitle(rawTitle: string): string {
  const decoded = decodeDisplayText(rawTitle);
  const cleaned = decoded.replace(/\s*[-–—]\s*(?:single|ep)\s*$/i, '').trim();
  return cleaned || decoded;
}

const EDITION_SUFFIX_REGEX =
  /\s*\([^)]*(?:deluxe|super deluxe|remaster|edition|version|explicit|clean|bonus|expanded|anniversary|complete|standard|special|apple music|spotify|digital|target|intl|international|tour|platinum|collector|legacy|extended)[^)]*\)/gi;

export function hasEditionSuffix(rawTitle: string): boolean {
  const decoded = decodeDisplayText(rawTitle);
  // Preserva "(Taylor's Version)" e equivalentes autorais
  if (/\(\s*[^)]+'s\s+version\s*\)/i.test(decoded)) return false;
  return EDITION_SUFFIX_REGEX.test(decoded);
}

export function normalizeReleaseBaseKey(rawTitle: string): string {
  const decoded = cleanReleaseDisplayTitle(rawTitle);
  const cleaned = decoded
    .replace(
      /\s*\((?!\s*[^)]+'s\s+version\s*\))[^)]*(?:deluxe|super deluxe|remaster|edition|version|explicit|clean|bonus|expanded|anniversary|complete|standard|special|apple music|spotify|digital|target|intl|international|tour|platinum|collector|legacy|extended)[^)]*\)/gi,
      ''
    )
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();
  return safeSemanticKey(cleaned || rawTitle);
}

export function normalizeReleaseExactKey(rawTitle: string): string {
  return safeSemanticKey(rawTitle);
}

/**
 * Padrões de lançamentos extras / não-estúdio que NUNCA devem aparecer em "Álbuns Oficiais":
 * coletâneas, covers, tributos, karaokê, álbuns ao vivo, sessões, remixes, instrumentais,
 * trilhas sonoras, demos, raridades e comentários.
 */
const EXTRA_OR_NON_STUDIO_PATTERNS: RegExp[] = [
  // Coletâneas / Compilações / Box Sets / Raridades
  /\bgreatest\s+hits\b/i,
  /\bbest\s+of\b/i,
  /\bthe\s+essential\b/i,
  /\bessential\s+collection\b/i,
  /\banthology\b/i,
  /\bplatinum\s+collection\b/i,
  /\bultimate\s+collection\b/i,
  /\bcomplete\s+collection\b/i,
  /\bgold\s+collection\b/i,
  /\bbox\s+set\b/i,
  /\bthe\s+singles\s+collection\b/i,
  /\bgrandes\s+sucessos\b/i,
  /\bas\s+melhores\b/i,
  /\bnovo\s+millennium\b/i,
  /\bserie\s+bis\b/i,
  /\bsérie\s+bis\b/i,
  /\bsem\s+limites\b/i,
  /\bb[- ]sides?\b/i,
  /\brarities\b/i,
  /\bdemos?\s*(?:&\s*rarities|collection|album)?\s*$/i,
  /\(\s*demos?\s*\)/i,
  /\btrack\s+by\s+track\b/i,
  /\bcommentary\b/i,

  // Covers / Tributos / Karaokê / Versões de terceiros
  /\bkaraoke\b/i,
  /\btribute\s+to\b/i,
  /\ba\s+tribute\b/i,
  /\bin\s+the\s+style\s+of\b/i,
  /\bmade\s+famous\s+by\b/i,
  /\bperformed\s+by\b/i,
  /\blullaby\s+(?:renditions|versions|tribute)\b/i,
  /\bpiano\s+tribute\b/i,
  /\bstring\s+quartet\b/i,
  /\b8[- ]bit\b/i,
  /\bmusic\s+box\b/i,
  /\bcover(?:s)?\s+(?:album|collection|versions?)\b/i,
  /\(\s*cover\s*\)/i,
  /\[\s*cover\s*\]/i,

  // Álbuns ao Vivo / Concertos / Sessões de Streaming
  /\blive\s+(?:at|from|in|on|concert|album|session|sessions)\b/i,
  /\(\s*live(?:\s+[^)]*)?\s*\)/i,
  /\[\s*live(?:\s+[^\]]*)?\s*\]/i,
  /\bao\s+vivo\b/i,
  /\bmtv\s+unplugged\b/i,
  /\bunplugged\b/i,
  /\bac[uú]stico\s+mtv\b/i,
  /\bspotify\s+singles\b/i,
  /\bapple\s+music\s+(?:home\s+)?session/i,
  /\bamazon\s+music\s+original/i,
  /\bdeezer\s+sessions?\b/i,
  /\bbbc\s+(?:radio|live|sessions?)\b/i,
  /\blive\s+lounge\b/i,
  /\btiny\s+desk\b/i,
  /\bsessions?\s+(?:at|from)\b/i,

  // Remixes / Instrumentais / Sped Up / Slowed
  /\bremix\s+album\b/i,
  /\bthe\s+remixes\b/i,
  /\(\s*remixes\s*\)/i,
  /\bmegamix\b/i,
  /\bnon[- ]stop\s+mix\b/i,
  /\(\s*instrumentals?\s*\)/i,
  /\[\s*instrumentals?\s*\]/i,
  /\binstrumental\s+(?:album|edition|version)\b/i,
  /\(\s*(?:sped\s*up|slowed(?:\s*\+\s*reverb)?|nightcore)\s*(?:edition|version|album)?\s*\)/i,
  /\bsped\s*up\s+(?:edition|version|album)\b/i,

  // Trilhas sonoras
  /\boriginal\s+motion\s+picture\s+(?:soundtrack|score)\b/i,
  /\boriginal\s+(?:television|film|movie|video\s+game)\s+(?:soundtrack|score)\b/i,
  /\(\s*ost\s*\)/i,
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
 * Classificação local baseada em padrões editoriais de título e contagem de faixas.
 * Importante: não rebaixa automaticamente lançamentos de 4–6 faixas para EP quando
 * podem ser álbuns oficiais nos streamings (>= 30 min, ex.: Inbred / Golden Age da Ethel Cain).
 */
export function classifyReleaseLocally(
  title: string,
  trackCount?: number,
  options?: { allowMidTrackCountAsEp?: boolean }
): VerifiedReleaseType | null {
  const t = String(title || '').trim();
  if (!t) return null;

  if (EXTRA_OR_NON_STUDIO_PATTERNS.some((re) => re.test(t))) {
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
    if (trackCount >= 7) return 'album';
    if (options?.allowMidTrackCountAsEp && trackCount <= 6) return 'ep';
  }

  if (SINGLE_VARIANT_PATTERNS.some((re) => re.test(t))) {
    return 'single';
  }

  return null;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 6500,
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
 * Fonte externa #1: Apple Music / iTunes Official Artist Lookup.
 *
 * Primeiro resolve o `artistId` oficial e busca `/lookup?id={artistId}&entity=album&limit=200`,
 * que retorna exatamente a discografia da página oficial do artista no Apple Music
 * (mesma regra DDEX de Spotify e YouTube Music: 7+ faixas OU >= 30 min sem sufixo `- EP` = Álbum).
 */
export async function fetchItunesArtistValidation(
  artistName: string
): Promise<{ items: ItunesReleaseSignal[]; fromLookup: boolean }> {
  const key = normalizeArtistKey(artistName);
  if (!key) return { items: [], fromLookup: false };

  const cached = itunesCache.get(key);
  if (cached && Date.now() - cached.cachedAt < VALIDATION_TTL_MS) {
    return { items: cached.items, fromLookup: cached.fromLookup };
  }

  let results: any[] = [];
  let fromLookup = false;

  // Passo 1: Resolve o ID oficial do artista no Apple Music / iTunes
  const artistSearch = await fetchJsonWithTimeout(
    `https://itunes.apple.com/search?term=${encodeURIComponent(
      artistName.trim()
    )}&media=music&entity=musicArtist&limit=10`,
    5500
  );

  const artistCandidates: any[] = Array.isArray(artistSearch?.results)
    ? artistSearch.results
    : [];
  const exactArtist = artistCandidates.find(
    (a) =>
      a?.artistId &&
      normalizeArtistKey(String(a.artistName || '')) === key
  );

  if (exactArtist?.artistId) {
    const lookupJson = await fetchJsonWithTimeout(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(
        String(exactArtist.artistId)
      )}&entity=album&limit=200`,
      6500
    );
    const lookupResults: any[] = Array.isArray(lookupJson?.results)
      ? lookupJson.results.filter((r: any) => r?.wrapperType === 'collection')
      : [];
    if (lookupResults.length > 0) {
      results = lookupResults;
      fromLookup = true;
    }
  }

  // Fallback para busca direta se o lookup não retornou coleções
  if (results.length === 0) {
    const searchJson = await fetchJsonWithTimeout(
      `https://itunes.apple.com/search?term=${encodeURIComponent(
        artistName.trim()
      )}&media=music&entity=album&limit=100`,
      6000
    );
    results = Array.isArray(searchJson?.results) ? searchJson.results : [];
  }

  const items: ItunesReleaseSignal[] = [];

  for (const row of results) {
    if (!row?.collectionId || !row?.collectionName) continue;
    const rowArtist = String(row.artistName || '').trim();
    if (!artistMatchesTarget(rowArtist, artistName)) continue;

    const rawTitle = String(row.collectionName).trim();
    const trackCount = Number(row.trackCount || 0);

    // Padrão Apple Music / Spotify / YouTube Music:
    // - Singles sempre trazem `- Single` ou <= 3 faixas
    // - EPs sempre trazem `- EP` (ou <= 6 faixas com < 30 min, que a Apple marca com `- EP`)
    // - Projetos de 4+ faixas SEM sufixo `- EP` / `- Single` na página oficial (ex.: Inbred, Golden Age)
    //   são Álbuns oficiais nos streamings (Spotify / YouTube Music / Apple Music)
    let classification: VerifiedReleaseType;
    if (EXTRA_OR_NON_STUDIO_PATTERNS.some((re) => re.test(rawTitle))) {
      classification = 'compilation';
    } else if (
      EXPLICIT_SINGLE_PATTERNS.some((re) => re.test(rawTitle)) ||
      SINGLE_VARIANT_PATTERNS.some((re) => re.test(rawTitle))
    ) {
      classification = 'single';
    } else if (EXPLICIT_EP_PATTERNS.some((re) => re.test(rawTitle))) {
      classification = 'ep';
    } else if (trackCount > 0 && trackCount <= 3) {
      classification = 'single';
    } else {
      classification = 'album';
    }

    const coverSmall = String(row.artworkUrl100 || row.artworkUrl60 || '');
    items.push({
      collectionId: Number(row.collectionId),
      title: rawTitle,
      cleanTitle: cleanReleaseDisplayTitle(rawTitle),
      matchKey: normalizeReleaseBaseKey(rawTitle),
      exactKey: normalizeReleaseExactKey(rawTitle),
      artistName: rowArtist,
      trackCount,
      releaseDate: String(row.releaseDate || '').slice(0, 10),
      coverMedium: upgradeArtwork(coverSmall, 250) || coverSmall,
      coverBig: upgradeArtwork(coverSmall, 400) || coverSmall,
      genreName: String(row.primaryGenreName || 'Música'),
      classification,
      fromOfficialLookup: fromLookup,
    });
  }

  itunesCache.set(key, { items, fromLookup, cachedAt: Date.now() });
  return { items, fromLookup };
}

/**
 * Tipos secundários do MusicBrainz que desqualificam um lançamento da seção "Álbuns Oficiais"
 * (ao vivo, coletâneas, remixes, trilhas sonoras, demos, entrevistas, audiobooks).
 */
const STRICT_DISQUALIFYING_MB_SECONDARY_TYPES = new Set([
  'compilation',
  'live',
  'remix',
  'dj-mix',
  'demo',
  'interview',
  'audiobook',
  'audio drama',
  'spokenword',
  'soundtrack',
]);

/**
 * Fonte externa #2: MusicBrainz Release-Groups (curadoria editorial).
 * Identifica tipos secundários (Live, Compilation, Remix, Soundtrack, Demo) para remover extras.
 */
export async function fetchMusicBrainzReleaseTypes(
  artistName: string,
  knownArtistId?: string
): Promise<{
  map: Map<string, VerifiedReleaseType>;
  disqualified: Set<string>;
}> {
  const key = normalizeArtistKey(artistName);
  if (!key) return { map: new Map(), disqualified: new Set() };

  const cached = mbTypesCache.get(key);
  if (cached && Date.now() - cached.cachedAt < VALIDATION_TTL_MS) {
    return { map: cached.map, disqualified: cached.disqualified };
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
  const disqualified = new Set<string>();
  if (!mbId) {
    mbTypesCache.set(key, { map, disqualified, cachedAt: Date.now() });
    return { map, disqualified };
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

    const hasStrictDisqualifier = sec.some((s) =>
      STRICT_DISQUALIFYING_MB_SECONDARY_TYPES.has(s)
    );

    let verdict: VerifiedReleaseType | null = null;
    if (hasStrictDisqualifier) {
      verdict = 'compilation';
      disqualified.add(baseKey);
    } else if (pt === 'album' && sec.length === 0) {
      verdict = 'album';
    } else if (pt === 'album' && sec.includes('mixtape/street')) {
      // Mixtapes oficiais podem ser listadas como Álbum nos streamings (validação cruzada decide)
      verdict = 'album';
    } else if (pt === 'ep') {
      verdict = 'ep';
    } else if (pt === 'single') {
      verdict = 'single';
    }

    if (!verdict) continue;
    const prev = map.get(baseKey);
    if (!prev || priority[verdict] > priority[prev]) {
      map.set(baseKey, verdict);
    }
  }

  // Se um mesmo título existe como Studio Album puro, não o desqualifica por outro lançamento ao vivo homônimo
  for (const [bKey, v] of map.entries()) {
    if (v === 'album') {
      disqualified.delete(bKey);
    }
  }

  mbTypesCache.set(key, { map, disqualified, cachedAt: Date.now() });
  return { map, disqualified };
}

/**
 * Carrega todas as fontes de validação cruzada em paralelo (Apple Music/iTunes Lookup + MusicBrainz).
 */
export async function fetchMultiSourceArtistValidation(
  artistName: string,
  artistId?: string
): Promise<MultiSourceValidationResult> {
  const [itunesRes, mbRes] = await Promise.all([
    fetchItunesArtistValidation(artistName).catch(() => ({
      items: [] as ItunesReleaseSignal[],
      fromLookup: false,
    })),
    fetchMusicBrainzReleaseTypes(artistName, artistId).catch(() => ({
      map: new Map<string, VerifiedReleaseType>(),
      disqualified: new Set<string>(),
    })),
  ]);

  const { items: itunesItems, fromLookup: usedOfficialItunesLookup } = itunesRes;
  const { map: mbByBase, disqualified: mbDisqualifiedBase } = mbRes;

  const itunesByExact = new Map<string, ItunesReleaseSignal>();
  const itunesByBase = new Map<string, ItunesReleaseSignal>();

  const rankItunes = (item: ItunesReleaseSignal) => {
    const editionPenalty = hasEditionSuffix(item.title) ? -15 : 0;
    if (item.classification === 'album') return 400 + item.trackCount + editionPenalty;
    if (item.classification === 'ep') return 200 + item.trackCount + editionPenalty;
    if (item.classification === 'single') return 100 + item.trackCount + editionPenalty;
    return 0;
  };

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
      artist: { id: artistId || '', name: it.artistName || artistName },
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
    mbDisqualifiedBase,
    usedOfficialItunesLookup,
  };
}

/**
 * Reconcilia toda a discografia de um artista seguindo exatamente a lógica dos streamings
 * (Spotify / YouTube Music / Apple Music / Deezer) validada com MusicBrainz:
 *
 * - "Álbuns Oficiais" (`albums`): exclusivamente os principais álbuns de estúdio/projetos
 *   listados como Álbum nos streamings (7+ faixas OU >= 30 min / catálogo oficial sem `- EP` ou `- Single`).
 *   Remove estritamente covers, tributos, karaokê, álbuns ao vivo, sessões, coletâneas,
 *   remixes, instrumentais, trilhas sonoras e participações extras.
 * - "Singles e EPs" (`epsAndSingles`): singles e EPs oficiais do artista.
 */
export function reconcileArtistDiscography(params: {
  candidates: CatalogAlbum[];
  targetArtistName?: string;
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
  const {
    candidates,
    targetArtistName,
    validation,
    deezerAlbums = [],
    deezerCoverIndex,
  } = params;

  const deezerByExact = new Map<string, DeezerAlbumCover>();
  const deezerByBase = new Map<string, DeezerAlbumCover>();
  const rankDeezer = (dz: DeezerAlbumCover) => {
    const editionPenalty = hasEditionSuffix(dz.title) ? -10 : 0;
    const typeScore =
      dz.record_type === 'album' ? 300 : dz.record_type === 'ep' ? 200 : 100;
    return typeScore + (dz.trackCount || 0) + editionPenalty;
  };
  for (const dz of deezerAlbums) {
    const ek = normalizeReleaseExactKey(dz.title);
    const bk = normalizeReleaseBaseKey(dz.title);
    if (ek && !deezerByExact.has(ek)) deezerByExact.set(ek, dz);
    if (bk) {
      const prev = deezerByBase.get(bk);
      if (!prev || rankDeezer(dz) > rankDeezer(prev)) {
        deezerByBase.set(bk, dz);
      }
    }
  }

  const hasStreamingCatalog = Boolean(
    (validation && validation.itunesByBase.size > 0) || deezerByBase.size > 0
  );

  const resolveVerdict = (item: CatalogAlbum): VerifiedReleaseType => {
    // 0. Remove participações extras / Various Artists / artistas divergentes
    if (
      targetArtistName &&
      item.artist?.name &&
      !artistMatchesTarget(item.artist.name, targetArtistName)
    ) {
      return 'compilation';
    }

    const exactKey = normalizeReleaseExactKey(item.title);
    const baseKey = normalizeReleaseBaseKey(item.title);

    const itExact = validation?.itunesByExact.get(exactKey);
    const itBase = validation?.itunesByBase.get(baseKey);
    const it = itExact || itBase;
    const mb = validation?.mbByBase.get(baseKey);
    const mbDisqualified = validation?.mbDisqualifiedBase?.has(baseKey) ?? false;
    const dz = deezerByExact.get(exactKey) || deezerByBase.get(baseKey);

    const knownTrackCount =
      it?.trackCount ||
      dz?.trackCount ||
      (item.tracks?.data?.length ? item.tracks.data.length : undefined);

    // 1. Filtro estrito de não-estúdio (covers, tributos, ao vivo, sessões, coletâneas, remixes, OST)
    if (EXTRA_OR_NON_STUDIO_PATTERNS.some((re) => re.test(item.title))) {
      return 'compilation';
    }
    if (it && it.classification === 'compilation') {
      return 'compilation';
    }
    if (mbDisqualified) {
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

    // 3. Consenso entre os streamings (Apple Music + Deezer — mesma regra DDEX de Spotify e YouTube Music)
    if (it && dz && it.classification === dz.record_type) {
      return it.classification;
    }

    // 4. Apple Music / iTunes oficial (impõe `- Single` e `- EP` em todos os singles/EPs;
    //    projetos >= 30 min ou 7+ faixas aparecem como Álbum exatamente como no Spotify e YouTube Music)
    if (it) {
      if (it.classification === 'album') {
        if (dz?.record_type === 'single' && it.trackCount > 0 && it.trackCount <= 3) {
          return 'single';
        }
        return 'album';
      }
      if (it.classification === 'ep') {
        if (dz?.record_type === 'album' && mb === 'album' && it.trackCount >= 7) {
          return 'album';
        }
        return 'ep';
      }
      if (it.classification === 'single') {
        if (dz?.record_type === 'album' && mb === 'album' && it.trackCount >= 7) {
          return 'album';
        }
        return 'single';
      }
    }

    // 5. Deezer oficial (metadados DDEX da gravadora/distribuidora, mesmo padrão de Spotify e YouTube Music)
    if (dz) {
      if (dz.record_type === 'single' || (dz.trackCount && dz.trackCount <= 3)) {
        return 'single';
      }
      if (dz.record_type === 'ep') {
        return 'ep';
      }
      if (dz.record_type === 'album') {
        if (mb === 'single') return 'single';
        if (dz.trackCount && dz.trackCount >= 4) {
          return 'album';
        }
        if (mb === 'ep') return 'ep';
        return 'album';
      }
    }

    // 6. Se já temos catálogo oficial de streamings carregado, mas este candidato do DB/MB
    //    não existe nos streamings e não possui avaliações reais na comunidade, evita injetar extras/bootlegs
    if (mb) {
      if (mb === 'compilation') return 'compilation';
      if (
        mb === 'album' &&
        hasStreamingCatalog &&
        item.totalReviews === 0 &&
        !UUID_REGEX.test(item.id)
      ) {
        return 'ep';
      }
      return mb;
    }

    // 7. Heurística local quando nenhuma fonte externa retornou este título
    const local = classifyReleaseLocally(item.title, knownTrackCount, {
      allowMidTrackCountAsEp: true,
    });
    if (local) {
      return local;
    }

    // 8. Fallback controlado para o record_type original
    if (item.record_type === 'single') return 'single';
    if (item.record_type === 'ep') return 'ep';
    return 'album';
  };

  // Preferência de dedupe: mantém IDs com avaliações / UUID / edição padrão limpa (sem Deluxe/Remaster)
  const scoreCandidate = (a: CatalogAlbum): number => {
    let score = 0;
    if (a.totalReviews > 0) score += 60;
    if (!hasEditionSuffix(a.title)) score += 18;
    if (UUID_REGEX.test(a.id)) score += 30;
    else if (a.id.startsWith('dz-album-')) score += 22;
    else if (a.id.startsWith('it-album-')) score += 20;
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

    // Se o mesmo projeto já está em Álbuns Oficiais (mesmo ID ou mesmo baseKey sendo EP), nunca duplica
    const albumSameBase = albumsMap.get(baseKey);
    if (albumSameBase && (albumSameBase.id === item.id || verdict === 'ep')) {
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
