import { type ArtistAwardRecord } from './catalog.service';
import { type AlbumAward } from './musicBrainz.service';

export const WIKI_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
};

export const WIKI_IMAGE_HEADERS = {
  'User-Agent': 'MusicpostrMobile/1.0 (https://musicpostr.app)',
};

async function fetchWikiWithTimeout(url: string, timeoutMs = 6500): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers: WIKI_HEADERS, signal: controller.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const awardLogoCache = new Map<string, string | null>();
const inflightAwardLogo = new Map<string, Promise<string | null>>();
const artistAwardsCache = new Map<string, ArtistAwardRecord[]>();
const allArtistAwardsCache = new Map<string, ArtistAwardRecord[]>();
const inflightAllArtistAwards = new Map<string, Promise<ArtistAwardRecord[]>>();
const albumAwardsCache = new Map<string, AlbumAward[]>();
const inflightAlbumAwards = new Map<string, Promise<AlbumAward[]>>();
const discoveredAlbumAwardsByArtist = new Map<string, ArtistAwardRecord[]>();

interface CeremonyDefinition {
  key: string;
  name: string;
  wikiTitle: string;
  wikiSite?: 'en' | 'pt' | 'es';
  officialDomain?: string;
  keywords: string[];
}

const CEREMONY_DEFINITIONS: CeremonyDefinition[] = [
  {
    key: 'latin_grammy',
    name: 'Latin Grammy Awards',
    wikiTitle: 'Latin_Grammy_Award',
    wikiSite: 'en',
    officialDomain: 'latingrammy.com',
    keywords: ['latin grammy', 'grammy latino'],
  },
  {
    key: 'grammy',
    name: 'Grammy Awards',
    wikiTitle: 'Grammy_Award',
    wikiSite: 'en',
    officialDomain: 'grammy.com',
    keywords: ['grammy'],
  },
  {
    key: 'vma_japan',
    name: 'MTV Video Music Awards Japan',
    wikiTitle: 'MTV_Video_Music_Awards_Japan',
    wikiSite: 'en',
    officialDomain: 'mtvjapan.com',
    keywords: ['video music awards japan', 'vmaj', 'mtv japan'],
  },
  {
    key: 'vmb',
    name: 'MTV Video Music Brasil',
    wikiTitle: 'MTV_Video_Music_Brasil',
    wikiSite: 'pt',
    officialDomain: 'mtv.com.br',
    keywords: ['video music brasil', 'mtv vmb', 'vmb'],
  },
  {
    key: 'vma',
    name: 'MTV Video Music Awards',
    wikiTitle: 'MTV_Video_Music_Award',
    wikiSite: 'en',
    officialDomain: 'mtv.com',
    keywords: ['video music award', 'vma', 'mtv video'],
  },
  {
    key: 'ema',
    name: 'MTV Europe Music Awards',
    wikiTitle: 'MTV_Europe_Music_Award',
    wikiSite: 'en',
    officialDomain: 'mtvema.com',
    keywords: ['europe music award', 'ema', 'mtv europe'],
  },
  {
    key: 'mtv_miaw',
    name: 'MTV MIAW',
    wikiTitle: 'MTV_Millennial_Awards',
    wikiSite: 'en',
    officialDomain: 'mtvla.com',
    keywords: ['miaw', 'millennial award'],
  },
  {
    key: 'brit',
    name: 'BRIT Awards',
    wikiTitle: 'Brit_Awards',
    wikiSite: 'en',
    officialDomain: 'brits.co.uk',
    keywords: ['brit award', 'brits'],
  },
  {
    key: 'latin_billboard',
    name: 'Billboard Latin Music Awards',
    wikiTitle: 'Billboard_Latin_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'billboard.com',
    keywords: ['billboard latin', 'latino da billboard'],
  },
  {
    key: 'bbma',
    name: 'Billboard Music Awards',
    wikiTitle: 'Billboard_Music_Award',
    wikiSite: 'en',
    officialDomain: 'billboard.com',
    keywords: ['billboard'],
  },
  {
    key: 'latin_ama',
    name: 'Latin American Music Awards',
    wikiTitle: 'Latin_American_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'telemundo.com',
    keywords: ['latin american music award'],
  },
  {
    key: 'ama',
    name: 'American Music Awards',
    wikiTitle: 'American_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'theamas.com',
    keywords: ['american music award', 'amas'],
  },
  {
    key: 'oscar',
    name: 'Academy Awards (Oscar)',
    wikiTitle: 'Academy_Awards',
    wikiSite: 'en',
    officialDomain: 'oscars.org',
    keywords: ['academy award', 'oscar'],
  },
  {
    key: 'golden_globe',
    name: 'Golden Globe Awards',
    wikiTitle: 'Golden_Globe_Awards',
    wikiSite: 'en',
    officialDomain: 'goldenglobes.com',
    keywords: ['golden globe', 'globo de ouro'],
  },
  {
    key: 'critics_choice',
    name: "Critics' Choice Awards",
    wikiTitle: "Critics'_Choice_Awards",
    wikiSite: 'en',
    officialDomain: 'criticschoice.com',
    keywords: ["critics' choice", 'critics choice'],
  },
  {
    key: 'bet_hiphop',
    name: 'BET Hip Hop Awards',
    wikiTitle: 'BET_Hip_Hop_Awards',
    wikiSite: 'en',
    officialDomain: 'bet.com',
    keywords: ['bet hip hop'],
  },
  {
    key: 'bet',
    name: 'BET Awards',
    wikiTitle: 'BET_Awards',
    wikiSite: 'en',
    officialDomain: 'bet.com',
    keywords: ['bet award'],
  },
  {
    key: 'iheart',
    name: 'iHeartRadio Music Awards',
    wikiTitle: 'IHeartRadio_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'iheart.com',
    keywords: ['iheartradio', 'iheart'],
  },
  {
    key: 'mercury',
    name: 'Mercury Prize',
    wikiTitle: 'Mercury_Prize',
    wikiSite: 'en',
    officialDomain: 'mercuryprize.com',
    keywords: ['mercury prize', 'mercury music'],
  },
  {
    key: 'polaris',
    name: 'Polaris Music Prize',
    wikiTitle: 'Polaris_Music_Prize',
    wikiSite: 'en',
    officialDomain: 'polarismusicprize.ca',
    keywords: ['polaris music prize', 'polaris prize'],
  },
  {
    key: 'juno',
    name: 'Juno Awards',
    wikiTitle: 'Juno_Award',
    wikiSite: 'en',
    officialDomain: 'junoawards.ca',
    keywords: ['juno award'],
  },
  {
    key: 'aria',
    name: 'ARIA Music Awards',
    wikiTitle: 'ARIA_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'aria.com.au',
    keywords: ['aria music', 'aria award'],
  },
  {
    key: 'mama',
    name: 'MAMA Awards',
    wikiTitle: 'MAMA_Awards',
    wikiSite: 'en',
    officialDomain: 'mnetplus.world',
    keywords: ['mama award', 'mnet asian'],
  },
  {
    key: 'mma',
    name: 'Melon Music Awards',
    wikiTitle: 'Melon_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'melon.com',
    keywords: ['melon music'],
  },
  {
    key: 'golden_disc',
    name: 'Golden Disc Awards',
    wikiTitle: 'Golden_Disc_Awards',
    wikiSite: 'en',
    officialDomain: 'goldendisc.co.kr',
    keywords: ['golden disc'],
  },
  {
    key: 'circle_chart',
    name: 'Circle Chart Music Awards',
    wikiTitle: 'Circle_Chart_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'circlechart.kr',
    keywords: ['circle chart', 'gaon chart'],
  },
  {
    key: 'seoul_music',
    name: 'Seoul Music Awards',
    wikiTitle: 'Seoul_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'seoulmusicawards.com',
    keywords: ['seoul music'],
  },
  {
    key: 'korean_music',
    name: 'Korean Music Awards',
    wikiTitle: 'Korean_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'koreanmusicawards.com',
    keywords: ['korean music award'],
  },
  {
    key: 'japan_gold_disc',
    name: 'Japan Gold Disc Award',
    wikiTitle: 'Japan_Gold_Disc_Award',
    wikiSite: 'en',
    officialDomain: 'golddisc.jp',
    keywords: ['japan gold disc'],
  },
  {
    key: 'multishow',
    name: 'Prêmio Multishow',
    wikiTitle: 'Prêmio_Multishow_de_Música_Brasileira',
    wikiSite: 'pt',
    officialDomain: 'multishow.globo.com',
    keywords: ['multishow'],
  },
  {
    key: 'pmb',
    name: 'Prêmio da Música Brasileira',
    wikiTitle: 'Prêmio_da_Música_Brasileira',
    wikiSite: 'pt',
    officialDomain: 'premiodamusica.com.br',
    keywords: ['música brasileira', 'musica brasileira', 'premio da musica'],
  },
  {
    key: 'apca',
    name: 'Prêmio APCA',
    wikiTitle: 'Prêmio_APCA',
    wikiSite: 'pt',
    officialDomain: 'apca.org.br',
    keywords: ['apca', 'críticos de arte de são paulo'],
  },
  {
    key: 'wme',
    name: 'WME Awards',
    wikiTitle: "Women's_Music_Event_Awards",
    wikiSite: 'pt',
    officialDomain: 'womensmusicevent.com.br',
    keywords: ['wme award', "women's music event"],
  },
  {
    key: 'breaktudo',
    name: 'BreakTudo Awards',
    wikiTitle: 'BreakTudo_Awards',
    wikiSite: 'pt',
    officialDomain: 'breaktudoawards.com',
    keywords: ['breaktudo'],
  },
  {
    key: 'meus_premios_nick',
    name: 'Meus Prêmios Nick',
    wikiTitle: 'Meus_Prêmios_Nick',
    wikiSite: 'pt',
    officialDomain: 'nickelodeon.com.br',
    keywords: ['meus prêmios nick', 'meus premios nick'],
  },
  {
    key: 'trofeu_imprensa',
    name: 'Troféu Imprensa',
    wikiTitle: 'Troféu_Imprensa',
    wikiSite: 'pt',
    officialDomain: 'sbt.com.br',
    keywords: ['troféu imprensa', 'trofeu imprensa'],
  },
  {
    key: 'melhores_do_ano',
    name: 'Melhores do Ano',
    wikiTitle: 'Melhores_do_Ano',
    wikiSite: 'pt',
    officialDomain: 'gshow.globo.com',
    keywords: ['melhores do ano'],
  },
  {
    key: 'premio_jovem',
    name: 'Prêmio Jovem Brasileiro',
    wikiTitle: 'Prêmio_Jovem_Brasileiro',
    wikiSite: 'pt',
    officialDomain: 'premiojovem.com.br',
    keywords: ['jovem brasileiro'],
  },
  {
    key: 'los40',
    name: 'LOS40 Music Awards',
    wikiTitle: 'LOS40_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'los40.com',
    keywords: ['los40', 'los 40'],
  },
  {
    key: 'premios_gardel',
    name: 'Premios Gardel',
    wikiTitle: 'Premios_Gardel',
    wikiSite: 'es',
    officialDomain: 'premiosgardel.org.ar',
    keywords: ['premios gardel', 'gardel award'],
  },
  {
    key: 'lo_nuestro',
    name: 'Premio Lo Nuestro',
    wikiTitle: 'Lo_Nuestro_Awards',
    wikiSite: 'en',
    officialDomain: 'univision.com',
    keywords: ['lo nuestro'],
  },
  {
    key: 'juventud',
    name: 'Premios Juventud',
    wikiTitle: 'Premios_Juventud',
    wikiSite: 'en',
    officialDomain: 'univision.com',
    keywords: ['premios juventud'],
  },
  {
    key: 'premios_odeon',
    name: 'Premios Odeón',
    wikiTitle: 'Premios_Odeón',
    wikiSite: 'es',
    officialDomain: 'premiosodeon.com',
    keywords: ['odeón', 'odeon'],
  },
  {
    key: 'nme',
    name: 'NME Awards',
    wikiTitle: 'NME_Awards',
    wikiSite: 'en',
    officialDomain: 'nme.com',
    keywords: ['nme award'],
  },
  {
    key: 'nrj',
    name: 'NRJ Music Awards',
    wikiTitle: 'NRJ_Music_Award',
    wikiSite: 'en',
    officialDomain: 'nrj.fr',
    keywords: ['nrj music'],
  },
  {
    key: 'victoires',
    name: 'Victoires de la Musique',
    wikiTitle: 'Victoires_de_la_Musique',
    wikiSite: 'en',
    officialDomain: 'lesvictoiresdelamusique.fr',
    keywords: ['victoires de la musique'],
  },
  {
    key: 'echo',
    name: 'Echo Music Prize',
    wikiTitle: 'Echo_Music_Prize',
    wikiSite: 'en',
    officialDomain: 'echopop.de',
    keywords: ['echo music', 'echo award', 'echo pop'],
  },
  {
    key: 'grammis',
    name: 'Grammis Awards',
    wikiTitle: 'Grammis',
    wikiSite: 'en',
    officialDomain: 'grammis.se',
    keywords: ['grammis'],
  },
  {
    key: 'danish_music',
    name: 'Danish Music Awards',
    wikiTitle: 'Danish_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'ifpi.dk',
    keywords: ['danish music'],
  },
  {
    key: 'mobo',
    name: 'MOBO Awards',
    wikiTitle: 'MOBO_Awards',
    wikiSite: 'en',
    officialDomain: 'mobo.com',
    keywords: ['mobo award'],
  },
  {
    key: 'soul_train',
    name: 'Soul Train Music Awards',
    wikiTitle: 'Soul_Train_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'bet.com',
    keywords: ['soul train'],
  },
  {
    key: 'naacp',
    name: 'NAACP Image Awards',
    wikiTitle: 'NAACP_Image_Awards',
    wikiSite: 'en',
    officialDomain: 'naacpimageawards.net',
    keywords: ['naacp image'],
  },
  {
    key: 'glaad',
    name: 'GLAAD Media Awards',
    wikiTitle: 'GLAAD_Media_Awards',
    wikiSite: 'en',
    officialDomain: 'glaad.org',
    keywords: ['glaad'],
  },
  {
    key: 'peoples_choice',
    name: "People's Choice Awards",
    wikiTitle: "People's_Choice_Awards",
    wikiSite: 'en',
    officialDomain: 'votepca.com',
    keywords: ["people's choice", 'peoples choice'],
  },
  {
    key: 'teen_choice',
    name: 'Teen Choice Awards',
    wikiTitle: 'Teen_Choice_Awards',
    wikiSite: 'en',
    officialDomain: 'fox.com',
    keywords: ['teen choice'],
  },
  {
    key: 'kids_choice',
    name: "Nickelodeon Kids' Choice Awards",
    wikiTitle: "Nickelodeon_Kids'_Choice_Awards",
    wikiSite: 'en',
    officialDomain: 'nick.com',
    keywords: ["kids' choice", 'kids choice'],
  },
  {
    key: 'cma',
    name: 'Country Music Association Awards',
    wikiTitle: 'Country_Music_Association_Awards',
    wikiSite: 'en',
    officialDomain: 'cmaawards.com',
    keywords: ['country music association', 'cma award'],
  },
  {
    key: 'acm',
    name: 'Academy of Country Music Awards',
    wikiTitle: 'Academy_of_Country_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'acmcountry.com',
    keywords: ['academy of country music', 'acm award'],
  },
  {
    key: 'cmt',
    name: 'CMT Music Awards',
    wikiTitle: 'CMT_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'cmt.com',
    keywords: ['cmt music'],
  },
  {
    key: 'dove',
    name: 'GMA Dove Awards',
    wikiTitle: 'GMA_Dove_Awards',
    wikiSite: 'en',
    officialDomain: 'doveawards.com',
    keywords: ['dove award'],
  },
  {
    key: 'kerrang',
    name: 'Kerrang! Awards',
    wikiTitle: 'Kerrang!_Awards',
    wikiSite: 'en',
    officialDomain: 'kerrang.com',
    keywords: ['kerrang'],
  },
  {
    key: 'q_awards',
    name: 'Q Awards',
    wikiTitle: 'Q_Awards',
    wikiSite: 'en',
    officialDomain: 'qthemusic.com',
    keywords: ['q awards', 'q award'],
  },
  {
    key: 'ukmva',
    name: 'UK Music Video Awards',
    wikiTitle: 'UK_Music_Video_Awards',
    wikiSite: 'en',
    officialDomain: 'ukmva.com',
    keywords: ['uk music video'],
  },
  {
    key: 'apple_music',
    name: 'Apple Music Awards',
    wikiTitle: 'Apple_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'music.apple.com',
    keywords: ['apple music award'],
  },
  {
    key: 'spotify',
    name: 'Spotify Awards',
    wikiTitle: 'Spotify_Awards',
    wikiSite: 'en',
    officialDomain: 'open.spotify.com',
    keywords: ['spotify award'],
  },
  {
    key: 'webby',
    name: 'Webby Awards',
    wikiTitle: 'Webby_Awards',
    wikiSite: 'en',
    officialDomain: 'webbyawards.com',
    keywords: ['webby'],
  },
  {
    key: 'world_music',
    name: 'World Music Awards',
    wikiTitle: 'World_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'worldmusicawards.com',
    keywords: ['world music award'],
  },
  {
    key: 'global_awards',
    name: 'Global Awards',
    wikiTitle: 'Global_Awards',
    wikiSite: 'en',
    officialDomain: 'global.com',
    keywords: ['global award'],
  },
  {
    key: 'ifpi',
    name: 'IFPI Global Recording Awards',
    wikiTitle: 'International_Federation_of_the_Phonographic_Industry',
    wikiSite: 'en',
    officialDomain: 'ifpi.org',
    keywords: ['ifpi'],
  },
  {
    key: 'guinness',
    name: 'Guinness World Records',
    wikiTitle: 'Guinness_World_Records',
    wikiSite: 'en',
    officialDomain: 'guinnessworldrecords.com',
    keywords: ['guinness'],
  },
  {
    key: 'ivor_novello',
    name: 'Ivor Novello Awards',
    wikiTitle: 'Ivor_Novello_Awards',
    wikiSite: 'en',
    officialDomain: 'ivorsacademy.com',
    keywords: ['ivor novello'],
  },
  {
    key: 'ascap',
    name: 'ASCAP Music Awards',
    wikiTitle: 'American_Society_of_Composers,_Authors_and_Publishers',
    wikiSite: 'en',
    officialDomain: 'ascap.com',
    keywords: ['ascap'],
  },
  {
    key: 'bmi',
    name: 'BMI Music Awards',
    wikiTitle: 'Broadcast_Music,_Inc.',
    wikiSite: 'en',
    officialDomain: 'bmi.com',
    keywords: ['bmi pop', 'bmi music', 'bmi r&b', 'bmi london', 'bmi latin', 'bmi award'],
  },
  {
    key: 'radio_disney',
    name: 'Radio Disney Music Awards',
    wikiTitle: 'Radio_Disney_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'disney.com',
    keywords: ['radio disney'],
  },
  {
    key: 'mtv_africa',
    name: 'MTV Africa Music Awards',
    wikiTitle: 'MTV_Africa_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'mtvbase.com',
    keywords: ['mtv africa'],
  },
  {
    key: 'headies',
    name: 'The Headies',
    wikiTitle: 'The_Headies',
    wikiSite: 'en',
    officialDomain: 'theheadies.com',
    keywords: ['headies'],
  },
  {
    key: 'swiss_music',
    name: 'Swiss Music Awards',
    wikiTitle: 'Swiss_Music_Awards',
    wikiSite: 'en',
    officialDomain: 'swissmusicawards.ch',
    keywords: ['swiss music'],
  },
  {
    key: 'edison',
    name: 'Edison Award',
    wikiTitle: 'Edison_Award',
    wikiSite: 'en',
    officialDomain: 'edisons.nl',
    keywords: ['edison award', 'edison pop'],
  },
];

export function detectAwardCeremony(rawText: string): {
  ceremonyKey: string;
  ceremonyName: string;
  wikiTitle?: string;
  wikiSite?: 'en' | 'pt' | 'es';
  officialDomain?: string;
} {
  const lower = (rawText || '').toLowerCase().trim();
  for (const def of CEREMONY_DEFINITIONS) {
    if (def.keywords.some((kw) => lower.includes(kw))) {
      return {
        ceremonyKey: def.key,
        ceremonyName: def.name,
        wikiTitle: def.wikiTitle,
        wikiSite: def.wikiSite || 'en',
        officialDomain: def.officialDomain,
      };
    }
  }
  return {
    ceremonyKey: lower || 'award',
    ceremonyName: rawText.trim() || 'Premiação Musical',
  };
}

/**
 * URL oficial de fallback (favicon HD do domínio oficial da cerimônia) caso a logo do Commons/Wikidata falhe.
 */
export function getAwardFallbackLogoUrl(ceremonyOrName: string): string | null {
  const detected = detectAwardCeremony(ceremonyOrName);
  if (detected.officialDomain) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
      detected.officialDomain
    )}&sz=128`;
  }
  return null;
}

function isUsableRasterImageUrl(url: string): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  // Evita SVGs puros (expo-image no Android falha em alguns SVGs externos sem rasterização)
  if (/\.svg(\?.*)?$/i.test(url) && !/\.svg\.png/i.test(url)) return false;
  if (/\.ogv|\.webm|\.pdf|\.djvu|\.tiff?$/i.test(url)) return false;
  return true;
}

async function resolveCommonsThumbUrl(fileName: string): Promise<string | null> {
  const cleanName = fileName.replace(/^File:/i, '').trim();
  if (!cleanName) return null;
  try {
    const res = await fetchWikiWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        `File:${cleanName}`
      )}&prop=imageinfo&iiprop=url&iiurlwidth=240&format=json&origin=*`,
      5500
    );
    if (!res || !res.ok) return null;
    const json = await res.json();
    const pages = json?.query?.pages || {};
    const firstPage: any = Object.values(pages)[0];
    const info = firstPage?.imageinfo?.[0];
    if (info?.thumburl && isUsableRasterImageUrl(String(info.thumburl))) {
      return String(info.thumburl);
    }
    if (info?.url && isUsableRasterImageUrl(String(info.url))) {
      return String(info.url);
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchAwardLogoFromWikiTitle(
  wikiTitle: string,
  wikiSite: 'en' | 'pt' | 'es' = 'en'
): Promise<string | null> {
  try {
    const [wdRes, sumRes] = await Promise.all([
      fetchWikiWithTimeout(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&sites=${wikiSite}wiki&titles=${encodeURIComponent(
          wikiTitle
        )}&props=claims&format=json&origin=*`,
        5500
      ),
      fetchWikiWithTimeout(
        `https://${wikiSite}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
        5500
      ),
    ]);

    if (wdRes && wdRes.ok) {
      const wdJson = await wdRes.json();
      const entity: any = Object.values(wdJson?.entities || {})[0];
      const p154 = entity?.claims?.P154?.[0]?.mainsnak?.datavalue?.value;
      if (typeof p154 === 'string' && p154.trim()) {
        const logoUrl = await resolveCommonsThumbUrl(p154);
        if (logoUrl) return logoUrl;
      }
      const p18 = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (typeof p18 === 'string' && p18.trim()) {
        const imgUrl = await resolveCommonsThumbUrl(p18);
        if (imgUrl) return imgUrl;
      }
    }

    if (sumRes && sumRes.ok) {
      const sumJson = await sumRes.json();
      const src = sumJson?.thumbnail?.source ? String(sumJson.thumbnail.source) : '';
      if (isUsableRasterImageUrl(src)) {
        return src;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function searchCommonsLogoByCeremonyName(ceremonyName: string): Promise<string | null> {
  try {
    const clean = ceremonyName.replace(/[()]/g, '').trim();
    if (!clean) return null;
    const res = await fetchWikiWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(
        `"${clean}" logo`
      )}&srlimit=3&format=json&origin=*`,
      5500
    );
    if (!res || !res.ok) return null;
    const json = await res.json();
    const hits: any[] = Array.isArray(json?.query?.search) ? json.query.search : [];
    for (const hit of hits) {
      const title = String(hit?.title || '');
      if (!title) continue;
      const thumb = await resolveCommonsThumbUrl(title);
      if (thumb) return thumb;
    }
  } catch {
    // ignore
  }
  return null;
}

export function getCachedAwardLogo(ceremonyOrName: string): string | null | undefined {
  const detected = detectAwardCeremony(ceremonyOrName);
  if (!awardLogoCache.has(detected.ceremonyKey)) return undefined;
  return awardLogoCache.get(detected.ceremonyKey) ?? null;
}

export async function resolveOfficialAwardLogo(ceremonyOrName: string): Promise<string | null> {
  const detected = detectAwardCeremony(ceremonyOrName);
  const key = detected.ceremonyKey;
  if (!key) return null;

  if (awardLogoCache.has(key)) {
    return awardLogoCache.get(key) ?? null;
  }

  const existing = inflightAwardLogo.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<string | null> => {
    try {
      // Camada 1: Wikipedia/Wikidata mapeado oficialmente
      if (detected.wikiTitle) {
        const url = await fetchAwardLogoFromWikiTitle(
          detected.wikiTitle,
          detected.wikiSite || 'en'
        );
        if (url) {
          awardLogoCache.set(key, url);
          return url;
        }
      }

      // Camada 2: Busca dinâmica no Wikidata (EN e PT) pelo nome da premiação
      for (const lang of ['en', 'pt'] as const) {
        const searchRes = await fetch(
          `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
            detected.ceremonyName
          )}&language=${lang}&limit=3&format=json&origin=*`,
          { headers: WIKI_HEADERS }
        );
        if (!searchRes.ok) continue;
        const searchJson = await searchRes.json();
        const items: any[] = Array.isArray(searchJson?.search) ? searchJson.search : [];
        for (const item of items) {
          if (!item?.id) continue;
          const entRes = await fetch(
            `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
              item.id
            )}&props=claims&format=json&origin=*`,
            { headers: WIKI_HEADERS }
          );
          if (!entRes.ok) continue;
          const entJson = await entRes.json();
          const entity = entJson?.entities?.[item.id];
          const p154 = entity?.claims?.P154?.[0]?.mainsnak?.datavalue?.value;
          const p18 = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
          const file = p154 || p18;
          if (typeof file === 'string' && file.trim()) {
            const url = await resolveCommonsThumbUrl(file);
            if (url) {
              awardLogoCache.set(key, url);
              return url;
            }
          }
          // Tenta também o site oficial (P856) no Wikidata para obter o ícone oficial do site!
          const officialSite = entity?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
          if (typeof officialSite === 'string' && /^https?:\/\//i.test(officialSite)) {
            try {
              const host = new URL(officialSite).hostname.replace(/^www\./, '');
              if (host) {
                const fav = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
                  host
                )}&sz=128`;
                awardLogoCache.set(key, fav);
                return fav;
              }
            } catch {
              // ignore
            }
          }
        }
      }

      // Camada 3: Busca direta de logo no Wikimedia Commons
      const commonsLogo = await searchCommonsLogoByCeremonyName(detected.ceremonyName);
      if (commonsLogo) {
        awardLogoCache.set(key, commonsLogo);
        return commonsLogo;
      }

      // Camada 4: Fallback pelo domínio oficial da cerimônia (favicon HD 128px)
      const fallback = getAwardFallbackLogoUrl(ceremonyOrName);
      if (fallback) {
        awardLogoCache.set(key, fallback);
        return fallback;
      }

      awardLogoCache.set(key, null);
      return null;
    } catch {
      const fallback = getAwardFallbackLogoUrl(ceremonyOrName);
      awardLogoCache.set(key, fallback);
      return fallback;
    } finally {
      inflightAwardLogo.delete(key);
    }
  })();

  inflightAwardLogo.set(key, promise);
  return promise;
}

async function resolveArtistWikidataQid(artistName: string): Promise<string | null> {
  const clean = artistName.trim();
  if (!clean) return null;

  try {
    const res = await fetch(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
        clean
      )}&language=en&limit=5&format=json&origin=*`,
      { headers: WIKI_HEADERS }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const candidates: any[] = Array.isArray(json?.search) ? json.search : [];
    if (candidates.length === 0) return null;

    const musicCandidate =
      candidates.find((c) =>
        /singer|musician|rapper|band|group|artist|songwriter|vocalist|producer|duo|cantor|banda/i.test(
          String(c?.description || '')
        )
      ) || candidates[0];

    return musicCandidate?.id ? String(musicCandidate.id) : null;
  } catch {
    return null;
  }
}

interface RawWikidataAwardClaim {
  awardQid: string;
  isWinner: boolean;
  year: string;
  workQid?: string;
}

function extractAwardClaimsFromEntity(
  entity: any,
  defaultWorkQid?: string
): RawWikidataAwardClaim[] {
  if (!entity?.claims) return [];
  const results: RawWikidataAwardClaim[] = [];

  const processProp = (propList: any[] | undefined, isWinner: boolean) => {
    if (!Array.isArray(propList)) return;
    for (const statement of propList) {
      const awardQid = statement?.mainsnak?.datavalue?.value?.id;
      if (!awardQid) continue;

      const timeRaw =
        statement?.qualifiers?.P585?.[0]?.datavalue?.value?.time ||
        statement?.qualifiers?.P580?.[0]?.datavalue?.value?.time ||
        '';
      const yearMatch = String(timeRaw).match(/([12]\d{3})/);
      const year = yearMatch ? yearMatch[1] : '';

      const workQid =
        statement?.qualifiers?.P1686?.[0]?.datavalue?.value?.id || defaultWorkQid;

      results.push({
        awardQid: String(awardQid),
        isWinner,
        year,
        workQid: workQid ? String(workQid) : undefined,
      });
    }
  };

  // P166 = award received (Vencedor)
  processProp(entity.claims.P166, true);
  // P1411 = nominated for (Indicado)
  processProp(entity.claims.P1411, false);

  return results;
}

async function fetchWikidataLabelsBatch(qids: string[]): Promise<Map<string, string>> {
  const labelMap = new Map<string, string>();
  const unique = Array.from(new Set(qids.filter(Boolean)));
  const BATCH = 48;

  for (let i = 0; i < unique.length; i += BATCH) {
    const slice = unique.slice(i, i + BATCH);
    try {
      const lblRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          slice.join('|')
        )}&props=labels&languages=pt|pt-br|en|es&format=json&origin=*`,
        { headers: WIKI_HEADERS }
      );
      if (!lblRes.ok) continue;
      const lblJson = await lblRes.json();
      const entities = lblJson?.entities || {};
      for (const id of slice) {
        const labels = entities?.[id]?.labels;
        const label =
          labels?.pt?.value ||
          labels?.['pt-br']?.value ||
          labels?.en?.value ||
          labels?.es?.value ||
          '';
        if (label) {
          labelMap.set(id, String(label));
        }
      }
    } catch {
      // ignore batch error
    }
  }
  return labelMap;
}

/**
 * Busca todas as premiações e indicações oficiais do artista diretamente na API do Wikidata
 * (propriedades P166 = prêmio recebido e P1411 = indicado a, incluindo obras notáveis P800).
 */
export async function fetchArtistAwardsFromWikidata(
  artistName: string,
  knownWikidataId?: string
): Promise<ArtistAwardRecord[]> {
  const cacheKey = (knownWikidataId || artistName).toLowerCase().trim();
  if (!cacheKey) return [];
  if (artistAwardsCache.has(cacheKey)) {
    return artistAwardsCache.get(cacheKey)!;
  }

  try {
    const qid = knownWikidataId || (await resolveArtistWikidataQid(artistName));
    if (!qid) return [];

    const entityRes = await fetch(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
        qid
      )}&props=claims&format=json&origin=*`,
      { headers: WIKI_HEADERS }
    );
    if (!entityRes.ok) return [];
    const entityJson = await entityRes.json();
    const artistEntity = entityJson?.entities?.[qid];
    if (!artistEntity) return [];

    const rawClaims = extractAwardClaimsFromEntity(artistEntity);

    // Também inspeciona obras notáveis (P800) do artista
    const notableWorkQids: string[] = Array.isArray(artistEntity?.claims?.P800)
      ? artistEntity.claims.P800
          .map((s: any) => s?.mainsnak?.datavalue?.value?.id)
          .filter(Boolean)
          .slice(0, 15)
      : [];

    if (notableWorkQids.length > 0) {
      const worksRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          notableWorkQids.join('|')
        )}&props=claims|labels&languages=pt|en&format=json&origin=*`,
        { headers: WIKI_HEADERS }
      );
      if (worksRes.ok) {
        const worksJson = await worksRes.json();
        const workEntities = worksJson?.entities || {};
        for (const wQid of notableWorkQids) {
          const wEnt = workEntities[wQid];
          if (wEnt) {
            rawClaims.push(...extractAwardClaimsFromEntity(wEnt, wQid));
          }
        }
      }
    }

    if (rawClaims.length === 0) {
      artistAwardsCache.set(cacheKey, []);
      return [];
    }

    const labelMap = await fetchWikidataLabelsBatch(
      rawClaims.flatMap((c) => [c.awardQid, c.workQid || ''])
    );

    const seenKeys = new Set<string>();
    const awards: ArtistAwardRecord[] = [];

    for (const claim of rawClaims) {
      const fullAwardLabel = labelMap.get(claim.awardQid);
      if (!fullAwardLabel) continue;

      const detected = detectAwardCeremony(fullAwardLabel);
      const workTitle = claim.workQid ? labelMap.get(claim.workQid) : undefined;
      const dedupeKey = `${fullAwardLabel.toLowerCase()}::${claim.year}::${claim.isWinner ? 'W' : 'N'}::${
        workTitle || ''
      }`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      awards.push({
        id: `wd-${claim.awardQid}-${claim.year || '0'}-${claim.isWinner ? 'w' : 'n'}-${awards.length}`,
        ceremony: (
          ['grammy', 'vma', 'billboard', 'oscar', 'brit'].includes(detected.ceremonyKey)
            ? detected.ceremonyKey
            : 'grammy'
        ) as ArtistAwardRecord['ceremony'],
        ceremonyName: detected.ceremonyName,
        awardName: detected.ceremonyName,
        category: cleanCategoryFromCeremony(fullAwardLabel, detected.ceremonyName),
        year: claim.year,
        isWinner: claim.isWinner,
        result: claim.isWinner ? 'winner' : 'nominee',
        albumTitle: workTitle,
      });
    }

    awards.sort((a, b) => {
      const yearDiff = Number(b.year || 0) - Number(a.year || 0);
      if (yearDiff !== 0) return yearDiff;
      if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
      return a.category.localeCompare(b.category);
    });

    artistAwardsCache.set(cacheKey, awards);
    return awards;
  } catch {
    return [];
  }
}

function cleanCategoryFromCeremony(rawCategory: string, ceremonyName: string): string {
  const trimmed = (rawCategory || '').trim();
  if (!trimmed) return ceremonyName;
  const cleaned = trimmed
    .replace(/^(latin\s+)?grammy\s+award\s+for\s+/i, '')
    .replace(/^pr[eê]mio\s+grammy(\s+latino)?\s+(de|para)\s+/i, '')
    .replace(/^brit\s+award\s+for\s+/i, '')
    .replace(/^mtv\s+(video|europe)\s+music\s+award\s+for\s+/i, '')
    .replace(/^billboard\s+(latin\s+)?music\s+award\s+for\s+/i, '')
    .replace(/^american\s+music\s+award\s+for\s+/i, '')
    .replace(/^academy\s+award\s+for\s+/i, '')
    .replace(/^golden\s+globe\s+award\s+for\s+/i, '')
    .trim();
  return cleaned || trimmed;
}

function splitTopLevel(str: string, sep: string): string[] {
  const parts: string[] = [];
  let sq = 0;
  let cu = 0;
  let last = 0;
  for (let i = 0; i < str.length; i++) {
    const two = str.slice(i, i + 2);
    if (two === '[[') {
      sq += 1;
      i += 1;
      continue;
    }
    if (two === ']]') {
      sq = Math.max(0, sq - 1);
      i += 1;
      continue;
    }
    if (two === '{{') {
      cu += 1;
      i += 1;
      continue;
    }
    if (two === '}}') {
      cu = Math.max(0, cu - 1);
      i += 1;
      continue;
    }
    if (sq === 0 && cu === 0 && str.startsWith(sep, i)) {
      parts.push(str.slice(last, i));
      i += sep.length - 1;
      last = i + 1;
    }
  }
  parts.push(str.slice(last));
  return parts;
}

function splitWikiCellAttr(cell: string): { attrs: string; content: string } {
  const parts = splitTopLevel(cell, '|');
  if (parts.length >= 2 && /[a-z-]+\s*=/i.test(parts[0]) && !/\[\[|\{\{/.test(parts[0])) {
    return { attrs: parts[0], content: parts.slice(1).join('|') };
  }
  return { attrs: '', content: cell };
}

function getWikiAttrSpan(attrs: string, name: 'rowspan' | 'colspan'): number {
  const m = attrs.match(new RegExp(`${name}\\s*=\\s*["']?(\\d+)`, 'i'));
  return m ? Math.max(1, Number(m[1])) : 1;
}

function cleanWikiText(input: string): string {
  let s = input
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '');
  for (let k = 0; k < 6; k++) {
    const next = s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1');
    if (next === s) break;
    s = next;
  }
  for (let k = 0; k < 8; k++) {
    const next = s.replace(/\{\{([^{}]*)\}\}/g, (_m, inner) => {
      const parts = String(inner).split('|').map((p) => p.trim());
      const name = (parts[0] || '').toLowerCase();
      const positional = parts.slice(1).filter((p) => !/^[a-z0-9_-]+\s*=/i.test(p));
      if (/^(efn|refn|ref|citation needed|cn|sfn|r|note|notetag)\b/.test(name)) return '';
      if (name === 'sortname') return [positional[0], positional[1]].filter(Boolean).join(' ');
      if (name === 'sort') return positional[1] || positional[0] || '';
      if (name === 'lang') return positional[1] || '';
      if (name === 'abbr') return positional[0] || '';
      return positional.length > 0 ? positional[positional.length - 1] : '';
    });
    if (next === s) break;
    s = next;
  }
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/'{2,}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;|&mdash;/g, '–')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/^["“”]+|["“”]+$/g, '')
    .trim();
}

function detectWikiAwardResult(raw: string): 'winner' | 'nominee' | null {
  if (
    /\{\{\s*(won|win|winner|award|awarded|honoree|venceu|vencedor|vencedora|ganhou|ganador|ganadora)\b/i.test(
      raw
    )
  ) {
    return 'winner';
  }
  if (
    /\{\{\s*(nom|nominated|nominee|pending|shortlisted|longlisted|runner-up|lost|indicad[oa]|indica[çc][ãa]o|nominad[oa]|finalist)\b/i.test(
      raw
    )
  ) {
    return 'nominee';
  }
  const t = cleanWikiText(raw).toLowerCase();
  if (/^(won|winner|awarded|honoree|venceu|vencedor|vencedora|ganhou|ganador|ganadora)$/.test(t)) {
    return 'winner';
  }
  if (
    /^(nominated|nominee|indicad[oa]|nominad[oa]|shortlisted|longlisted|pending|runner-up|finalist|2nd place|3rd place)$/.test(
      t
    )
  ) {
    return 'nominee';
  }
  return null;
}

function normAwardTitle(s: string): string {
  const raw = (s || '').trim();
  if (!raw) return '';
  const stripped = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return stripped || raw.toLowerCase();
}

export function getCanonicalAwardKey(
  award: {
    ceremonyName?: string;
    awardName?: string;
    category?: string;
    year?: string;
    albumTitle?: string;
  },
  includeWork = false
): string {
  const detected = detectAwardCeremony(
    award.ceremonyName || award.awardName || award.category || ''
  );
  const normCat = normAwardTitle(award.category || '');
  const year = String(award.year || '').trim();
  if (!includeWork) {
    return `${detected.ceremonyKey}::${normCat}::${year}`;
  }
  const normWork = award.albumTitle ? normAwardTitle(award.albumTitle) : '';
  return `${detected.ceremonyKey}::${normCat}::${year}::${normWork}`;
}

function mergeLanguageWikiAwards(
  enList: ArtistAwardRecord[],
  ptList: ArtistAwardRecord[],
  esList: ArtistAwardRecord[]
): ArtistAwardRecord[] {
  const lists = [
    { lang: 'en', items: enList },
    { lang: 'pt', items: ptList },
    { lang: 'es', items: esList },
  ].sort((a, b) => b.items.length - a.items.length);

  const primary = lists[0];
  if (!primary || primary.items.length === 0) return [];

  const merged: ArtistAwardRecord[] = [...primary.items];
  const coveredCeremonyYear = new Set<string>();

  for (const aw of primary.items) {
    const det = detectAwardCeremony(aw.ceremonyName || aw.awardName || aw.category);
    coveredCeremonyYear.add(`${det.ceremonyKey}::${aw.year || ''}`);
  }

  for (const secondary of lists.slice(1)) {
    for (const aw of secondary.items) {
      const det = detectAwardCeremony(aw.ceremonyName || aw.awardName || aw.category);
      const cyKey = `${det.ceremonyKey}::${aw.year || ''}`;
      if (!coveredCeremonyYear.has(cyKey)) {
        merged.push(aw);
      }
    }
  }

  return merged;
}

function stripAlbumEditionSuffix(title: string): string {
  return title
    .replace(/\s*\([^)]*(deluxe|edition|version|remaster|anniversary|expanded|bonus|live|explicit|clean|complete|special|collector|soundtrack|ep|lp)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s*[-–:]\s*(deluxe|expanded|remastered|special|collector'?s?|anniversary|super deluxe|complete|bonus track).*$/i, '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim();
}

function matchesTargetAlbum(workText: string, targets: string[]): boolean {
  const nw = normAwardTitle(workText);
  if (!nw) return false;
  const nwNoThe = nw.replace(/^the\s+/, '');

  for (const rawTarget of targets) {
    if (!rawTarget) continue;
    const tNoThe = rawTarget.replace(/^the\s+/, '');
    if (nw === rawTarget || nwNoThe === tNoThe) return true;

    // Permite match com subtítulo/colaboração na célula da Wikipedia (ex: "Midnights (3am Edition)")
    if (tNoThe.length >= 4) {
      const escaped = tNoThe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundaryRe = new RegExp(`(^|\\s)${escaped}(\\s|$)`);
      if (boundaryRe.test(nw) || boundaryRe.test(nwNoThe)) return true;
    }
  }
  return false;
}

const GENERIC_AWARD_HEADING =
  /^(awards?( and nominations)?|accolades|other awards|miscellaneous( awards)?|music awards|industry awards|major awards|notes|references|see also|external links|honou?rs|pr[eê]mios( e indica[cç][oõ]es)?|outros pr[eê]mios|premios( y nominaciones)?|reconocimientos)$/i;

interface MappedAwardColumns {
  year: number;
  ceremony: number;
  work: number;
  category: number;
  result: number;
  award: number;
  isMagazineRankingTable: boolean;
}

function mapWikiAwardColumns(headers: string[]): MappedAwardColumns {
  const idx: MappedAwardColumns = {
    year: -1,
    ceremony: -1,
    work: -1,
    category: -1,
    result: -1,
    award: -1,
    isMagazineRankingTable: false,
  };
  let hasPublication = false;
  let hasRank = false;

  headers.forEach((h, i) => {
    const t = h.toLowerCase();
    if (/publication|critic|magazine|website|revista|publica/.test(t)) hasPublication = true;
    if (/\brank\b|position|posici[oó]n|posi[cç][aã]o|\blist\b/.test(t)) hasRank = true;

    if (idx.result < 0 && /result|outcome|resultado/.test(t)) idx.result = i;
    else if (idx.category < 0 && /categor/.test(t)) idx.category = i;
    else if (idx.year < 0 && /\byear\b|\bano\b|\baño\b|^date|^data/.test(t)) idx.year = i;
    else if (
      idx.work < 0 &&
      /nominee|recipient|work|nominated|title|obra|indicad|trabalho|for$|nominad/.test(t)
    ) {
      idx.work = i;
    } else if (
      idx.ceremony < 0 &&
      /organi[sz]ation|ceremony|association|event|cerim|organiza|institui|premia[cç]|gala/.test(t)
    ) {
      idx.ceremony = i;
    } else if (idx.award < 0 && /award|prize|pr[eê]mio|premio/.test(t)) {
      idx.award = i;
    }
  });

  if (idx.category < 0 && idx.award >= 0) {
    idx.category = idx.award;
  } else if (idx.ceremony < 0 && idx.award >= 0) {
    idx.ceremony = idx.award;
  }

  idx.isMagazineRankingTable = hasPublication && hasRank && idx.result < 0;
  return idx;
}

function parseWikiAwardTables(
  wikitext: string,
  options: {
    albumTitle: string;
    altAlbumTitles?: string[];
    requireWorkMatch: boolean;
    filterExplicitWorkMismatch?: boolean;
    fallbackYear?: string;
  }
): ArtistAwardRecord[] {
  const targets = Array.from(
    new Set(
      [options.albumTitle, ...(options.altAlbumTitles || [])]
        .map((t) => normAwardTitle(t))
        .filter(Boolean)
    )
  );
  const results: ArtistAwardRecord[] = [];
  const lines = wikitext.split('\n');

  let heading = '';
  let depth = 0;
  let headers: string[] | null = null;
  let cols: MappedAwardColumns | null = null;
  let pending: ({ raw: string; left: number } | null)[] = [];
  let rowCells: { text: string; header: boolean }[] = [];
  let rowAllHeader = true;
  let tableHeading = '';

  const flushRow = () => {
    if (rowCells.length === 0) return;
    const cells = rowCells;
    const allHeader = rowAllHeader;
    rowCells = [];
    rowAllHeader = true;

    if (!headers && allHeader) {
      headers = cells.map((c) => cleanWikiText(splitWikiCellAttr(c.text).content));
      cols = mapWikiAwardColumns(headers);
      pending = new Array(headers.length).fill(null);
      return;
    }
    if (!headers || !cols || cols.isMagazineRankingTable) return;

    const n = headers.length;
    const values: (string | null)[] = new Array(n).fill(null);
    let ci = 0;
    for (let col = 0; col < n; col++) {
      const p = pending[col];
      if (p && p.left > 0) {
        values[col] = p.raw;
        p.left -= 1;
        continue;
      }
      const cell = cells[ci++];
      if (!cell) break;
      const { attrs, content } = splitWikiCellAttr(cell.text);
      const rs = getWikiAttrSpan(attrs, 'rowspan');
      const cs = getWikiAttrSpan(attrs, 'colspan');
      for (let k = 0; k < cs && col + k < n; k++) {
        values[col + k] = content;
        pending[col + k] = rs > 1 ? { raw: content, left: rs - 1 } : null;
      }
      col += cs - 1;
    }

    let result: 'winner' | 'nominee' | null =
      cols.result >= 0 && values[cols.result] ? detectWikiAwardResult(values[cols.result]!) : null;
    if (!result) {
      for (const v of values) {
        if (v) {
          result = detectWikiAwardResult(v);
          if (result) break;
        }
      }
    }
    if (!result) return;

    const work = cols.work >= 0 && values[cols.work] ? cleanWikiText(values[cols.work]!) : '';
    const isGenericAlbumRef =
      /^(n\/a|—|-|album|the album|o [aá]lbum|el [aá]lbum|this album|este [aá]lbum|itself)$/i.test(
        work
      );
    if (options.requireWorkMatch) {
      if (!matchesTargetAlbum(work, targets)) return;
    } else if (options.filterExplicitWorkMismatch && cols.work >= 0 && work && !isGenericAlbumRef) {
      if (!matchesTargetAlbum(work, targets)) return;
    }

    const rawCategory =
      cols.category >= 0 && values[cols.category] ? cleanWikiText(values[cols.category]!) : '';
    const yearText = cols.year >= 0 && values[cols.year] ? cleanWikiText(values[cols.year]!) : '';
    let yearMatch = yearText.match(/(19\d{2}|20\d{2})/);
    if (!yearMatch) {
      // Procura ano em qualquer célula (ex: "66th Annual Grammy Awards (2024)")
      for (const v of values) {
        if (!v) continue;
        const m = cleanWikiText(v).match(/\b(19\d{2}|20\d{2})\b/);
        if (m) {
          yearMatch = m;
          break;
        }
      }
    }

    let ceremony =
      cols.ceremony >= 0 && values[cols.ceremony] ? cleanWikiText(values[cols.ceremony]!) : '';
    if (!ceremony) {
      ceremony = GENERIC_AWARD_HEADING.test(tableHeading) ? '' : tableHeading;
    }
    ceremony = ceremony
      .replace(/^\d{1,3}(st|nd|rd|th|ª|º)?\s+(annual\s+)?/i, '')
      .replace(/^\d{4}\s+/, '')
      .replace(/\s*\(\d{4}\)$/, '')
      .replace(/\s+[A-Z]$/, '')
      .trim();

    if (!rawCategory && !ceremony) return;

    const detected = detectAwardCeremony(ceremony || rawCategory);
    const displayCeremony = ceremony ? detected.ceremonyName || ceremony : detected.ceremonyName;
    // Se a cerimônia não foi reconhecida no dicionário, preserva o nome real da Wikipedia
    const finalCeremonyName = detected.wikiTitle ? detected.ceremonyName : ceremony || detected.ceremonyName;
    const finalCategory = cleanCategoryFromCeremony(rawCategory || finalCeremonyName, finalCeremonyName);
    const cKey = (
      ['grammy', 'vma', 'billboard', 'oscar', 'brit'].includes(detected.ceremonyKey)
        ? detected.ceremonyKey
        : 'grammy'
    ) as AlbumAward['ceremony'];

    results.push({
      id: `wiki-tbl-${detected.ceremonyKey}-${results.length}-${yearMatch?.[1] || '0'}`,
      ceremony: cKey,
      ceremonyName: finalCeremonyName || displayCeremony,
      awardName: finalCeremonyName || displayCeremony,
      category: finalCategory,
      year: yearMatch ? yearMatch[1] : options.fallbackYear || '',
      isWinner: result === 'winner',
      result,
      albumTitle: work && !/^(himself|herself|themselves|ele mesmo|ela mesma|eles mesmos|o próprio|a própria|n\/a|—|-)$/i.test(work)
        ? work
        : undefined,
    });
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.replace(/\r$/, '').trim();
    const h = depth === 0 ? trimmed.match(/^(={2,6})\s*(.*?)\s*\1\s*$/) : null;
    if (h) {
      heading = cleanWikiText(h[2]);
      continue;
    }
    if (trimmed.startsWith('{|')) {
      depth += 1;
      if (depth === 1) {
        headers = null;
        cols = null;
        pending = [];
        rowCells = [];
        rowAllHeader = true;
        tableHeading = heading;
      }
      continue;
    }
    if (depth === 0) continue;
    if (trimmed.startsWith('|}')) {
      if (depth === 1) flushRow();
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth > 1) continue;
    if (trimmed.startsWith('|+')) continue;
    if (trimmed.startsWith('|-')) {
      flushRow();
      continue;
    }
    if (trimmed.startsWith('!')) {
      const parts = splitTopLevel(trimmed.slice(1), '!!').flatMap((p) => splitTopLevel(p, '||'));
      for (const p of parts) {
        const pt = p.trim();
        // Em tabelas da Wikipedia, "! scope='row' | ..." é célula de DADOS, não linha de cabeçalho!
        const isRowHeaderData = /scope\s*=\s*["']?row\b/i.test(pt);
        if (isRowHeaderData) rowAllHeader = false;
        rowCells.push({ text: pt, header: !isRowHeaderData });
      }
      continue;
    }
    if (trimmed.startsWith('|')) {
      rowAllHeader = false;
      const parts = splitTopLevel(trimmed.slice(1), '||');
      for (const p of parts) rowCells.push({ text: p.trim(), header: false });
      continue;
    }
    if (rowCells.length > 0 && trimmed) {
      rowCells[rowCells.length - 1].text += ` ${trimmed}`;
    }
  }
  flushRow();

  return results;
}

async function searchWikipediaPageTitle(
  lang: 'en' | 'pt' | 'es',
  query: string,
  predicate: (title: string, snippet: string) => boolean
): Promise<string | null> {
  try {
    const res = await fetchWikiWithTimeout(
      `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&srlimit=8&format=json&origin=*`,
      6500
    );
    if (!res || !res.ok) return null;
    const json = await res.json();
    const hits: { title: string; snippet: string }[] = (json?.query?.search || []).map((h: any) => ({
      title: String(h.title || ''),
      snippet: String(h.snippet || '').replace(/<[^>]+>/g, ''),
    }));
    const match = hits.find((h) => predicate(h.title, h.snippet));
    return match ? match.title : null;
  } catch {
    return null;
  }
}

async function fetchWikipediaWikitext(lang: 'en' | 'pt' | 'es', title: string): Promise<string> {
  try {
    const res = await fetchWikiWithTimeout(
      `https://${lang}.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(
        title
      )}&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*`,
      7500
    );
    if (!res || !res.ok) return '';
    const json = await res.json();
    return String(json?.parse?.wikitext || '');
  } catch {
    return '';
  }
}

function isMatchingAlbumPageTitle(
  pageTitle: string,
  snippet: string,
  normAlbum: string,
  normArtist: string
): boolean {
  const nt = normAwardTitle(pageTitle);
  const ntNoThe = nt.replace(/^the\s+/, '');
  const naNoThe = normAlbum.replace(/^the\s+/, '');

  const titleMatches =
    nt === normAlbum ||
    ntNoThe === naNoThe ||
    nt.startsWith(normAlbum) ||
    ntNoThe.startsWith(naNoThe);

  if (!titleMatches) return false;

  // Confirma que é página de álbum ou menciona o artista (evita pegar filme/livro homônimo)
  const combined = `${pageTitle} ${snippet}`.toLowerCase();
  const isMusicPage =
    /album|álbum|disco|extended play|\bep\b|mixtape|studio|soundtrack|trilha sonora/i.test(combined);
  const mentionsArtist = normArtist ? normAwardTitle(combined).includes(normArtist) : true;
  return isMusicPage || mentionsArtist;
}

async function fetchAlbumAwardsFromWikipediaTables(
  albumTitle: string,
  rawOriginalTitle: string,
  artistName?: string,
  releaseYear?: string
): Promise<AlbumAward[]> {
  const cleanBase = stripAlbumEditionSuffix(albumTitle) || albumTitle.trim();
  const normAlbum = normAwardTitle(cleanBase);
  const normArtist = artistName ? normAwardTitle(artistName) : '';
  const altTitles = Array.from(new Set([rawOriginalTitle, albumTitle, cleanBase].filter(Boolean)));

  const [enAlbumAwards, ptAlbumAwards, esAlbumAwards] = await Promise.all([
    // 1. Artigo oficial do álbum na Wikipedia EN
    (async (): Promise<ArtistAwardRecord[]> => {
      const query = artistName ? `"${cleanBase}" ${artistName} album` : `"${cleanBase}" album`;
      const albTitle = await searchWikipediaPageTitle('en', query, (t, s) =>
        isMatchingAlbumPageTitle(t, s, normAlbum, normArtist)
      );
      if (!albTitle) return [];
      const wt = await fetchWikipediaWikitext('en', albTitle);
      return wt
        ? parseWikiAwardTables(wt, {
            albumTitle: cleanBase,
            altAlbumTitles: altTitles,
            requireWorkMatch: false,
            filterExplicitWorkMismatch: true,
            fallbackYear: releaseYear,
          })
        : [];
    })(),

    // 2. Artigo oficial do álbum na Wikipedia PT
    (async (): Promise<ArtistAwardRecord[]> => {
      const query = artistName ? `"${cleanBase}" ${artistName} álbum` : `"${cleanBase}" álbum`;
      const albTitle = await searchWikipediaPageTitle('pt', query, (t, s) =>
        isMatchingAlbumPageTitle(t, s, normAlbum, normArtist)
      );
      if (!albTitle) return [];
      const wt = await fetchWikipediaWikitext('pt', albTitle);
      return wt
        ? parseWikiAwardTables(wt, {
            albumTitle: cleanBase,
            altAlbumTitles: altTitles,
            requireWorkMatch: false,
            filterExplicitWorkMismatch: true,
            fallbackYear: releaseYear,
          })
        : [];
    })(),

    // 3. Artigo oficial do álbum na Wikipedia ES (álbuns latinos/espanhóis)
    (async (): Promise<ArtistAwardRecord[]> => {
      const query = artistName ? `"${cleanBase}" ${artistName} álbum` : `"${cleanBase}" álbum`;
      const albTitle = await searchWikipediaPageTitle('es', query, (t, s) =>
        isMatchingAlbumPageTitle(t, s, normAlbum, normArtist)
      );
      if (!albTitle) return [];
      const wt = await fetchWikipediaWikitext('es', albTitle);
      return wt
        ? parseWikiAwardTables(wt, {
            albumTitle: cleanBase,
            altAlbumTitles: altTitles,
            requireWorkMatch: false,
            filterExplicitWorkMismatch: true,
            fallbackYear: releaseYear,
          })
        : [];
    })(),
  ]);

  return mergeLanguageWikiAwards(enAlbumAwards, ptAlbumAwards, esAlbumAwards);
}

/**
 * Busca todas as premiações e indicações oficiais de um álbum específico combinando:
 * 1. Tabelas oficiais de prêmios na Wikipedia (página de prêmios do artista EN/PT + artigo do álbum EN/PT/ES)
 * 2. Entidade do álbum no Wikidata (propriedades P166 = vencedor e P1411 = indicado)
 * 3. Premiações do artista no Wikidata vinculadas ao álbum (P1686 / P800)
 */
export async function fetchAlbumAwardsFromApi(
  albumTitle: string,
  artistName?: string,
  releaseDate?: string
): Promise<AlbumAward[]> {
  const cleanTitle = (albumTitle || '').trim();
  if (!cleanTitle) return [];

  const cacheKey = `${cleanTitle.toLowerCase()}::${(artistName || '').toLowerCase().trim()}`;
  if (albumAwardsCache.has(cacheKey)) {
    return albumAwardsCache.get(cacheKey)!;
  }

  const existing = inflightAlbumAwards.get(cacheKey);
  if (existing) return existing;

  const promise = (async (): Promise<AlbumAward[]> => {
    const releaseYear = releaseDate ? String(releaseDate).slice(0, 4) : '';
    const collected: AlbumAward[] = [];
    const indexByKey = new Map<string, number>();

    const pushUnique = (aw: AlbumAward) => {
      const detected = detectAwardCeremony(aw.ceremonyName || aw.awardName || aw.category);
      const normCer = detected.ceremonyKey;
      const normCat = normAwardTitle(aw.category);
      const key = `${normCer}::${normCat}::${aw.year || ''}`;
      const existingIdx = indexByKey.get(key);
      if (existingIdx !== undefined) {
        // Se já existe como indicado e outra fonte confirma vencedor, atualiza para vencedor
        if (aw.isWinner && !collected[existingIdx].isWinner) {
          collected[existingIdx] = {
            ...collected[existingIdx],
            isWinner: true,
            result: 'winner',
          };
        }
        return;
      }
      indexByKey.set(key, collected.length);
      collected.push(aw);
    };

    try {
      const cleanBaseTitle = stripAlbumEditionSuffix(cleanTitle) || cleanTitle;

      const [wikiTableAwards, allArtistAwards, wikidataAlbumClaims] = await Promise.all([
        fetchAlbumAwardsFromWikipediaTables(cleanBaseTitle, cleanTitle, artistName, releaseYear),
        artistName ? fetchAllArtistAwardsFromApi(artistName) : Promise.resolve([]),
        (async (): Promise<AlbumAward[]> => {
          const out: AlbumAward[] = [];
          try {
            const wdSearchRes = await fetch(
              `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
                cleanBaseTitle
              )}&language=en&limit=8&format=json&origin=*`,
              { headers: WIKI_HEADERS }
            );
            if (!wdSearchRes.ok) return out;
            const wdSearchJson = await wdSearchRes.json();
            const candidates: any[] = Array.isArray(wdSearchJson?.search) ? wdSearchJson.search : [];
            const normArtist = (artistName || '').toLowerCase().trim();
            const albumCand = normArtist
              ? candidates.find((c) => {
                  const desc = String(c?.description || '').toLowerCase();
                  const isAlbumDesc = /album|extended play|ep|mixtape|soundtrack|disco|álbum/.test(desc);
                  return isAlbumDesc && desc.includes(normArtist);
                })
              : candidates.find((c) =>
                  /album|extended play|ep|mixtape|soundtrack|disco|álbum/i.test(
                    String(c?.description || '')
                  )
                );

            if (!albumCand?.id) return out;

            const entRes = await fetch(
              `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
                String(albumCand.id)
              )}&props=claims&format=json&origin=*`,
              { headers: WIKI_HEADERS }
            );
            if (!entRes.ok) return out;
            const entJson = await entRes.json();
            const albumEntity = entJson?.entities?.[String(albumCand.id)];
            const rawClaims = extractAwardClaimsFromEntity(albumEntity);
            if (rawClaims.length === 0) return out;

            const labelMap = await fetchWikidataLabelsBatch(rawClaims.map((c) => c.awardQid));

            for (const claim of rawClaims) {
              const fullLabel = labelMap.get(claim.awardQid) || '';
              if (!fullLabel) continue;
              const detected = detectAwardCeremony(fullLabel);
              const cKey = (
                ['grammy', 'vma', 'billboard', 'oscar', 'brit'].includes(detected.ceremonyKey)
                  ? detected.ceremonyKey
                  : 'grammy'
              ) as AlbumAward['ceremony'];

              out.push({
                id: `wd-alb-${claim.awardQid}-${claim.year || releaseYear || '0'}-${out.length}`,
                ceremony: cKey,
                ceremonyName: detected.ceremonyName,
                awardName: detected.ceremonyName,
                category: cleanCategoryFromCeremony(fullLabel, detected.ceremonyName),
                year: claim.year || releaseYear,
                isWinner: claim.isWinner,
                result: claim.isWinner ? 'winner' : 'nominee',
              });
            }
          } catch {
            // ignore
          }
          return out;
        })(),
      ]);

      // 1. Primeiro adiciona os prêmios/indicações deste álbum vindos da lista oficial do artista
      //    (garante sincronização exata com a tela do artista, sem vazar prêmios de outros álbuns ou de carreira)
      const targetNorms = [normAwardTitle(cleanBaseTitle), normAwardTitle(cleanTitle)].filter(Boolean);
      for (const aa of allArtistAwards) {
        const workMatch = aa.albumTitle ? matchesTargetAlbum(aa.albumTitle, targetNorms) : false;
        if (workMatch) {
          pushUnique({
            id: `art-alb-${aa.id}`,
            ceremony: aa.ceremony,
            ceremonyName: aa.ceremonyName,
            awardName: aa.awardName,
            category: aa.category,
            year: aa.year || releaseYear,
            isWinner: aa.isWinner,
            result: aa.result,
          });
        }
      }

      // 2. Complementa com prêmios específicos encontrados na página do próprio álbum (Wikipedia + Wikidata)
      //    sem duplicar cerimônias/anos já trazidos pela lista oficial do artista
      const artistAlbumCountBefore = collected.length;
      for (const aw of wikiTableAwards) pushUnique(aw);
      for (const aw of wikidataAlbumClaims) pushUnique(aw);

      // 3. Sincronização reversa: se a página do álbum descobriu prêmios extras que não estavam na lista do artista,
      //    registra para que a tela do artista também reflita 100% dessas indicações/vitórias
      if (artistName && collected.length > artistAlbumCountBefore) {
        const artistNormKey = artistName.trim().toLowerCase();
        const extraAwards: ArtistAwardRecord[] = collected
          .slice(artistAlbumCountBefore)
          .map((aw) => ({ ...aw, albumTitle: cleanBaseTitle }));
        const prevExtras = discoveredAlbumAwardsByArtist.get(artistNormKey) || [];
        const existingKeys = new Set(prevExtras.map((a) => getCanonicalAwardKey(a, true)));
        const mergedExtras = [...prevExtras];
        for (const ea of extraAwards) {
          const k = getCanonicalAwardKey(ea, true);
          if (!existingKeys.has(k)) {
            existingKeys.add(k);
            mergedExtras.push(ea);
          }
        }
        discoveredAlbumAwardsByArtist.set(artistNormKey, mergedExtras);

        // Atualiza o cache do artista em memória se já estiver populado
        for (const [ck, cachedList] of allArtistAwardsCache.entries()) {
          if (ck.startsWith(`${artistNormKey}::`)) {
            const cKeys = new Set(cachedList.map((a) => getCanonicalAwardKey(a, false)));
            let changed = false;
            const nextList = [...cachedList];
            for (const ea of extraAwards) {
              const k = getCanonicalAwardKey(ea, false);
              if (!cKeys.has(k)) {
                cKeys.add(k);
                nextList.push(ea);
                changed = true;
              }
            }
            if (changed) {
              nextList.sort((a, b) => {
                const yearDiff = Number(b.year || 0) - Number(a.year || 0);
                if (yearDiff !== 0) return yearDiff;
                if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
                return a.ceremonyName.localeCompare(b.ceremonyName);
              });
              allArtistAwardsCache.set(ck, nextList);
            }
          }
        }
      }

      collected.sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        return Number(b.year || 0) - Number(a.year || 0);
      });

      albumAwardsCache.set(cacheKey, collected);
      return collected;
    } catch {
      return collected;
    } finally {
      inflightAlbumAwards.delete(cacheKey);
    }
  })();

  inflightAlbumAwards.set(cacheKey, promise);
  return promise;
}

/**
 * Busca TODAS as premiações e indicações oficiais de um artista (independente de álbum,
 * cobrindo toda a carreira, álbuns, singles, videoclipes e categorias gerais do artista),
 * combinando Wikipedia (EN, PT, ES) + Wikidata (P166/P1411/P800).
 */
export async function fetchAllArtistAwardsFromApi(
  artistName: string,
  knownWikidataId?: string
): Promise<ArtistAwardRecord[]> {
  const cleanName = (artistName || '').trim();
  if (!cleanName) return [];

  const cacheKey = `${cleanName.toLowerCase()}::${knownWikidataId || ''}`;
  if (allArtistAwardsCache.has(cacheKey)) {
    return allArtistAwardsCache.get(cacheKey)!;
  }

  const existing = inflightAllArtistAwards.get(cacheKey);
  if (existing) return existing;

  const promise = (async (): Promise<ArtistAwardRecord[]> => {
    const normArtist = normAwardTitle(cleanName);
    const collected: ArtistAwardRecord[] = [];
    const indexByKey = new Map<string, number>();

    const pushUnique = (aw: ArtistAwardRecord) => {
      const detected = detectAwardCeremony(aw.ceremonyName || aw.awardName || aw.category);
      const normCat = normAwardTitle(aw.category);
      const normWork = aw.albumTitle ? normAwardTitle(aw.albumTitle) : '';
      const key = `${detected.ceremonyKey}::${normCat}::${aw.year || ''}::${normWork}`;
      const existingIdx = indexByKey.get(key);
      if (existingIdx !== undefined) {
        if (aw.isWinner && !collected[existingIdx].isWinner) {
          collected[existingIdx] = {
            ...collected[existingIdx],
            isWinner: true,
            result: 'winner',
          };
        }
        if (aw.albumTitle && !collected[existingIdx].albumTitle) {
          collected[existingIdx] = {
            ...collected[existingIdx],
            albumTitle: aw.albumTitle,
          };
        }
        return;
      }
      indexByKey.set(key, collected.length);
      collected.push({
        ...aw,
        id: `all-art-${collected.length}-${aw.id}`,
      });
    };

    try {
      const [enWikiAwards, ptWikiAwards, esWikiAwards, wdAwards] = await Promise.all([
        // 1. Wikipedia EN: página dedicada de prêmios do artista ou artigo principal
        (async (): Promise<ArtistAwardRecord[]> => {
          const listTitle = await searchWikipediaPageTitle(
            'en',
            `List of awards and nominations received by ${cleanName}`,
            (t) => /awards and nominations/i.test(t) && normAwardTitle(t).includes(normArtist)
          );
          const pageTitle =
            listTitle ||
            (await searchWikipediaPageTitle('en', `${cleanName} musician singer band`, (t, s) => {
              const nt = normAwardTitle(t);
              return (
                (nt === normArtist || nt.startsWith(normArtist)) &&
                /singer|musician|rapper|band|artist|songwriter|album|music/i.test(`${t} ${s}`)
              );
            }));
          if (!pageTitle) return [];
          const wt = await fetchWikipediaWikitext('en', pageTitle);
          return wt
            ? parseWikiAwardTables(wt, { albumTitle: '', requireWorkMatch: false })
            : [];
        })(),

        // 2. Wikipedia PT: página dedicada de prêmios do artista ou artigo principal
        (async (): Promise<ArtistAwardRecord[]> => {
          const listTitle = await searchWikipediaPageTitle(
            'pt',
            `Lista de prêmios e indicações recebidos por ${cleanName}`,
            (t) =>
              /pr[eê]mios e indica[cç][oõ]es/i.test(t) && normAwardTitle(t).includes(normArtist)
          );
          const pageTitle =
            listTitle ||
            (await searchWikipediaPageTitle('pt', `${cleanName} cantor banda artista`, (t, s) => {
              const nt = normAwardTitle(t);
              return (
                (nt === normArtist || nt.startsWith(normArtist)) &&
                /cantor|cantora|m[uú]sic|banda|rapper|artista|compositor|[aá]lbum/i.test(`${t} ${s}`)
              );
            }));
          if (!pageTitle) return [];
          const wt = await fetchWikipediaWikitext('pt', pageTitle);
          return wt
            ? parseWikiAwardTables(wt, { albumTitle: '', requireWorkMatch: false })
            : [];
        })(),

        // 3. Wikipedia ES: página dedicada de prêmios do artista (para artistas latinos)
        (async (): Promise<ArtistAwardRecord[]> => {
          const listTitle = await searchWikipediaPageTitle(
            'es',
            `Anexo:Premios y nominaciones de ${cleanName}`,
            (t) => /premios y nominaciones/i.test(t) && normAwardTitle(t).includes(normArtist)
          );
          if (!listTitle) return [];
          const wt = await fetchWikipediaWikitext('es', listTitle);
          return wt
            ? parseWikiAwardTables(wt, { albumTitle: '', requireWorkMatch: false })
            : [];
        })(),

        // 4. Wikidata (P166 + P1411 + P800)
        fetchArtistAwardsFromWikidata(cleanName, knownWikidataId),
      ]);

      const mergedWikiAwards = mergeLanguageWikiAwards(enWikiAwards, ptWikiAwards, esWikiAwards);
      for (const aw of mergedWikiAwards) pushUnique(aw);
      for (const aw of wdAwards) pushUnique(aw);

      // Inclui também quaisquer prêmios extras descobertos ao visitar álbuns desse artista
      const discoveredExtras = discoveredAlbumAwardsByArtist.get(cleanName.toLowerCase()) || [];
      for (const ea of discoveredExtras) pushUnique(ea);

      collected.sort((a, b) => {
        const yearDiff = Number(b.year || 0) - Number(a.year || 0);
        if (yearDiff !== 0) return yearDiff;
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        return a.ceremonyName.localeCompare(b.ceremonyName);
      });

      allArtistAwardsCache.set(cacheKey, collected);
      return collected;
    } catch {
      return collected;
    } finally {
      inflightAllArtistAwards.delete(cacheKey);
    }
  })();

  inflightAllArtistAwards.set(cacheKey, promise);
  return promise;
}
