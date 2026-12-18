import { safeSemanticKey } from '@/utils/text';
import { resolveDeezerArtistProfile } from './artistImage.service';
import { getReleaseCoverUrl } from './coverArt.service';
import {
  fetchGeniusAlbumCredits,
  fetchGeniusProducerDiscography,
  fetchGeniusTrackCredits,
  type GeniusCreditEntry,
} from './genius.service';

export type CreditCategory =
  | 'production'
  | 'writing'
  | 'engineering'
  | 'performance'
  | 'other';

export interface CreditPerson {
  id: string;
  name: string;
  mbid?: string;
  roles: string[];
  primaryCategory: CreditCategory;
  photoUrl?: string | null;
}

export interface TrackCreditsData {
  trackTitle: string;
  recordingId?: string;
  performers: string[];
  people: CreditPerson[];
  source: string;
  description?: string;
}

export interface AlbumCreditsResult {
  releaseId?: string;
  albumPeople: CreditPerson[];
  trackCreditsByKey: Map<string, TrackCreditsData>;
  source: string;
}

export interface CreditedAlbumWork {
  id: string;
  title: string;
  artistName: string;
  coverUrl: string;
  releaseDate?: string;
  roles: string[];
  isOwnWork: boolean;
  source: string;
}

export interface PersonProfileCreditsResult {
  geniusArtistId?: number;
  photoUrl?: string | null;
  bio?: string;
  albums: CreditedAlbumWork[];
  hasMore: boolean;
  nextPage: number | null;
  source: string;
}

const MB_BASE = 'https://musicbrainz.org/ws/2';
const MB_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12h
const albumCreditsCache = new Map<
  string,
  { data: AlbumCreditsResult; cachedAt: number }
>();
const trackCreditsCache = new Map<
  string,
  { data: TrackCreditsData; cachedAt: number }
>();
const personPhotoCache = new Map<string, string | null>();
const inflightPersonPhotos = new Map<string, Promise<string | null>>();
const personProducedAlbumsCache = new Map<
  string,
  { data: PersonProfileCreditsResult; cachedAt: number }
>();

export function normalizeCreditTrackKey(title: string): string {
  const cleaned = String(title || '')
    .replace(/\s*\([^)]*(?:feat\.|ft\.|explicit|clean|remaster|bonus|version)[^)]*\)/gi, '')
    .trim();
  return safeSemanticKey(cleaned || title);
}

function normalizePersonKey(name: string): string {
  return safeSemanticKey(name);
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 7000,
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

const ROLE_INFO_MAP: Record<
  string,
  { label: string; category: CreditCategory; priority: number }
> = {
  producer: { label: 'Produtor', category: 'production', priority: 100 },
  'co-producer': { label: 'Coprodutor', category: 'production', priority: 95 },
  'executive producer': {
    label: 'Produtor Executivo',
    category: 'production',
    priority: 92,
  },
  'vocal producer': {
    label: 'Produtor Vocal',
    category: 'production',
    priority: 88,
  },
  'additional producer': {
    label: 'Produtor Adicional',
    category: 'production',
    priority: 86,
  },
  writer: { label: 'Compositor', category: 'writing', priority: 85 },
  composer: { label: 'Compositor', category: 'writing', priority: 84 },
  lyricist: { label: 'Letrista', category: 'writing', priority: 82 },
  arranger: { label: 'Arranjador', category: 'writing', priority: 76 },
  orchestrator: { label: 'Orquestrador', category: 'writing', priority: 74 },
  mix: { label: 'Mixagem', category: 'engineering', priority: 72 },
  'mix-dj': { label: 'Mixagem DJ', category: 'engineering', priority: 70 },
  mastering: { label: 'Masterização', category: 'engineering', priority: 71 },
  recording: { label: 'Gravação', category: 'engineering', priority: 68 },
  engineer: {
    label: 'Engenheiro de Som',
    category: 'engineering',
    priority: 69,
  },
  'sound engineer': {
    label: 'Engenheiro de Som',
    category: 'engineering',
    priority: 69,
  },
  programming: { label: 'Programação', category: 'engineering', priority: 66 },
  'drum programming': {
    label: 'Programação de Bateria',
    category: 'engineering',
    priority: 65,
  },
  'synthesizer programming': {
    label: 'Programação de Sintetizador',
    category: 'engineering',
    priority: 65,
  },
  vocal: { label: 'Vocal', category: 'performance', priority: 60 },
  instrument: { label: 'Instrumentista', category: 'performance', priority: 58 },
  performer: { label: 'Intérprete', category: 'performance', priority: 56 },
  conductor: { label: 'Maestro', category: 'performance', priority: 55 },
  'art direction': { label: 'Direção de Arte', category: 'other', priority: 45 },
  design: { label: 'Design Gráfico', category: 'other', priority: 44 },
  photography: { label: 'Fotografia', category: 'other', priority: 43 },
  'creative direction': {
    label: 'Direção Criativa',
    category: 'other',
    priority: 46,
  },
  'a&r': { label: 'A&R', category: 'other', priority: 42 },
};

const CATEGORY_ORDER: Record<CreditCategory, number> = {
  production: 5,
  writing: 4,
  engineering: 3,
  performance: 2,
  other: 1,
};

function mapRelationToRole(rel: any): {
  label: string;
  category: CreditCategory;
  priority: number;
} | null {
  const rawType = String(rel?.type || '').toLowerCase().trim();
  if (!rawType) return null;

  const attrs: string[] = Array.isArray(rel?.attributes)
    ? rel.attributes.map((a: any) => String(a || '').trim()).filter(Boolean)
    : [];

  // Trata atributos de produtor (ex.: "executive", "co", "vocal")
  if (rawType === 'producer') {
    const lowerAttrs = attrs.map((a) => a.toLowerCase());
    if (lowerAttrs.includes('executive')) {
      return ROLE_INFO_MAP['executive producer'];
    }
    if (lowerAttrs.includes('co')) {
      return ROLE_INFO_MAP['co-producer'];
    }
    if (lowerAttrs.includes('vocal')) {
      return ROLE_INFO_MAP['vocal producer'];
    }
    return ROLE_INFO_MAP.producer;
  }

  if (rawType === 'instrument' && attrs.length > 0) {
    const inst = attrs[0];
    const formatted = inst.charAt(0).toUpperCase() + inst.slice(1);
    return { label: formatted, category: 'performance', priority: 58 };
  }

  if (rawType === 'vocal' && attrs.length > 0) {
    const lower = attrs[0].toLowerCase();
    if (lower.includes('background')) {
      return { label: 'Vocal de Apoio', category: 'performance', priority: 59 };
    }
    return { label: 'Vocal', category: 'performance', priority: 60 };
  }

  const mapped = ROLE_INFO_MAP[rawType];
  if (mapped) return mapped;

  // Ignora relações irrelevantes (ex.: misc, phonographic copyright, etc.)
  if (
    rawType.includes('copyright') ||
    rawType.includes('license') ||
    rawType.includes('publishing') ||
    rawType.includes('manufactured') ||
    rawType.includes('distributed')
  ) {
    return null;
  }

  return null;
}

class PersonCreditCollector {
  private map = new Map<
    string,
    {
      id: string;
      name: string;
      mbid?: string;
      roles: Set<string>;
      primaryCategory: CreditCategory;
      topPriority: number;
      photoUrl?: string | null;
    }
  >();

  addFromRelations(relations: any[] | undefined): void {
    if (!Array.isArray(relations)) return;
    for (const rel of relations) {
      const artistObj = rel?.artist;
      if (!artistObj?.name) continue;
      const name = String(artistObj.name).trim();
      const key = normalizePersonKey(name);
      if (!key || key === 'variousartists' || key === 'unknown') continue;

      const roleInfo = mapRelationToRole(rel);
      if (!roleInfo) continue;

      const existing = this.map.get(key);
      if (existing) {
        existing.roles.add(roleInfo.label);
        if (roleInfo.priority > existing.topPriority) {
          existing.topPriority = roleInfo.priority;
          existing.primaryCategory = roleInfo.category;
        }
        if (!existing.mbid && artistObj.id) {
          existing.mbid = String(artistObj.id);
        }
      } else {
        this.map.set(key, {
          id: artistObj.id ? String(artistObj.id) : `credit-${key}`,
          name,
          mbid: artistObj.id ? String(artistObj.id) : undefined,
          roles: new Set([roleInfo.label]),
          primaryCategory: roleInfo.category,
          topPriority: roleInfo.priority,
        });
      }
    }
  }

  addWorkRelations(relations: any[] | undefined): void {
    if (!Array.isArray(relations)) return;
    for (const rel of relations) {
      if (rel?.work && Array.isArray(rel.work.relations)) {
        this.addFromRelations(rel.work.relations);
      }
    }
  }

  addGeniusEntries(entries: GeniusCreditEntry[] | undefined): void {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      const name = String(entry.name || '').trim();
      const key = normalizePersonKey(name);
      if (!key || key === 'variousartists' || key === 'unknown') continue;

      if (entry.photoUrl && !personPhotoCache.get(key)) {
        personPhotoCache.set(key, entry.photoUrl);
      }

      const existing = this.map.get(key);
      if (existing) {
        existing.roles.add(entry.roleLabel);
        if (entry.priority > existing.topPriority) {
          existing.topPriority = entry.priority;
          existing.primaryCategory = entry.category;
        }
        if (!existing.photoUrl && entry.photoUrl) {
          existing.photoUrl = entry.photoUrl;
        }
      } else {
        this.map.set(key, {
          id: entry.geniusArtistId
            ? `genius-${entry.geniusArtistId}`
            : `credit-${key}`,
          name,
          roles: new Set([entry.roleLabel]),
          primaryCategory: entry.category,
          topPriority: entry.priority,
          photoUrl: entry.photoUrl ?? null,
        });
      }
    }
  }

  addCreditPeople(people: CreditPerson[] | undefined): void {
    if (!Array.isArray(people)) return;
    for (const person of people) {
      const key = normalizePersonKey(person.name);
      if (!key || key === 'variousartists' || key === 'unknown') continue;

      if (person.photoUrl && !personPhotoCache.get(key)) {
        personPhotoCache.set(key, person.photoUrl);
      }

      const existing = this.map.get(key);
      const priority = CATEGORY_ORDER[person.primaryCategory] * 20;
      if (existing) {
        for (const r of person.roles) existing.roles.add(r);
        if (!existing.mbid && person.mbid) existing.mbid = person.mbid;
        if (!existing.photoUrl && person.photoUrl) existing.photoUrl = person.photoUrl;
        if (priority > existing.topPriority) {
          existing.topPriority = priority;
          existing.primaryCategory = person.primaryCategory;
        }
      } else {
        this.map.set(key, {
          id: person.id,
          name: person.name,
          mbid: person.mbid,
          roles: new Set(person.roles),
          primaryCategory: person.primaryCategory,
          topPriority: priority,
          photoUrl: person.photoUrl ?? null,
        });
      }
    }
  }

  toSortedList(): CreditPerson[] {
    return Array.from(this.map.values())
      .sort((a, b) => {
        if (CATEGORY_ORDER[b.primaryCategory] !== CATEGORY_ORDER[a.primaryCategory]) {
          return CATEGORY_ORDER[b.primaryCategory] - CATEGORY_ORDER[a.primaryCategory];
        }
        if (b.topPriority !== a.topPriority) {
          return b.topPriority - a.topPriority;
        }
        return a.name.localeCompare(b.name);
      })
      .map((entry) => ({
        id: entry.id,
        name: entry.name,
        mbid: entry.mbid,
        roles: Array.from(entry.roles).slice(0, 4),
        primaryCategory: entry.primaryCategory,
        photoUrl: entry.photoUrl || personPhotoCache.get(normalizePersonKey(entry.name)),
      }));
  }
}

async function resolveBestMusicBrainzReleaseId(params: {
  albumId: string;
  releaseId?: string;
  albumTitle: string;
  artistName: string;
}): Promise<string | null> {
  if (params.releaseId && UUID_REGEX.test(params.releaseId)) {
    return params.releaseId;
  }

  // Se o albumId já é um release-group UUID do MusicBrainz
  if (UUID_REGEX.test(params.albumId)) {
    const rgData = await fetchJsonWithTimeout(
      `${MB_BASE}/release-group/${params.albumId}?inc=releases&fmt=json`,
      6000,
      MB_HEADERS
    );
    const releases: any[] = Array.isArray(rgData?.releases) ? rgData.releases : [];
    if (releases.length > 0) {
      const preferred =
        releases.find(
          (r) =>
            String(r.status || '').toLowerCase() === 'official' &&
            (r.country === 'US' || r.country === 'XW' || r.country === 'GB' || r.country === 'BR')
        ) ||
        releases.find((r) => String(r.status || '').toLowerCase() === 'official') ||
        releases[0];
      if (preferred?.id) return String(preferred.id);
    }
  }

  // Fallback por título + artista (para álbuns vindos do Deezer / iTunes)
  const cleanTitle = String(params.albumTitle || '')
    .replace(/\s*\([^)]*(?:deluxe|remaster|edition|explicit|bonus)[^)]*\)/gi, '')
    .trim();
  const cleanArtist = String(params.artistName || '').trim();
  if (!cleanTitle) return null;

  const query = cleanArtist
    ? `release:"${cleanTitle}" AND artist:"${cleanArtist}" AND status:official`
    : `release:"${cleanTitle}" AND status:official`;

  const searchJson = await fetchJsonWithTimeout(
    `${MB_BASE}/release?query=${encodeURIComponent(query)}&limit=5&fmt=json`,
    6000,
    MB_HEADERS
  );
  const releases: any[] = Array.isArray(searchJson?.releases)
    ? searchJson.releases
    : [];
  const best =
    releases.find((r) => r.country === 'US' || r.country === 'XW' || r.country === 'GB' || r.country === 'BR') ||
    releases[0];
  return best?.id ? String(best.id) : null;
}

/**
 * Busca os créditos completos do álbum (produtores, escritores, engenheiros, músicos)
 * e o mapa de créditos individuais de cada faixa combinando Genius + MusicBrainz em paralelo.
 */
export async function fetchAlbumCreditsFromApi(params: {
  albumId: string;
  releaseId?: string;
  albumTitle: string;
  artistName: string;
  trackTitles?: string[];
}): Promise<AlbumCreditsResult> {
  const cacheKey = `${params.albumId}::${params.releaseId || ''}::${normalizeCreditTrackKey(params.albumTitle)}`;
  const cached = albumCreditsCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const empty: AlbumCreditsResult = {
    albumPeople: [],
    trackCreditsByKey: new Map(),
    source: 'Genius • MusicBrainz',
  };

  try {
    const [geniusData, mbData] = await Promise.all([
      fetchGeniusAlbumCredits({
        albumTitle: params.albumTitle,
        artistName: params.artistName,
        trackTitles: params.trackTitles,
      }).catch(() => null),
      (async () => {
        const resolvedReleaseId = await resolveBestMusicBrainzReleaseId(params);
        if (!resolvedReleaseId) return null;

        const releaseJson = await fetchJsonWithTimeout(
          `${MB_BASE}/release/${resolvedReleaseId}?inc=artist-rels&fmt=json`,
          6500,
          MB_HEADERS
        );

        if (!releaseJson || !releaseJson.id) return null;
        return { resolvedReleaseId, releaseJson };
      })().catch(() => null),
    ]);

    const albumCollector = new PersonCreditCollector();
    const trackCreditsByKey = new Map<string, TrackCreditsData>();
    let hasGenius = false;
    let hasMusicBrainz = false;

    // 1. Agrega créditos do MusicBrainz (álbum + faixas)
    if (mbData?.releaseJson) {
      const { releaseJson } = mbData;
      albumCollector.addFromRelations(releaseJson.relations);
      const mediaList: any[] = Array.isArray(releaseJson.media) ? releaseJson.media : [];

      for (const medium of mediaList) {
        const tracks: any[] = Array.isArray(medium?.tracks) ? medium.tracks : [];
        for (const tr of tracks) {
          const rec = tr?.recording;
          const trackTitle = String(tr?.title || rec?.title || '').trim();
          if (!trackTitle) continue;

          const trackCollector = new PersonCreditCollector();
          const recRels = Array.isArray(rec?.relations) ? rec.relations : [];

          trackCollector.addFromRelations(recRels);
          trackCollector.addWorkRelations(recRels);

          albumCollector.addFromRelations(recRels);
          albumCollector.addWorkRelations(recRels);

          const creditSource = Array.isArray(tr?.['artist-credit'])
            ? tr['artist-credit']
            : Array.isArray(rec?.['artist-credit'])
              ? rec['artist-credit']
              : [];
          const performers: string[] = creditSource
            .map((ac: any) => String(ac?.name || ac?.artist?.name || '').trim())
            .filter(Boolean);

          const people = trackCollector.toSortedList();
          if (people.length > 0) hasMusicBrainz = true;

          const key = normalizeCreditTrackKey(trackTitle);
          if (key) {
            trackCreditsByKey.set(key, {
              trackTitle,
              recordingId: rec?.id ? String(rec.id) : undefined,
              performers:
                performers.length > 0 ? performers : [params.artistName || 'Artista'],
              people,
              source: 'MusicBrainz',
            });
          }
        }
      }

      if (albumCollector.toSortedList().length > 0) {
        hasMusicBrainz = true;
      }
    }

    // 2. Agrega e mescla créditos do Genius (álbum + faixas + fotos oficiais)
    if (geniusData) {
      if (geniusData.albumEntries.length > 0) {
        albumCollector.addGeniusEntries(geniusData.albumEntries);
        hasGenius = true;
      }

      for (const gTrack of geniusData.tracks) {
        if (gTrack.entries.length > 0) {
          albumCollector.addGeniusEntries(gTrack.entries);
          hasGenius = true;
        }

        const key = normalizeCreditTrackKey(gTrack.trackTitle);
        if (!key) continue;

        const existingTrack = trackCreditsByKey.get(key);
        const mergedCollector = new PersonCreditCollector();
        if (existingTrack?.people.length) {
          mergedCollector.addCreditPeople(existingTrack.people);
        }
        mergedCollector.addGeniusEntries(gTrack.entries);

        const mergedPerformers = Array.from(
          new Set([
            ...(existingTrack?.performers || []),
            ...gTrack.performers,
          ].filter(Boolean))
        );

        const trackHasMb = Boolean(existingTrack && existingTrack.people.length > 0);
        const trackHasGenius = gTrack.entries.length > 0;
        const trackSource =
          trackHasGenius && trackHasMb
            ? 'Genius • MusicBrainz'
            : trackHasGenius
              ? 'Genius'
              : existingTrack?.source || 'MusicBrainz';

        trackCreditsByKey.set(key, {
          trackTitle: existingTrack?.trackTitle || gTrack.trackTitle,
          recordingId: existingTrack?.recordingId,
          performers:
            mergedPerformers.length > 0
              ? mergedPerformers
              : [params.artistName || 'Artista'],
          people: mergedCollector.toSortedList(),
          source: trackSource,
        });
      }
    }

    const albumPeople = albumCollector.toSortedList();
    if (albumPeople.length === 0 && trackCreditsByKey.size === 0) {
      return empty;
    }

    const source =
      hasGenius && hasMusicBrainz
        ? 'Genius • MusicBrainz'
        : hasGenius
          ? 'Genius'
          : 'MusicBrainz';

    const result: AlbumCreditsResult = {
      releaseId: mbData?.resolvedReleaseId,
      albumPeople,
      trackCreditsByKey,
      source,
    };

    albumCreditsCache.set(cacheKey, { data: result, cachedAt: Date.now() });
    return result;
  } catch {
    return empty;
  }
}

/**
 * Busca créditos sob demanda para uma música específica combinando Genius + MusicBrainz
 * (usado ao tocar em uma faixa caso o álbum ainda não tenha retornado créditos detalhados dela).
 */
export async function fetchTrackCreditsOnDemand(params: {
  trackTitle: string;
  artistName: string;
  recordingId?: string;
}): Promise<TrackCreditsData> {
  const key = `${normalizeCreditTrackKey(params.artistName)}::${normalizeCreditTrackKey(params.trackTitle)}::${params.recordingId || ''}`;
  const cached = trackCreditsCache.get(key);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const [geniusTrack, mbTrack] = await Promise.all([
    fetchGeniusTrackCredits({
      trackTitle: params.trackTitle,
      artistName: params.artistName,
    }).catch(() => null),
    (async () => {
      let recId =
        params.recordingId && UUID_REGEX.test(params.recordingId)
          ? params.recordingId
          : '';

      if (!recId) {
        const cleanTitle = params.trackTitle
          .replace(/\s*\([^)]*(?:feat\.|ft\.|explicit|clean|remaster)[^)]*\)/gi, '')
          .trim();
        const query = params.artistName
          ? `recording:"${cleanTitle}" AND artist:"${params.artistName.trim()}"`
          : `recording:"${cleanTitle}"`;

        const searchJson = await fetchJsonWithTimeout(
          `${MB_BASE}/recording?query=${encodeURIComponent(query)}&limit=3&fmt=json`,
          6000,
          MB_HEADERS
        );
        const recordings: any[] = Array.isArray(searchJson?.recordings)
          ? searchJson.recordings
          : [];
        if (recordings[0]?.id) {
          recId = String(recordings[0].id);
        }
      }

      if (!recId) return null;

      const recJson = await fetchJsonWithTimeout(
        `${MB_BASE}/recording/${recId}?inc=artist-rels+work-rels+work-level-rels+artist-credits&fmt=json`,
        7000,
        MB_HEADERS
      );
      if (!recJson) return null;

      const mbCollector = new PersonCreditCollector();
      const rels = Array.isArray(recJson.relations) ? recJson.relations : [];
      mbCollector.addFromRelations(rels);
      mbCollector.addWorkRelations(rels);

      const performers: string[] = Array.isArray(recJson['artist-credit'])
        ? recJson['artist-credit']
            .map((ac: any) => String(ac?.name || ac?.artist?.name || '').trim())
            .filter(Boolean)
        : [];

      return {
        recordingId: recId,
        performers,
        people: mbCollector.toSortedList(),
      };
    })().catch(() => null),
  ]);

  const mergedCollector = new PersonCreditCollector();
  if (mbTrack?.people.length) {
    mergedCollector.addCreditPeople(mbTrack.people);
  }
  if (geniusTrack?.entries.length) {
    mergedCollector.addGeniusEntries(geniusTrack.entries);
  }

  const performers = Array.from(
    new Set([
      ...(mbTrack?.performers || []),
      ...(geniusTrack?.performers || []),
    ].filter(Boolean))
  );

  const hasGenius = Boolean(geniusTrack && geniusTrack.entries.length > 0);
  const hasMb = Boolean(mbTrack && mbTrack.people.length > 0);
  const source =
    hasGenius && hasMb
      ? 'Genius • MusicBrainz'
      : hasGenius
        ? 'Genius'
        : 'MusicBrainz';

  const result: TrackCreditsData = {
    trackTitle: params.trackTitle,
    recordingId: mbTrack?.recordingId,
    performers: performers.length > 0 ? performers : [params.artistName || 'Artista'],
    people: mergedCollector.toSortedList(),
    source,
    description: geniusTrack?.description,
  };

  trackCreditsCache.set(key, { data: result, cachedAt: Date.now() });
  return result;
}

/**
 * Busca foto oficial real de um produtor/escritor/músico (Deezer -> Wikipedia).
 * Nunca retorna fotos falsas: se não encontrar, retorna `null` para exibir avatar de iniciais.
 */
export async function resolvePersonOfficialPhoto(
  name: string
): Promise<string | null> {
  const key = normalizePersonKey(name);
  if (!key) return null;
  if (personPhotoCache.has(key)) {
    return personPhotoCache.get(key) ?? null;
  }
  const pending = inflightPersonPhotos.get(key);
  if (pending) return pending;

  const task = (async (): Promise<string | null> => {
    try {
      // 1. Foto oficial no Deezer (correspondência exata de nome)
      const dzProfile = await resolveDeezerArtistProfile(name).catch(() => null);
      if (dzProfile?.imageUrl) {
        personPhotoCache.set(key, dzProfile.imageUrl);
        return dzProfile.imageUrl;
      }

      // 2. Fallback: foto oficial na Wikipedia (validando contexto musical/produtor/compositor)
      const musicRegex =
        /\b(producer|songwriter|composer|musician|singer|engineer|rapper|dj|produtor|compositor|músic|cantor|arranger|lyricist|record)\b/i;

      for (const lang of ['en', 'pt'] as const) {
        const summary = await fetchJsonWithTimeout(
          `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
            name.trim()
          )}`,
          4500,
          MB_HEADERS
        );
        if (
          summary &&
          summary.type !== 'disambiguation' &&
          summary.thumbnail?.source &&
          musicRegex.test(String(summary.extract || summary.description || ''))
        ) {
          const photo = String(summary.thumbnail.source);
          personPhotoCache.set(key, photo);
          return photo;
        }
      }

      personPhotoCache.set(key, null);
      return null;
    } catch {
      personPhotoCache.set(key, null);
      return null;
    } finally {
      inflightPersonPhotos.delete(key);
    }
  })();

  inflightPersonPhotos.set(key, task);
  return task;
}

export function getCachedPersonPhoto(name: string): string | null | undefined {
  const key = normalizePersonKey(name);
  return key ? personPhotoCache.get(key) : undefined;
}

export function buildSearchAlbumRouteId(artistName: string, albumTitle: string): string {
  return `search-album-${encodeURIComponent(artistName.trim())}__${encodeURIComponent(albumTitle.trim())}`;
}

/**
 * Busca a foto oficial, bio e os álbuns nos quais um produtor/compositor/engenheiro/artista
 * trabalhou (próprios ou para outros artistas) de forma paginada (10 em 10),
 * combinando Genius + MusicBrainz na página 1 e carregando páginas seguintes sob demanda.
 */
export async function fetchPersonProducedAlbums(params: {
  personName: string;
  mbid?: string;
  geniusArtistId?: number;
  page?: number;
}): Promise<PersonProfileCreditsResult> {
  const cleanName = String(params.personName || '').trim();
  const page = Math.max(1, params.page ?? 1);
  const empty: PersonProfileCreditsResult = {
    photoUrl: null,
    albums: [],
    hasMore: false,
    nextPage: null,
    source: 'Genius • MusicBrainz',
  };
  if (!cleanName) return empty;

  const cacheKey = `${params.mbid || ''}::${params.geniusArtistId || ''}::${normalizePersonKey(cleanName)}::p${page}`;
  const cached = personProducedAlbumsCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const [geniusResult, mbResult] = await Promise.all([
      fetchGeniusProducerDiscography({
        personName: cleanName,
        geniusArtistId: params.geniusArtistId,
        page,
        perPage: 10,
      }).catch(() => null),
      page === 1
        ? (async (): Promise<CreditedAlbumWork[]> => {
        let resolvedMbid =
          params.mbid && UUID_REGEX.test(params.mbid) ? params.mbid : '';

        if (!resolvedMbid) {
          const searchJson = await fetchJsonWithTimeout(
            `${MB_BASE}/artist?query=${encodeURIComponent(`artist:"${cleanName}"`)}&limit=3&fmt=json`,
            6000,
            MB_HEADERS
          );
          const artists: any[] = Array.isArray(searchJson?.artists)
            ? searchJson.artists
            : [];
          const normTarget = normalizePersonKey(cleanName);
          const matched =
            artists.find((a) => normalizePersonKey(String(a?.name || '')) === normTarget) ||
            artists[0];
          if (matched?.id) resolvedMbid = String(matched.id);
        }

        if (!resolvedMbid) return [];

        const artistJson = await fetchJsonWithTimeout(
          `${MB_BASE}/artist/${resolvedMbid}?inc=release-rels&fmt=json`,
          7500,
          MB_HEADERS
        );
        const rels: any[] = Array.isArray(artistJson?.relations)
          ? artistJson.relations
          : [];
        if (rels.length === 0) return [];

        const personKey = normalizePersonKey(cleanName);
        const byRelease = new Map<
          string,
          {
            id: string;
            title: string;
            artistName: string;
            coverUrl: string;
            releaseDate?: string;
            roles: Set<string>;
            isOwnWork: boolean;
          }
        >();

        for (const rel of rels) {
          const release = rel?.release;
          if (!release?.id || !release?.title) continue;
          const roleInfo = mapRelationToRole(rel);
          if (!roleInfo) continue;

          const title = String(release.title).trim();
          const releaseId = String(release.id);
          const creditList: any[] = Array.isArray(release['artist-credit'])
            ? release['artist-credit']
            : [];
          const albumArtist =
            creditList
              .map((ac: any) => String(ac?.name || ac?.artist?.name || '').trim())
              .filter(Boolean)
              .join(', ') || '';

          const dedupeKey = `${normalizeCreditTrackKey(title)}::${normalizePersonKey(albumArtist)}`;
          const existing = byRelease.get(dedupeKey);
          if (existing) {
            existing.roles.add(roleInfo.label);
          } else {
            const isOwn = albumArtist
              ? normalizePersonKey(albumArtist) === personKey
              : false;
            byRelease.set(dedupeKey, {
              id: releaseId,
              title,
              artistName: albumArtist || cleanName,
              coverUrl: getReleaseCoverUrl(releaseId, '250'),
              releaseDate: release.date ? String(release.date).slice(0, 10) : undefined,
              roles: new Set([roleInfo.label]),
              isOwnWork: isOwn,
            });
          }
        }

        return Array.from(byRelease.values()).map((item) => ({
          id: item.id,
          title: item.title,
          artistName: item.artistName,
          coverUrl: item.coverUrl,
          releaseDate: item.releaseDate,
          roles: Array.from(item.roles).slice(0, 3),
          isOwnWork: item.isOwnWork,
          source: 'MusicBrainz',
        }));
      })().catch(() => [])
        : Promise.resolve([] as CreditedAlbumWork[]),
    ]);

    const mergedMap = new Map<
      string,
      {
        id: string;
        title: string;
        artistName: string;
        coverUrl: string;
        releaseDate?: string;
        roles: Set<string>;
        isOwnWork: boolean;
        hasGenius: boolean;
        hasMb: boolean;
      }
    >();

    const upsertWork = (
      work: {
        id: string;
        title: string;
        artistName: string;
        coverUrl: string;
        releaseDate?: string;
        roles: string[];
        isOwnWork: boolean;
      },
      origin: 'genius' | 'mb'
    ) => {
      const key = `${normalizeCreditTrackKey(work.title)}::${normalizePersonKey(work.artistName)}`;
      if (!key || key === '::') return;

      const existing = mergedMap.get(key);
      if (existing) {
        for (const r of work.roles) existing.roles.add(r);
        if (origin === 'genius') existing.hasGenius = true;
        if (origin === 'mb') existing.hasMb = true;
        // Prefere capa direta do Genius quando disponível (evita 404 do Cover Art Archive)
        if (origin === 'genius' && work.coverUrl) {
          existing.coverUrl = work.coverUrl;
        } else if (!existing.coverUrl && work.coverUrl) {
          existing.coverUrl = work.coverUrl;
        }
        // Prefere ID real do MusicBrainz quando disponível
        if (origin === 'mb' && UUID_REGEX.test(work.id)) {
          existing.id = work.id;
        }
        if (!existing.releaseDate && work.releaseDate) {
          existing.releaseDate = work.releaseDate;
        }
      } else {
        mergedMap.set(key, {
          id: work.id,
          title: work.title,
          artistName: work.artistName,
          coverUrl: work.coverUrl,
          releaseDate: work.releaseDate,
          roles: new Set(work.roles),
          isOwnWork: work.isOwnWork,
          hasGenius: origin === 'genius',
          hasMb: origin === 'mb',
        });
      }
    };

    if (geniusResult?.albums?.length) {
      for (const ga of geniusResult.albums) {
        upsertWork(
          {
            id: buildSearchAlbumRouteId(ga.artistName, ga.title),
            title: ga.title,
            artistName: ga.artistName,
            coverUrl: ga.coverUrl,
            releaseDate: ga.releaseDate,
            roles: ga.roles,
            isOwnWork: ga.isOwnWork,
          },
          'genius'
        );
      }
    }

    for (const ma of mbResult) {
      upsertWork(ma, 'mb');
    }

    const albums: CreditedAlbumWork[] = Array.from(mergedMap.values())
      .map((item) => ({
        id: item.id,
        title: item.title,
        artistName: item.artistName,
        coverUrl: item.coverUrl,
        releaseDate: item.releaseDate,
        roles: Array.from(item.roles).slice(0, 3),
        isOwnWork: item.isOwnWork,
        source:
          item.hasGenius && item.hasMb
            ? 'Genius • MusicBrainz'
            : item.hasGenius
              ? 'Genius'
              : 'MusicBrainz',
      }))
      .sort((a, b) => {
        // Trabalhos mais recentes primeiro; empates priorizam trabalhos para outros artistas / produção
        const yA = Number(a.releaseDate?.slice(0, 4) || 0);
        const yB = Number(b.releaseDate?.slice(0, 4) || 0);
        if (yB !== yA) return yB - yA;
        return a.title.localeCompare(b.title);
      });

    const photoUrl =
      page === 1
        ? geniusResult?.photoUrl ||
          (await resolvePersonOfficialPhoto(cleanName).catch(() => null))
        : null;

    if (photoUrl) {
      personPhotoCache.set(normalizePersonKey(cleanName), photoUrl);
    }

    const hasGenius = Boolean(geniusResult && geniusResult.albums.length > 0);
    const hasMb = mbResult.length > 0;
    const source =
      hasGenius && hasMb
        ? 'Genius • MusicBrainz'
        : hasGenius
          ? 'Genius'
          : 'MusicBrainz';

    const result: PersonProfileCreditsResult = {
      geniusArtistId: geniusResult?.geniusArtistId ?? params.geniusArtistId,
      photoUrl,
      bio: geniusResult?.bio,
      albums,
      hasMore: Boolean(geniusResult?.hasMore),
      nextPage: geniusResult?.nextPage ?? null,
      source,
    };

    personProducedAlbumsCache.set(cacheKey, { data: result, cachedAt: Date.now() });
    return result;
  } catch {
    return empty;
  }
}
