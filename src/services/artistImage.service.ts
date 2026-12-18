import { safeSemanticKey } from '@/utils/text';
import { onStorageHydrated, Storage } from './storage';

/**
 * Resolve foto oficial, perfil e capas de discografia de um artista usando a API pública do Deezer.
 * Só aceita resultados cujo nome coincida exatamente (normalizado) com o artista,
 * evitando imagens de outros artistas. Retorna `null` quando não houver foto,
 * para que a UI exiba o ícone do Musicpostr.
 */

const CACHE_KEY = 'musicpostr_artist_images_v1';
const PROFILE_CACHE_KEY = 'musicpostr_artist_profiles_v1';
const DISCOGRAPHY_CACHE_PREFIX = 'musicpostr_deezer_discog_v3_';
const DISCOGRAPHY_TTL_MS = 1000 * 60 * 60 * 24 * 3; // 3 dias

export interface DeezerArtistProfile {
  id: number;
  name: string;
  imageUrl: string | null;
  nbFans: number;
  nbAlbums: number;
}

export interface DeezerAlbumCover {
  id: number;
  title: string;
  cover_xl: string;
  cover_big: string;
  cover_medium: string;
  cover_small: string;
  release_date: string;
  record_type: 'album' | 'ep' | 'single';
  trackCount?: number;
}

const memory = new Map<string, string | null>();
const profileMemory = new Map<string, DeezerArtistProfile | null>();
const inflightProfile = new Map<string, Promise<DeezerArtistProfile | null>>();

const discographyMemory = new Map<string, DeezerAlbumCover[]>();
const inflightDiscography = new Map<string, Promise<DeezerAlbumCover[]>>();

function loadPersistedCaches(): void {
  try {
    const raw = Storage.getItem(CACHE_KEY);
    if (raw) {
      const parsed: Record<string, string | null> = JSON.parse(raw);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!memory.has(k)) memory.set(k, v);
      });
    }
  } catch {
    // ignore
  }
  try {
    const rawProfiles = Storage.getItem(PROFILE_CACHE_KEY);
    if (rawProfiles) {
      const parsed: Record<string, DeezerArtistProfile | null> = JSON.parse(rawProfiles);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!profileMemory.has(k)) profileMemory.set(k, v);
      });
    }
  } catch {
    // ignore
  }
}

loadPersistedCaches();
onStorageHydrated(loadPersistedCaches);

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      Storage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(memory)));
    } catch {
      // ignore
    }
    try {
      const entries = Array.from(profileMemory.entries()).slice(-150);
      Storage.setItem(PROFILE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // ignore
    }
  }, 800);
}

export function normalizeArtistKey(name: string): string {
  return safeSemanticKey(String(name || '').replace(/&/g, 'and'));
}

export function normalizeAlbumTitle(title: string): string {
  return safeSemanticKey(String(title || '').replace(/&/g, 'and'));
}

export function normalizeAlbumTitleBase(title: string): string {
  const stripped = title
    .replace(/\s*\([^)]*(deluxe|remaster|edition|version|explicit|bonus|expanded|anniversary|live|tour|pt\.?|vol\.?)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*-\s*(deluxe|remastered|single|ep|explicit).*$/i, '');
  return normalizeAlbumTitle(stripped);
}

function isPlaceholder(url?: string): boolean {
  // O Deezer devolve "/images/artist//..." quando o artista não tem foto
  return !url || /\/images\/artist\/\//.test(url);
}

function isAlbumPlaceholder(url?: string): boolean {
  return !url || /\/images\/cover\/\//.test(url);
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch {
    return null;
  }
}

export function getCachedArtistImage(name?: string | null): string | null | undefined {
  if (!name) return null;
  const key = normalizeArtistKey(name);
  if (memory.has(key)) return memory.get(key);
  const prof = profileMemory.get(key);
  if (prof !== undefined) return prof?.imageUrl ?? null;
  return undefined;
}

export async function resolveDeezerArtistProfile(
  name?: string | null
): Promise<DeezerArtistProfile | null> {
  if (!name || !name.trim()) return null;
  const key = normalizeArtistKey(name);
  if (!key) return null;
  if (profileMemory.has(key)) return profileMemory.get(key) ?? null;

  const pending = inflightProfile.get(key);
  if (pending) return pending;

  const task = (async (): Promise<DeezerArtistProfile | null> => {
    try {
      const res = await fetchWithTimeout(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(name.trim())}&limit=10`
      );
      if (!res || !res.ok) return null; // erro de rede: não cacheia
      const json = await res.json();
      const list: any[] = Array.isArray(json?.data) ? json.data : [];
      const match = list
        .filter((a) => normalizeArtistKey(String(a?.name || '')) === key)
        .sort((a, b) => (b?.nb_fan || 0) - (a?.nb_fan || 0))[0];

      if (!match) {
        profileMemory.set(key, null);
        memory.set(key, null);
        persist();
        return null;
      }

      const rawUrl: string | undefined = match?.picture_xl || match?.picture_big || match?.picture_medium;
      const imageUrl = !isPlaceholder(rawUrl) ? rawUrl! : null;

      const profile: DeezerArtistProfile = {
        id: Number(match.id),
        name: String(match.name || name.trim()),
        imageUrl,
        nbFans: Number(match.nb_fan || 0),
        nbAlbums: Number(match.nb_album || 0),
      };

      profileMemory.set(key, profile);
      memory.set(key, imageUrl);
      persist();
      return profile;
    } catch {
      return null;
    } finally {
      inflightProfile.delete(key);
    }
  })();

  inflightProfile.set(key, task);
  return task;
}

export async function resolveArtistImage(name?: string | null): Promise<string | null> {
  if (!name || !name.trim()) return null;
  const key = normalizeArtistKey(name);
  if (!key) return null;
  if (memory.has(key)) return memory.get(key) ?? null;
  const profile = await resolveDeezerArtistProfile(name);
  return profile?.imageUrl ?? null;
}

/**
 * Busca todas as capas oficiais da discografia de um artista no Deezer em uma única chamada.
 * Permite enriquecer instantaneamente as capas de álbuns, EPs e singles da tela do artista.
 */
export async function fetchDeezerArtistAlbums(
  artistName?: string | null
): Promise<DeezerAlbumCover[]> {
  if (!artistName || !artistName.trim()) return [];
  const key = normalizeArtistKey(artistName);
  if (!key) return [];

  if (discographyMemory.has(key)) {
    return discographyMemory.get(key) || [];
  }

  try {
    const raw = Storage.getItem(DISCOGRAPHY_CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw) as { items: DeezerAlbumCover[]; cachedAt: number };
      if (Date.now() - parsed.cachedAt < DISCOGRAPHY_TTL_MS && Array.isArray(parsed.items)) {
        discographyMemory.set(key, parsed.items);
        return parsed.items;
      }
      Storage.removeItem(DISCOGRAPHY_CACHE_PREFIX + key);
    }
  } catch {
    // ignore
  }

  const pending = inflightDiscography.get(key);
  if (pending) return pending;

  const task = (async (): Promise<DeezerAlbumCover[]> => {
    try {
      const profile = await resolveDeezerArtistProfile(artistName);
      if (!profile?.id) return [];

      const rawList: any[] = [];
      for (let page = 0; page < 3; page++) {
        const index = page * 100;
        const res = await fetchWithTimeout(
          `https://api.deezer.com/artist/${profile.id}/albums?limit=100&index=${index}`,
          7500
        );
        if (!res || !res.ok) break;
        const json = await res.json();
        const batch: any[] = Array.isArray(json?.data) ? json.data : [];
        rawList.push(...batch);
        if (batch.length < 100 || !json?.next) break;
      }

      const items: DeezerAlbumCover[] = [];
      for (const alb of rawList) {
        const coverBig = alb?.cover_big || alb?.cover_xl || alb?.cover_medium || '';
        if (isAlbumPlaceholder(coverBig)) continue;
        const rt = String(alb?.record_type || '').toLowerCase();
        // Ignora compilações/coletâneas (`compile`) para nunca misturar com álbuns oficiais
        if (rt !== 'album' && rt !== 'ep' && rt !== 'single') continue;
        const recordType: 'album' | 'ep' | 'single' =
          rt === 'ep' ? 'ep' : rt === 'single' ? 'single' : 'album';

        items.push({
          id: Number(alb.id),
          title: String(alb.title || ''),
          cover_xl: alb.cover_xl || alb.cover_big || coverBig,
          cover_big: alb.cover_big || alb.cover_xl || coverBig,
          cover_medium: alb.cover_medium || alb.cover_big || coverBig,
          cover_small: alb.cover_small || alb.cover_medium || coverBig,
          release_date: String(alb.release_date || ''),
          record_type: recordType,
          trackCount: typeof alb.nb_tracks === 'number' ? alb.nb_tracks : undefined,
        });
      }

      discographyMemory.set(key, items);
      try {
        Storage.setItem(
          DISCOGRAPHY_CACHE_PREFIX + key,
          JSON.stringify({ items, cachedAt: Date.now() })
        );
      } catch {
        // ignore
      }
      return items;
    } catch {
      return [];
    } finally {
      inflightDiscography.delete(key);
    }
  })();

  inflightDiscography.set(key, task);
  return task;
}

/**
 * Constrói um índice rápido de capas do Deezer por título normalizado (exato e sem sufixos de edição).
 */
export function buildDeezerCoverIndex(items: DeezerAlbumCover[]): {
  exact: Map<string, DeezerAlbumCover>;
  base: Map<string, DeezerAlbumCover>;
} {
  const exact = new Map<string, DeezerAlbumCover>();
  const base = new Map<string, DeezerAlbumCover>();
  for (const item of items) {
    const exactKey = normalizeAlbumTitle(item.title);
    if (exactKey && !exact.has(exactKey)) {
      exact.set(exactKey, item);
    }
    const baseKey = normalizeAlbumTitleBase(item.title);
    if (baseKey && !base.has(baseKey)) {
      base.set(baseKey, item);
    }
  }
  return { exact, base };
}

export function matchDeezerCover(
  albumTitle: string,
  index: { exact: Map<string, DeezerAlbumCover>; base: Map<string, DeezerAlbumCover> }
): DeezerAlbumCover | null {
  const exactKey = normalizeAlbumTitle(albumTitle);
  if (exactKey && index.exact.has(exactKey)) {
    return index.exact.get(exactKey)!;
  }
  const baseKey = normalizeAlbumTitleBase(albumTitle);
  if (baseKey && index.base.has(baseKey)) {
    return index.base.get(baseKey)!;
  }
  return null;
}

export interface OfficialArtistFacts {
  label?: string;
  country?: string;
  activeYears?: string;
  officialWebsite?: string;
  wikidataId?: string;
}

const officialFactsCache = new Map<string, OfficialArtistFacts | null>();
const inflightOfficialFacts = new Map<string, Promise<OfficialArtistFacts | null>>();

const WIKIDATA_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
};

/**
 * Formata estritamente o período ativo mantendo SOMENTE o ano de início e o ano final (ou "Presente").
 * Exemplos: "2006 – Presente", "1993 – 2021".
 */
export function formatStrictActiveYears(raw?: string | null): string {
  if (!raw) return '';
  const text = String(raw).trim();
  if (!text) return '';

  const years = text.match(/\b(18\d{2}|19\d{2}|20\d{2})\b/g);
  if (!years || years.length === 0) return '';

  const startYear = years[0];
  const mentionsPresent = /present|presente|atual|hoje|now|current/i.test(text);
  if (years.length >= 2 && !mentionsPresent) {
    const endYear = years[years.length - 1];
    if (Number(endYear) >= Number(startYear)) {
      return `${startYear} – ${endYear}`;
    }
  }
  return `${startYear} – Presente`;
}

function extractYearFromWikidataClaim(claims: any[] | undefined): number | null {
  if (!Array.isArray(claims)) return null;
  let best: number | null = null;
  for (const c of claims) {
    const t = String(c?.mainsnak?.datavalue?.value?.time || '');
    const m = t.match(/([12]\d{3})/);
    if (m) {
      const y = Number(m[1]);
      if (y >= 1850 && y <= new Date().getFullYear() + 1) {
        best = best === null ? y : Math.min(best, y);
      }
    }
  }
  return best;
}

function extractLatestYearFromWikidataClaim(claims: any[] | undefined): number | null {
  if (!Array.isArray(claims)) return null;
  let best: number | null = null;
  for (const c of claims) {
    const t = String(c?.mainsnak?.datavalue?.value?.time || '');
    const m = t.match(/([12]\d{3})/);
    if (m) {
      const y = Number(m[1]);
      if (y >= 1850 && y <= new Date().getFullYear() + 1) {
        best = best === null ? y : Math.max(best, y);
      }
    }
  }
  return best;
}

/**
 * Busca informações oficiais atualizadas do artista diretamente no Wikidata
 * (Gravadora P264, País P495/P27, Período Ativo P2031/P571..P2032/P576/P570 e Site Oficial P856).
 */
export async function fetchOfficialArtistFacts(
  artistName: string,
  knownWikidataId?: string
): Promise<OfficialArtistFacts | null> {
  const cleanName = (artistName || '').trim();
  if (!cleanName && !knownWikidataId) return null;

  const cacheKey = `${cleanName.toLowerCase()}::${knownWikidataId || ''}`;
  if (officialFactsCache.has(cacheKey)) {
    return officialFactsCache.get(cacheKey) ?? null;
  }
  const pending = inflightOfficialFacts.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<OfficialArtistFacts | null> => {
    try {
      let qid = knownWikidataId?.trim() || '';
      if (!qid) {
        const searchRes = await fetch(
          `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
            cleanName
          )}&language=en&limit=6&format=json&origin=*`,
          { headers: WIKIDATA_HEADERS }
        );
        if (searchRes.ok) {
          const searchJson = await searchRes.json();
          const list: any[] = Array.isArray(searchJson?.search) ? searchJson.search : [];
          const normClean = cleanName.toLowerCase();
          const isMusicDesc = (d: string) =>
            /singer|musician|rapper|band|group|artist|songwriter|vocalist|producer|duo|dj|cantor|cantora|banda|músic/i.test(
              d
            );
          const musicHit =
            list.find(
              (c) =>
                String(c?.label || '').trim().toLowerCase() === normClean &&
                isMusicDesc(String(c?.description || ''))
            ) ||
            list.find((c) => isMusicDesc(String(c?.description || ''))) ||
            list.find((c) => String(c?.label || '').trim().toLowerCase() === normClean);
          if (musicHit?.id) qid = String(musicHit.id);
        }
      }
      if (!qid) {
        officialFactsCache.set(cacheKey, null);
        return null;
      }

      const entRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          qid
        )}&props=claims&format=json&origin=*`,
        { headers: WIKIDATA_HEADERS }
      );
      if (!entRes.ok) return null;
      const entJson = await entRes.json();
      const entity = entJson?.entities?.[qid];
      const claims = entity?.claims;
      if (!claims) return null;

      // 1. Site oficial (P856) - prefere o statement com rank 'preferred' ou o mais recente
      const websiteClaims: any[] = Array.isArray(claims.P856) ? claims.P856 : [];
      const preferredWeb =
        websiteClaims.find((c) => c?.rank === 'preferred') ||
        websiteClaims[websiteClaims.length - 1] ||
        websiteClaims[0];
      const rawWebsite = preferredWeb?.mainsnak?.datavalue?.value;
      const officialWebsite =
        typeof rawWebsite === 'string' && /^https?:\/\//i.test(rawWebsite.trim())
          ? rawWebsite.trim()
          : undefined;

      // 2. Período ativo (somente anos: início e fim ou Presente)
      const startYear =
        extractYearFromWikidataClaim(claims.P2031) ||
        extractYearFromWikidataClaim(claims.P571);
      const endYear =
        extractLatestYearFromWikidataClaim(claims.P2032) ||
        extractLatestYearFromWikidataClaim(claims.P576) ||
        extractLatestYearFromWikidataClaim(claims.P570);
      const activeYears = startYear
        ? endYear && endYear >= startYear
          ? `${startYear} – ${endYear}`
          : `${startYear} – Presente`
        : undefined;

      // 3. País (P495 country of origin -> P27 citizenship) e Gravadora (P264 - prioriza preferred / sem end time P582)
      const countryQid =
        claims.P495?.[0]?.mainsnak?.datavalue?.value?.id ||
        claims.P27?.[0]?.mainsnak?.datavalue?.value?.id ||
        '';

      const labelClaims: any[] = Array.isArray(claims.P264) ? claims.P264 : [];
      const currentLabelClaim =
        labelClaims.find((c) => c?.rank === 'preferred') ||
        [...labelClaims].reverse().find((c) => !c?.qualifiers?.P582) ||
        labelClaims[labelClaims.length - 1];
      const labelQid = currentLabelClaim?.mainsnak?.datavalue?.value?.id || '';

      const qidsToResolve = [countryQid, labelQid].filter(Boolean);
      let country: string | undefined;
      let label: string | undefined;

      if (qidsToResolve.length > 0) {
        const lblRes = await fetch(
          `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
            qidsToResolve.join('|')
          )}&props=labels&languages=pt|pt-br|en&format=json&origin=*`,
          { headers: WIKIDATA_HEADERS }
        );
        if (lblRes.ok) {
          const lblJson = await lblRes.json();
          const ents = lblJson?.entities || {};
          if (countryQid && ents[countryQid]?.labels) {
            const cl = ents[countryQid].labels;
            country = cl?.pt?.value || cl?.['pt-br']?.value || cl?.en?.value || undefined;
          }
          if (labelQid && ents[labelQid]?.labels) {
            const ll = ents[labelQid].labels;
            label = ll?.en?.value || ll?.pt?.value || ll?.['pt-br']?.value || undefined;
          }
        }
      }

      const result: OfficialArtistFacts = {
        label,
        country,
        activeYears,
        officialWebsite,
        wikidataId: qid,
      };
      officialFactsCache.set(cacheKey, result);
      return result;
    } catch {
      return null;
    } finally {
      inflightOfficialFacts.delete(cacheKey);
    }
  })();

  inflightOfficialFacts.set(cacheKey, task);
  return task;
}
