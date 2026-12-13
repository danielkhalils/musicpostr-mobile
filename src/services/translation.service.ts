import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { AppLanguageOption } from './settings.service';

const isWebSSR = Platform.OS === 'web' && typeof window === 'undefined';
const CACHE_PREFIX = 'musicpostr_tr_v1_';

const memoryCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

/**
 * Dicionário instantâneo para termos musicais, gêneros, tipos de lançamento e frases padrão do banco.
 */
const INSTANT_MAP: Record<string, { 'en-US': string; 'es-ES': string }> = {
  'artista oficial': { 'en-US': 'Official Artist', 'es-ES': 'Artista Oficial' },
  'independente': { 'en-US': 'Independent', 'es-ES': 'Independiente' },
  'álbum oficial': { 'en-US': 'Official Album', 'es-ES': 'Álbum Oficial' },
  'ep oficial': { 'en-US': 'Official EP', 'es-ES': 'EP Oficial' },
  'single oficial': { 'en-US': 'Official Single', 'es-ES': 'Sencillo Oficial' },
  'recente': { 'en-US': 'Recent', 'es-ES': 'Reciente' },
  'agora': { 'en-US': 'Now', 'es-ES': 'Ahora' },
  'hoje': { 'en-US': 'Today', 'es-ES': 'Hoy' },
  'ontem': { 'en-US': 'Yesterday', 'es-ES': 'Ayer' },
  'música brasileira': { 'en-US': 'Brazilian Music', 'es-ES': 'Música Brasileña' },
  'eletrônica': { 'en-US': 'Electronic', 'es-ES': 'Electrónica' },
  'eletronica': { 'en-US': 'Electronic', 'es-ES': 'Electrónica' },
  'clássica': { 'en-US': 'Classical', 'es-ES': 'Clásica' },
  'trilha sonora': { 'en-US': 'Soundtrack', 'es-ES': 'Banda Sonora' },
  'alternativo': { 'en-US': 'Alternative', 'es-ES': 'Alternativo' },
  'sertanejo': { 'en-US': 'Sertanejo', 'es-ES': 'Sertanejo' },
  'pagode': { 'en-US': 'Pagode', 'es-ES': 'Pagode' },
  'samba': { 'en-US': 'Samba', 'es-ES': 'Samba' },
  'bossa nova': { 'en-US': 'Bossa Nova', 'es-ES': 'Bossa Nova' },
  'mpb': { 'en-US': 'MPB', 'es-ES': 'MPB' },
  'banda': { 'en-US': 'Band', 'es-ES': 'Banda' },
  'grupo': { 'en-US': 'Group', 'es-ES': 'Grupo' },
  'solo': { 'en-US': 'Solo Artist', 'es-ES': 'Solista' },
  'person': { 'en-US': 'Solo Artist', 'es-ES': 'Solista' },
  'group': { 'en-US': 'Group', 'es-ES': 'Grupo' },
  'ativo desde os primeiros anos de formação musical até os dias de hoje': {
    'en-US': 'Active from early musical beginnings through today',
    'es-ES': 'Activo desde sus primeros años de formación musical hasta hoy',
  },
  'entusiasta de álbuns conceituais, vinil e descobertas musicais na comunidade musicpostr.': {
    'en-US': 'Enthusiast of concept albums, vinyl, and musical discoveries in the Musicpostr community.',
    'es-ES': 'Entusiasta de álbumes conceptuales, vinilos y descubrimientos musicales en la comunidad Musicpostr.',
  },
  'coletânea personalizada de álbuns favoritos.': {
    'en-US': 'Custom collection of favorite albums.',
    'es-ES': 'Colección personalizada de álbumes favoritos.',
  },
  'criado recentemente': {
    'en-US': 'Created recently',
    'es-ES': 'Creado recientemente',
  },
};

function hashText(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function toShortLang(lang: AppLanguageOption): 'pt' | 'en' | 'es' {
  if (lang === 'en-US') return 'en';
  if (lang === 'es-ES') return 'es';
  return 'pt';
}

/**
 * Tradução síncrona instantânea para termos conhecidos (gêneros, tipos, rótulos padrão).
 */
export function translateMetadataSync(
  text: string | null | undefined,
  targetLang: AppLanguageOption
): string {
  if (!text) return '';
  const trimmed = text.trim();
  if (!trimmed || targetLang === 'pt-BR') return trimmed;

  const lower = trimmed.toLowerCase();
  const direct = INSTANT_MAP[lower];
  if (direct) {
    return direct[targetLang];
  }

  const cacheKey = `${targetLang}:${hashText(trimmed)}`;
  const cached = memoryCache.get(cacheKey);
  if (cached) return cached;

  return trimmed;
}

async function fetchRemoteTranslation(
  text: string,
  targetLang: AppLanguageOption
): Promise<string | null> {
  const tl = toShortLang(targetLang);

  // 1. Google Translate public endpoint (suporta textos longos com ótima qualidade)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.[0])) {
        const joined = json[0]
          .map((chunk: any) => (Array.isArray(chunk) ? String(chunk[0] || '') : ''))
          .join('')
          .trim();
        if (joined) return joined;
      }
    }
  } catch {
    // Fallback abaixo
  }

  // 2. Fallback: MyMemory API (para textos curtos/médios até 500 chars)
  if (text.length <= 500) {
    try {
      const detected = detectTextLanguage(text);
      const sl =
        detected && detected !== 'other' && detected !== tl
          ? detected
          : tl === 'pt'
            ? 'en'
            : 'pt';
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sl}|${tl}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const json = await res.json();
        const translated = json?.responseData?.translatedText;
        if (typeof translated === 'string' && translated.trim()) {
          return translated.trim();
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

/**
 * Traduz textos dinâmicos (como descrições/bios de artistas, gravadoras e resumos)
 * com cache em memória e AsyncStorage.
 */
export async function translateDynamicText(
  text: string | null | undefined,
  targetLang: AppLanguageOption
): Promise<string> {
  if (!text) return '';
  const trimmed = text.trim();
  if (!trimmed) return '';

  // Verifica dicionário instantâneo primeiro
  if (targetLang !== 'pt-BR') {
    const direct = INSTANT_MAP[trimmed.toLowerCase()];
    if (direct) return direct[targetLang];
  } else {
    // Se já está em português e é texto curto padrão, evita requisição desnecessária
    // Mas se o texto parece estar em inglês (ex: bio vinda do MusicBrainz/Last.fm), traduz para PT-BR!
    const looksPortuguese =
      /[ãõçáéíóúâêôà]|(\b(de|da|do|das|dos|em|para|com|uma|que|foi|são|música|álbum|banda|cantor|cantora|artista)\b)/i.test(
        trimmed
      );
    if (looksPortuguese) {
      return trimmed;
    }
  }

  const cacheKey = `${targetLang}:${hashText(trimmed)}`;
  const mem = memoryCache.get(cacheKey);
  if (mem) return mem;

  const existingFlight = inFlightRequests.get(cacheKey);
  if (existingFlight) return existingFlight;

  const promise = (async () => {
    // Verifica cache persistente no AsyncStorage
    if (!isWebSSR) {
      try {
        const stored = await AsyncStorage.getItem(`${CACHE_PREFIX}${cacheKey}`);
        if (stored) {
          memoryCache.set(cacheKey, stored);
          return stored;
        }
      } catch {
        // ignore
      }
    }

    const translated = await fetchRemoteTranslation(trimmed, targetLang);
    const result = translated || trimmed;
    memoryCache.set(cacheKey, result);

    if (translated && !isWebSSR) {
      AsyncStorage.setItem(`${CACHE_PREFIX}${cacheKey}`, translated).catch(() => {});
    }

    return result;
  })();

  inFlightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

const PT_STOPWORDS = new Set([
  'que', 'não', 'nao', 'uma', 'para', 'com', 'por', 'mais', 'como', 'mas', 'foi',
  'são', 'sao', 'muito', 'muita', 'muitos', 'esse', 'essa', 'isso', 'este', 'esta',
  'aqui', 'você', 'voce', 'também', 'tambem', 'melhor', 'álbum', 'album', 'música',
  'musica', 'músicas', 'musicas', 'faixa', 'faixas', 'gostei', 'amei', 'demais',
  'incrível', 'incrivel', 'perfeito', 'perfeita', 'bom', 'boa', 'ótimo', 'otimo',
  'sempre', 'ainda', 'quando', 'onde', 'tudo', 'nada', 'meu', 'minha', 'seu', 'sua',
  'nós', 'eles', 'elas', 'pelo', 'pela', 'dos', 'das', 'num', 'numa', 'pra', 'pro',
  'tá', 'ta', 'né', 'ne', 'cara', 'mano', 'ouvir', 'ouvindo', 'ouvi', 'som', 'obra',
  'prima', 'achei', 'acho', 'tenho', 'estou', 'está', 'estão', 'estao', 'ser', 'ter',
  'fazer', 'porque', 'sobre', 'entre', 'sem', 'até', 'ate', 'já', 'ja', 'só', 'so',
]);

const ES_STOPWORDS = new Set([
  'el', 'los', 'las', 'del', 'con', 'una', 'unos', 'unas', 'pero', 'muy', 'más',
  'este', 'esta', 'esto', 'estos', 'estas', 'ese', 'esa', 'eso', 'porque', 'también',
  'mejor', 'canción', 'cancion', 'canciones', 'disco', 'discos', 'encanta', 'encantó',
  'encanto', 'increíble', 'genial', 'bueno', 'buena', 'buenísimo', 'todo', 'nada',
  'siempre', 'nunca', 'aquí', 'donde', 'cuando', 'qué', 'quién', 'cómo', 'estoy',
  'está', 'están', 'estan', 'son', 'fue', 'tiene', 'tienen', 'hacer', 'desde', 'sobre',
  'entre', 'sin', 'hasta', 'hacia', 'mis', 'tus', 'sus', 'nosotros', 'ellos', 'ellas',
  'yo', 'escuchar', 'escuchando', 'escuché', 'hermoso', 'hermosa', 'maravilloso',
  'obra', 'maestra', 'mucho', 'mucha', 'muchos', 'parece', 'creo', 'gustó', 'gusto',
  'gusta', 'favorito', 'favorita', 'aunque', 'entonces', 'ahora', 'hoy', 'ayer',
]);

const EN_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'has', 'had', 'was',
  'were', 'are', 'not', 'but', 'you', 'your', 'they', 'their', 'them', 'his', 'her',
  'our', 'its', 'can', 'will', 'would', 'could', 'should', 'just', 'very', 'really',
  'love', 'loved', 'best', 'great', 'good', 'amazing', 'awesome', 'track', 'tracks',
  'song', 'songs', 'albums', 'music', 'listen', 'listening', 'listened', 'favorite',
  'favourite', 'ever', 'never', 'always', 'still', 'one', 'all', 'more', 'most',
  'about', 'into', 'over', 'after', 'before', 'when', 'where', 'what', 'which', 'who',
  'how', 'why', 'been', 'being', 'much', 'many', 'some', 'only', 'also', 'too',
  'masterpiece', 'incredible', 'perfect', 'vibe', 'vibes', 'production', 'vocals',
  'lyrics', 'sound', 'sounds', 'feel', 'feels', 'felt', 'think', 'thought', 'like',
  'dont', 'doesnt', 'didnt', 'cant', 'wont', 'im', 'youre', 'ive', 'thats',
]);

/**
 * Detecta o idioma provável de um texto escrito por usuário (comentário, review, etc.).
 * Retorna null quando o texto é curto ou ambíguo demais para classificar com segurança.
 */
export function detectTextLanguage(
  text: string | null | undefined
): 'pt' | 'en' | 'es' | 'other' | null {
  if (!text) return null;
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/@[a-zA-Z0-9._-]+/g, ' ')
    .trim();

  if (cleaned.length < 5) return null;

  if (/[\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0600-\u06FF\u0370-\u03FF]/.test(cleaned)) {
    return 'other';
  }

  const words = cleaned
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-zà-öø-ÿ]+/i)
    .filter((w) => w.length >= 2);

  if (words.length < 2) return null;

  let ptScore = 0;
  let esScore = 0;
  let enScore = 0;

  const ptStrongChars = (cleaned.match(/[ãõç]/gi) || []).length;
  const ptSoftChars = (cleaned.match(/[âêôà]/gi) || []).length;
  const esStrongChars = (cleaned.match(/[ñ¿¡]/gi) || []).length;

  ptScore += ptStrongChars * 3.5 + ptSoftChars * 1.5;
  esScore += esStrongChars * 4;

  const enContractions = (
    cleaned.match(/\b(i'm|you're|it's|don't|doesn't|didn't|can't|won't|i've|that's|there's|isn't|aren't|wasn't)\b/gi) || []
  ).length;
  enScore += enContractions * 3;

  for (const w of words) {
    const inPt = PT_STOPWORDS.has(w);
    const inEs = ES_STOPWORDS.has(w);
    const inEn = EN_STOPWORDS.has(w);

    if (inPt && !inEs) ptScore += 2;
    else if (inEs && !inPt) esScore += 2;
    else if (inPt && inEs) {
      ptScore += 0.6;
      esScore += 0.6;
    }

    if (inEn) enScore += 2.2;
  }

  const maxScore = Math.max(ptScore, esScore, enScore);
  if (maxScore < 2) return null;

  if (enScore >= ptScore && enScore >= esScore && enScore >= 2.2) {
    if (enScore - Math.max(ptScore, esScore) >= 1) return 'en';
  }
  if (ptScore >= esScore && ptScore >= enScore) {
    if (ptScore - Math.max(esScore, enScore) >= 0.8) return 'pt';
  }
  if (esScore > ptScore && esScore >= enScore) {
    if (esScore - Math.max(ptScore, enScore) >= 0.8) return 'es';
  }

  return null;
}

/**
 * Verifica se o texto está em um idioma diferente do idioma escolhido pelo usuário.
 */
export function isDifferentLanguageFromUser(
  text: string | null | undefined,
  userLang: AppLanguageOption
): boolean {
  const detected = detectTextLanguage(text);
  if (!detected) return false;
  if (detected === 'other') return true;
  return detected !== toShortLang(userLang);
}

/**
 * Tradução sob demanda (acionada apenas quando o usuário clica em "Traduzir").
 */
export async function translateUserContent(
  text: string,
  targetLang: AppLanguageOption
): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return '';

  const cacheKey = `user_${targetLang}:${hashText(trimmed)}`;
  const mem = memoryCache.get(cacheKey);
  if (mem) return mem;

  const existingFlight = inFlightRequests.get(cacheKey);
  if (existingFlight) return existingFlight;

  const promise = (async () => {
    if (!isWebSSR) {
      try {
        const stored = await AsyncStorage.getItem(`${CACHE_PREFIX}${cacheKey}`);
        if (stored) {
          memoryCache.set(cacheKey, stored);
          return stored;
        }
      } catch {
        // ignore
      }
    }

    const translated = await fetchRemoteTranslation(trimmed, targetLang);
    const result = translated || trimmed;
    memoryCache.set(cacheKey, result);

    if (translated && !isWebSSR) {
      AsyncStorage.setItem(`${CACHE_PREFIX}${cacheKey}`, translated).catch(() => {});
    }

    return result;
  })();

  inFlightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}
