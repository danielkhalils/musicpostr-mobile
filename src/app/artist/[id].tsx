import React, { useState, useEffect, useCallback } from 'react';
import {
  Animated,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { safeGoBack } from '@/utils/navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Disc,
  Radio,
  ChevronDown,
  ChevronRight,
  Award,
  Globe,
  Check,
  Info,
  Star,
  Users,
  X,
  Calendar,
  ExternalLink,
  Trophy,
  Mic,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import { useTranslatedText } from '@/hooks/use-translated-text';
import { useAuth } from '@/context/AuthContext';
import { Image } from 'expo-image';
import { CoverImage } from '@/components/CoverImage';
import { FloatingBottomNav } from '@/components/FloatingBottomNav';
import { useTabBarScroll } from '@/hooks/use-tab-bar-scroll';
import { AwardLogo } from '@/components/AwardLogo';
import { RecordLabelLogo } from '@/components/RecordLabelLogo';
import { SuperfanCelebration } from '@/components/SuperfanCelebration';
import { SmoothModal } from '@/components/SmoothModal';
import {
  buildDeezerCoverIndex,
  fetchDeezerArtistAlbums,
  fetchOfficialArtistFacts,
  formatStrictActiveYears,
  resolveDeezerArtistProfile,
  type DeezerAlbumCover,
} from '@/services/artistImage.service';
import {
  fetchMultiSourceArtistValidation,
  normalizeReleaseBaseKey,
  reconcileArtistDiscography,
  type MultiSourceValidationResult,
} from '@/services/discographyValidator.service';
import {
  type CatalogAlbum,
  type CatalogArtist,
  fetchArtistBioFromWikipedia,
  fetchArtistDetailsFromMusicBrainz,
  fetchOfficialArtistLabelFromDeezer,
  fetchSimilarArtistsFromApi,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  fetchPersonProducedAlbums,
  resolvePersonOfficialPhoto,
  type CreditedAlbumWork,
} from '@/services/credits.service';
import {
  getArtistFromSupabase,
  getArtistAwardsFromSupabase,
  getFollowedArtistIdsFromSupabase,
  getSuperfanArtistIdsFromSupabase,
  toggleFollowArtistInSupabase,
  toggleSuperfanArtistInSupabase,
  updateArtistLabelInSupabase,
  type ArtistAwardRecord,
} from '@/services/catalog.service';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const GRID_GAP = 12;
const CARD_WIDTH = (SCREEN_WIDTH - 32 - GRID_GAP) / 2;
const HERO_HEIGHT = Math.round(SCREEN_HEIGHT * 0.46);

export default function ArtistDetailScreen() {
  const {
    id,
    name: paramName,
    photo: paramPhoto,
    role: paramRole,
    isProducer,
    geniusId,
  } = useLocalSearchParams<{
    id: string;
    name?: string;
    photo?: string;
    role?: string;
    isProducer?: string;
    geniusId?: string;
  }>();
  const isProducerView = isProducer === '1';
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const handleTabBarScroll = useTabBarScroll();
  const { settings, t, tr } = useSettings();
  const { user } = useAuth();

  const [artistName, setArtistName] = useState(
    typeof paramName === 'string' ? paramName : ''
  );
  const [artistBanner, setArtistBanner] = useState(
    typeof paramPhoto === 'string' ? paramPhoto : ''
  );
  const [artistGenre, setArtistGenre] = useState('Artista');
  const [artistCountry, setArtistCountry] = useState('');
  const [artistFans, setArtistFans] = useState(0);
  const [albums, setAlbums] = useState<CatalogAlbum[]>([]);
  const [epsAndSingles, setEpsAndSingles] = useState<CatalogAlbum[]>([]);
  const [relatedArtists, setRelatedArtists] = useState<CatalogArtist[]>([]);
  const [artistInfo, setArtistInfo] = useState({
    bio: '',
    label: '',
    activeYears: '',
    type: '',
    officialWebsite: '',
    source: 'Supabase & MusicBrainz',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingBio, setIsSyncingBio] = useState(false);
  const [isLoadingOfficialFacts, setIsLoadingOfficialFacts] = useState(false);
  const [isLoadingAwards, setIsLoadingAwards] = useState(false);

  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [superfanIds, setSuperfanIds] = useState<string[]>([]);
  const [showSuperfanCelebration, setShowSuperfanCelebration] = useState(false);
  const [superfanBtnScale] = useState(() => new Animated.Value(1));
  const handleCloseSuperfanCelebration = useCallback(() => {
    setShowSuperfanCelebration(false);
  }, []);

  const [visibleAlbumsCount, setVisibleAlbumsCount] = useState(10);
  const [visibleEpsCount, setVisibleEpsCount] = useState(10);
  const [singlesFilter, setSinglesFilter] = useState<'all' | 'ep' | 'single'>('all');
  const [visibleAwardsCount, setVisibleAwardsCount] = useState(5);
  const [awardsFilter, setAwardsFilter] = useState<'all' | 'wins' | 'nominations'>('all');
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [artistAwards, setArtistAwards] = useState<ArtistAwardRecord[]>([]);
  const [producedAlbums, setProducedAlbums] = useState<CreditedAlbumWork[]>([]);
  const [isLoadingProduced, setIsLoadingProduced] = useState(false);
  const [isLoadingMoreProduced, setIsLoadingMoreProduced] = useState(false);
  const [producedNextPage, setProducedNextPage] = useState<number | null>(null);
  const [resolvedGeniusArtistId, setResolvedGeniusArtistId] = useState<number | undefined>(
    undefined
  );
  const [visibleProducedCount, setVisibleProducedCount] = useState(10);
  const [producedFilter, setProducedFilter] = useState<'all' | 'others' | 'own'>('all');

  useEffect(() => {
    let active = true;
    const cleanName = artistName.trim();
    if (!id || !cleanName) {
      setProducedAlbums([]);
      setProducedNextPage(null);
      setIsLoadingProduced(false);
      return;
    }

    setIsLoadingProduced(true);
    setVisibleProducedCount(10);
    setProducedFilter('all');
    setProducedNextPage(null);

    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const parsedGeniusId =
      geniusId && /^\d+$/.test(String(geniusId)) ? Number(geniusId) : undefined;

    fetchPersonProducedAlbums({
      personName: cleanName,
      mbid: uuidRe.test(id) ? id : undefined,
      geniusArtistId: parsedGeniusId,
      page: 1,
    })
      .then((res) => {
        if (!active) return;
        setProducedAlbums(res.albums);
        setProducedNextPage(res.hasMore ? res.nextPage : null);
        if (res.geniusArtistId) {
          setResolvedGeniusArtistId(res.geniusArtistId);
        }
        if (res.photoUrl) {
          setArtistBanner((prev) => prev || res.photoUrl || '');
        }
        if (res.bio) {
          setArtistInfo((prev) => ({
            ...prev,
            bio:
              prev.bio &&
              !prev.bio.includes('ainda não disponíveis')
                ? prev.bio
                : res.bio || prev.bio,
          }));
        }
      })
      .catch(() => {
        if (active) {
          setProducedAlbums([]);
          setProducedNextPage(null);
        }
      })
      .finally(() => {
        if (active) setIsLoadingProduced(false);
      });

    return () => {
      active = false;
    };
  }, [id, artistName, geniusId]);

  const handleLoadMoreProduced = useCallback(async () => {
    const nextVisible = visibleProducedCount + 10;
    const currentFilteredLen =
      producedFilter === 'others'
        ? producedAlbums.filter((w) => !w.isOwnWork).length
        : producedFilter === 'own'
          ? producedAlbums.filter((w) => w.isOwnWork).length
          : producedAlbums.length;

    // Se já existem mais itens carregados em memória, apenas revela os próximos 10 instantaneamente
    if (visibleProducedCount < currentFilteredLen && nextVisible <= currentFilteredLen) {
      setVisibleProducedCount(nextVisible);
      return;
    }

    setVisibleProducedCount(nextVisible);

    // Se chegou ao fim dos itens já carregados e o Genius tem próxima página, busca mais 10 sob demanda
    if (!producedNextPage || isLoadingMoreProduced || !artistName.trim()) {
      return;
    }

    setIsLoadingMoreProduced(true);
    try {
      const res = await fetchPersonProducedAlbums({
        personName: artistName.trim(),
        geniusArtistId: resolvedGeniusArtistId,
        page: producedNextPage,
      });
      setProducedNextPage(res.hasMore ? res.nextPage : null);
      if (res.albums.length > 0) {
        setProducedAlbums((prev) => {
          const seen = new Set(
            prev.map(
              (a) =>
                `${a.title.trim().toLowerCase()}::${a.artistName.trim().toLowerCase()}`
            )
          );
          const merged = [...prev];
          for (const item of res.albums) {
            const k = `${item.title.trim().toLowerCase()}::${item.artistName.trim().toLowerCase()}`;
            if (!seen.has(k)) {
              seen.add(k);
              merged.push(item);
            }
          }
          return merged;
        });
      }
    } finally {
      setIsLoadingMoreProduced(false);
    }
  }, [
    visibleProducedCount,
    producedFilter,
    producedAlbums,
    producedNextPage,
    isLoadingMoreProduced,
    artistName,
    resolvedGeniusArtistId,
  ]);

  useEffect(() => {
    let active = true;
    if (!id || !artistName.trim()) {
      if (!id) {
        setArtistAwards([]);
        setIsLoadingAwards(false);
      }
      return;
    }
    setIsLoadingAwards(true);
    getArtistAwardsFromSupabase(id, artistName.trim())
      .then((list) => {
        if (active) setArtistAwards(list);
      })
      .finally(() => {
        if (active) setIsLoadingAwards(false);
      });
    return () => {
      active = false;
    };
  }, [id, artistName]);

  useEffect(() => {
    let active = true;
    if (!artistName || relatedArtists.length >= 10) return;
    fetchSimilarArtistsFromApi(artistName, 14).then((similar) => {
      if (!active || similar.length === 0) return;
      setRelatedArtists((prev) => {
        const seenIds = new Set(prev.map((a) => String(a.id)));
        const seenNames = new Set(prev.map((a) => a.name.trim().toLowerCase()));
        const selfName = artistName.trim().toLowerCase();
        const merged = [...prev];
        for (const item of similar) {
          const nm = item.name.trim().toLowerCase();
          if (nm === selfName || seenIds.has(String(item.id)) || seenNames.has(nm)) {
            continue;
          }
          seenIds.add(String(item.id));
          seenNames.add(nm);
          merged.push(item);
          if (merged.length >= 10) break;
        }
        return merged.slice(0, 10);
      });
    });
    return () => {
      active = false;
    };
  }, [artistName, relatedArtists.length]);

  useEffect(() => {
    let active = true;
    const loadFollowed = async () => {
      if (!user) {
        if (active) {
          setFollowedIds([]);
          setSuperfanIds([]);
        }
        return;
      }
      const [ids, sfIds] = await Promise.all([
        getFollowedArtistIdsFromSupabase(user.id),
        getSuperfanArtistIdsFromSupabase(user.id),
      ]);
      if (active) {
        setFollowedIds(ids);
        setSuperfanIds(sfIds);
      }
    };
    loadFollowed();
    const unsubscribe = subscribeAlbumsUpdated(() => {
      loadFollowed();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user]);

  useEffect(() => {
    let isMounted = true;
    if (!id) return;

    // Limpa estado anterior ao trocar de artista (ex.: clique em Artista Relacionado ou Produtor)
    const fallbackParamName =
      typeof paramName === 'string' && paramName.trim()
        ? paramName.trim()
        : id.startsWith('dz-name-')
          ? (() => {
              try {
                return decodeURIComponent(id.replace('dz-name-', '')).trim();
              } catch {
                return id.replace('dz-name-', '').trim();
              }
            })()
          : '';
    const fallbackParamPhoto =
      typeof paramPhoto === 'string' ? paramPhoto.trim() : '';

    setArtistName(fallbackParamName);
    setArtistBanner(fallbackParamPhoto);
    setArtistGenre(
      typeof paramRole === 'string' && paramRole.trim()
        ? paramRole.trim()
        : 'Artista'
    );
    setArtistCountry('');
    setArtistFans(0);
    setAlbums([]);
    setEpsAndSingles([]);
    setProducedAlbums([]);
    setRelatedArtists([]);
    setArtistInfo({
      bio: '',
      label: '',
      activeYears: '',
      type: '',
      officialWebsite: '',
      source: 'Supabase & MusicBrainz',
    });
    setVisibleAlbumsCount(10);
    setVisibleEpsCount(10);
    setVisibleProducedCount(10);
    setProducedFilter('all');
    setSinglesFilter('all');
    setVisibleAwardsCount(5);
    setAwardsFilter('all');
    setIsLoading(!fallbackParamName);
    setIsSyncing(false);
    setIsSyncingBio(false);
    setIsLoadingOfficialFacts(false);

    const loadArtist = async () => {
      let deezerIndex: { exact: Map<string, DeezerAlbumCover>; base: Map<string, DeezerAlbumCover> } | null = null;
      let deezerStartedFor = '';
      let officialFactsStartedFor = '';
      let multiSourceStartedFor = '';

      let dbCandidates: CatalogAlbum[] = [];
      let mbCandidates: CatalogAlbum[] = [];
      let dzCandidates: CatalogAlbum[] = [];
      let dzRawList: DeezerAlbumCover[] = [];
      let validationResult: MultiSourceValidationResult | null = null;
      let resolvedArtistName = fallbackParamName || '';

      const applyReconciledDiscography = () => {
        if (!isMounted) return;

        const baseKnown = [...dbCandidates, ...mbCandidates];
        const knownKeys = new Set(
          baseKnown.map((a) => normalizeReleaseBaseKey(a.title)).filter(Boolean)
        );

        const dzHasOverlap =
          knownKeys.size === 0 ||
          dzCandidates.some((item) => knownKeys.has(normalizeReleaseBaseKey(item.title)));

        const itCandidates = validationResult?.itunesAlbums || [];
        const itHasOverlap =
          Boolean(validationResult?.usedOfficialItunesLookup) ||
          knownKeys.size === 0 ||
          itCandidates.some((item) => knownKeys.has(normalizeReleaseBaseKey(item.title)));

        const allCandidates: CatalogAlbum[] = [
          ...dbCandidates,
          ...mbCandidates,
          ...(dzHasOverlap ? dzCandidates : []),
          ...(itHasOverlap ? itCandidates : []),
        ];

        const reconciled = reconcileArtistDiscography({
          candidates: allCandidates,
          targetArtistName: resolvedArtistName || undefined,
          validation: validationResult,
          deezerAlbums: dzHasOverlap ? dzRawList : [],
          deezerCoverIndex: dzHasOverlap ? deezerIndex : null,
        });

        setAlbums(reconciled.albums);
        setEpsAndSingles(reconciled.epsAndSingles);

        const prefetchUrls = reconciled.albums
          .slice(0, 10)
          .map((a) => a.cover_medium || a.cover_big)
          .filter(Boolean);
        if (prefetchUrls.length > 0) {
          Image.prefetch(prefetchUrls).catch(() => {});
        }
      };

      const triggerMultiSourceValidation = (name: string) => {
        const trimmed = name.trim();
        if (!trimmed || multiSourceStartedFor === trimmed.toLowerCase()) return;
        multiSourceStartedFor = trimmed.toLowerCase();

        fetchMultiSourceArtistValidation(trimmed, id)
          .then((result) => {
            if (!isMounted) return;
            validationResult = result;
            applyReconciledDiscography();
          })
          .catch(() => {});
      };

      const triggerOfficialFactsEnrichment = (name: string, knownWikidataId?: string) => {
        const trimmed = name.trim();
        const key = `${trimmed.toLowerCase()}::${knownWikidataId || ''}`;
        if (!trimmed || officialFactsStartedFor === key) return;
        officialFactsStartedFor = key;

        setIsLoadingOfficialFacts(true);
        fetchOfficialArtistFacts(trimmed, knownWikidataId)
          .then((facts) => {
            if (!isMounted || !facts) return;
            if (facts.country) {
              setArtistCountry(facts.country);
            }
            setArtistInfo((prev) => ({
              ...prev,
              label:
                facts.label ||
                (prev.label && prev.label !== 'Não informada' ? prev.label : ''),
              activeYears: facts.activeYears || formatStrictActiveYears(prev.activeYears),
              officialWebsite: facts.officialWebsite || prev.officialWebsite,
            }));
            if (facts.label) {
              updateArtistLabelInSupabase(id, facts.label);
            }
          })
          .catch(() => {})
          .finally(() => {
            if (isMounted) setIsLoadingOfficialFacts(false);
          });
      };

      const triggerDeezerEnrichment = (name: string, hasCommunityFans: boolean) => {
        const trimmed = name.trim();
        if (!trimmed || deezerStartedFor === trimmed.toLowerCase()) return;
        deezerStartedFor = trimmed.toLowerCase();

        // Dispara validação cruzada multi-fonte (iTunes trackCount + MusicBrainz) em paralelo
        triggerMultiSourceValidation(trimmed);

        // Carrega perfil (foto HD + fãs), gravadora oficial atual e TODA a discografia (álbuns, EPs e singles) no Deezer
        resolveDeezerArtistProfile(trimmed)
          .then((profile) => {
            if (!isMounted || !profile) return;
            if (profile.imageUrl) {
              setArtistBanner((prev) => prev || profile.imageUrl || '');
            }
            if (!hasCommunityFans && profile.nbFans > 0) {
              setArtistFans((prev) => (prev > 0 ? prev : profile.nbFans));
            }
          })
          .catch(() => {});

        fetchOfficialArtistLabelFromDeezer(trimmed)
          .then((dzLabel) => {
            if (!isMounted || !dzLabel) return;
            setArtistInfo((prev) => ({
              ...prev,
              label: dzLabel,
            }));
            updateArtistLabelInSupabase(id, dzLabel);
          })
          .catch(() => {});

        fetchDeezerArtistAlbums(trimmed)
          .then((deezerAlbums) => {
            if (!isMounted || deezerAlbums.length === 0) return;
            dzRawList = deezerAlbums;
            deezerIndex = buildDeezerCoverIndex(deezerAlbums);

            dzCandidates = deezerAlbums.map((alb) => ({
              id: `dz-album-${alb.id}`,
              title: alb.title,
              cover_xl: alb.cover_xl,
              cover_big: alb.cover_big,
              cover_medium: alb.cover_medium,
              cover_small: alb.cover_small,
              artist: { id: id || '', name: trimmed },
              release_date: alb.release_date || '',
              record_type: alb.record_type,
              genreName: 'Música',
              label: 'Oficial',
              communityRating: 0,
              totalReviews: 0,
              listenersCount: 0,
              listenedByMe: false,
              isFavorite: false,
              tracks: { data: [] },
              reviews: [],
            }));

            applyReconciledDiscography();
          })
          .catch(() => {});
      };

      // Dispara Supabase e MusicBrainz em paralelo para reduzir drasticamente o tempo de carregamento
      const dbPromise = getArtistFromSupabase(id).catch(() => null);
      const mbPromise = fetchArtistDetailsFromMusicBrainz(id).catch(() => null);

      const dbData = await dbPromise;
      if (!isMounted) return;

      const hasDbBio = Boolean(dbData?.bio && dbData.bio.trim().length > 20);

      if (dbData) {
        resolvedArtistName = dbData.artist.name || resolvedArtistName;
        setArtistName(dbData.artist.name);
        setArtistBanner(dbData.artist.imageUrl);
        setArtistGenre(dbData.artist.genre);
        setArtistCountry(dbData.artist.country || '');
        setArtistFans(dbData.artist.nbFans);
        dbCandidates = [...dbData.albums, ...dbData.epsAndSingles];
        applyReconciledDiscography();
        setRelatedArtists(dbData.related);
        setArtistInfo((prev) => ({
          ...prev,
          bio: hasDbBio ? dbData.bio : '',
          label: dbData.labelName || prev.label || '',
          activeYears: formatStrictActiveYears(dbData.activeYears) || prev.activeYears || '',
          type: dbData.artist.type || '',
          source: 'Catálogo Musicpostr & MusicBrainz',
        }));
        setIsLoading(false);
        setIsSyncing(true);
        if (!hasDbBio) setIsSyncingBio(true);

        triggerDeezerEnrichment(dbData.artist.name, dbData.artist.nbFans > 0);
        triggerOfficialFactsEnrichment(dbData.artist.name);
      }

      const mbDetails = await mbPromise;
      if (!isMounted) return;

      const resolvedName =
        dbData?.artist.name || mbDetails?.name || fallbackParamName || '';
      if (resolvedName) {
        resolvedArtistName = resolvedName;
      }

      if (!dbData && !mbDetails && fallbackParamName) {
        setArtistName(fallbackParamName);
        if (fallbackParamPhoto) {
          setArtistBanner((prev) => prev || fallbackParamPhoto);
        } else {
          resolvePersonOfficialPhoto(fallbackParamName)
            .then((photo) => {
              if (isMounted && photo) {
                setArtistBanner((prev) => prev || photo);
              }
            })
            .catch(() => {});
        }
        triggerDeezerEnrichment(fallbackParamName, false);
        triggerOfficialFactsEnrichment(fallbackParamName);
      }

      if (mbDetails) {
        if (!dbData) {
          setArtistName(mbDetails.name);
          setArtistBanner(mbDetails.bannerUrl);
          if (mbDetails.genre) setArtistGenre(mbDetails.genre);
          if (mbDetails.country) setArtistCountry(mbDetails.country);
          setArtistInfo((prev) => ({
            ...prev,
            bio: '',
            label: mbDetails.label || prev.label || 'Não informada',
            activeYears: formatStrictActiveYears(mbDetails.activeYears) || prev.activeYears || '',
            type: mbDetails.type || '',
            officialWebsite: mbDetails.officialWebsite || prev.officialWebsite || '',
            source: 'MusicBrainz & Wikidata',
          }));
          setIsLoading(false);
          setIsSyncingBio(true);
        } else {
          // Enriquece campos ausentes do Supabase com os dados reais do MusicBrainz
          if (!dbData.artist.country && mbDetails.country) {
            setArtistCountry(mbDetails.country);
          }
          if ((!dbData.artist.genre || dbData.artist.genre === 'Artista') && mbDetails.genre) {
            setArtistGenre(mbDetails.genre);
          }
          const resolvedLabel =
            mbDetails.label &&
            mbDetails.label !== 'Independente' &&
            mbDetails.label !== 'Não informada'
              ? mbDetails.label
              : dbData.labelName || 'Não informada';
          setArtistInfo((prev) => ({
            ...prev,
            label: resolvedLabel !== 'Não informada' ? resolvedLabel : prev.label || resolvedLabel,
            activeYears:
              formatStrictActiveYears(mbDetails.activeYears) ||
              formatStrictActiveYears(prev.activeYears) ||
              '',
            type: prev.type || mbDetails.type || '',
            officialWebsite: mbDetails.officialWebsite || prev.officialWebsite || '',
          }));
          if (
            mbDetails.label &&
            mbDetails.label !== 'Independente' &&
            mbDetails.label !== 'Não informada' &&
            mbDetails.label !== dbData.labelName
          ) {
            updateArtistLabelInSupabase(id, mbDetails.label);
          }
        }

        triggerDeezerEnrichment(resolvedName, Boolean(dbData && dbData.artist.nbFans > 0));
        triggerOfficialFactsEnrichment(resolvedName, mbDetails.wikidataId);

        // Reconcilia discografia completa separando estritamente Álbuns Oficiais de Singles e EPs
        mbCandidates = [...mbDetails.albums, ...mbDetails.epsAndSingles];
        applyReconciledDiscography();
      }

      setIsLoading(false);
      setIsSyncing(false);

      // Se não há biografia salva no Supabase, busca resumo real na Wikipedia (PT/EN)
      if (!hasDbBio && resolvedName) {
        setIsSyncingBio(true);
        const wikiResult = await fetchArtistBioFromWikipedia(
          resolvedName,
          mbDetails?.wikipediaUrl,
          mbDetails?.wikidataId
        ).catch(() => null);
        if (!isMounted) return;

        setArtistInfo((prev) => ({
          ...prev,
          bio:
            wikiResult?.bio ||
            prev.bio ||
            (mbDetails?.disambiguation
              ? `${resolvedName} — ${mbDetails.disambiguation}. Dados catalogados via MusicBrainz.`
              : 'Informações biográficas ainda não disponíveis para este artista.'),
          source: wikiResult?.source || prev.source,
        }));
        setIsSyncingBio(false);
      } else {
        setIsSyncingBio(false);
      }
    };

    loadArtist();

    return () => {
      isMounted = false;
    };
  }, [id, paramName, paramPhoto, paramRole]);

  const handleGoBack = () => {
    safeGoBack('/(tabs)/artists');
  };

  const isFollowing = Boolean(id && followedIds.includes(id));
  const isSuperfan = Boolean(id && superfanIds.includes(id));

  const translatedArtistBio = useTranslatedText(artistInfo.bio);
  const artistKindLabel = (() => {
    if (isProducerView && typeof paramRole === 'string' && paramRole.trim()) {
      return paramRole.trim();
    }
    const raw = String(artistInfo.type || '').toLowerCase();
    if (
      raw.includes('banda') ||
      raw.includes('grupo') ||
      raw.includes('group') ||
      raw.includes('band') ||
      raw.includes('orquestra') ||
      raw.includes('orchestra') ||
      raw.includes('coral') ||
      raw.includes('choir') ||
      raw.includes('duo')
    ) {
      return 'Banda';
    }
    return 'Artista';
  })();
  const formattedActiveYears = (() => {
    const strict = formatStrictActiveYears(artistInfo.activeYears);
    if (!strict) return '';
    return strict.replace(/Presente/g, tr('Presente'));
  })();

  const handleToggleFollow = async () => {
    if (!id) return;
    if (!user) {
      router.push('/login' as any);
      return;
    }
    const currentlyFollowing = followedIds.includes(id);
    setFollowedIds((prev) =>
      currentlyFollowing ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (currentlyFollowing) {
      setSuperfanIds((prev) => prev.filter((item) => item !== id));
    }
    await toggleFollowArtistInSupabase(
      user.id,
      {
        id,
        name: artistName || 'Artista',
        imageUrl: artistBanner,
        genre: artistGenre,
        country: artistCountry,
        nbFans: artistFans,
      },
      currentlyFollowing
    );
    showDynamicToast({
      title: currentlyFollowing ? tr('Deixou de seguir') : tr('Seguindo artista'),
      subtitle: artistName || 'Artista',
      type: currentlyFollowing ? 'info' : 'success',
      imageUri: artistBanner || undefined,
    });
  };

  const handleToggleSuperfan = async () => {
    if (!id) return;
    if (!user) {
      router.push('/login' as any);
      return;
    }
    const currentlySuperfan = superfanIds.includes(id);
    if (!currentlySuperfan && !settings.isPro && superfanIds.length >= 3) {
      showDynamicToast({
        title: tr('Limite de 3 Superfãs atingido'),
        subtitle: tr('Assine o Musicpro para superfã ilimitado.'),
        type: 'premium',
      });
      router.push('/musicpro' as any);
      return;
    }
    setSuperfanIds((prev) =>
      currentlySuperfan ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (!currentlySuperfan) {
      setShowSuperfanCelebration(true);
      superfanBtnScale.setValue(0.76);
      Animated.sequence([
        Animated.spring(superfanBtnScale, {
          toValue: 1.18,
          friction: 4,
          tension: 220,
          useNativeDriver: true,
        }),
        Animated.spring(superfanBtnScale, {
          toValue: 1,
          friction: 5,
          tension: 180,
          useNativeDriver: true,
        }),
      ]).start();
    }
    if (!currentlySuperfan && !followedIds.includes(id)) {
      setFollowedIds((prev) => [...prev, id]);
    }
    await toggleSuperfanArtistInSupabase(
      user.id,
      {
        id,
        name: artistName || 'Artista',
        imageUrl: artistBanner,
        genre: artistGenre,
        country: artistCountry,
        nbFans: artistFans,
      },
      currentlySuperfan
    );
    showDynamicToast({
      title: currentlySuperfan
        ? tr('Superfã removido')
        : tr('Agora você é Superfã!'),
      subtitle: artistName || 'Artista',
      type: currentlySuperfan ? 'info' : 'premium',
      imageUri: artistBanner || undefined,
    });
  };

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View
          style={[
            styles.floatingTopBar,
            { top: Math.max(insets.top, 10) },
          ]}
        >
          <TouchableOpacity
            style={styles.backFloatingBtn}
            onPress={handleGoBack}
            activeOpacity={0.85}
          >
            <ArrowLeft size={18} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  const displayedAlbums = albums.slice(0, visibleAlbumsCount);
  const epsOnlyCount = epsAndSingles.filter((i) => i.record_type === 'ep').length;
  const singlesOnlyCount = epsAndSingles.filter((i) => i.record_type === 'single').length;
  const filteredEpsAndSingles =
    singlesFilter === 'ep'
      ? epsAndSingles.filter((i) => i.record_type === 'ep')
      : singlesFilter === 'single'
        ? epsAndSingles.filter((i) => i.record_type === 'single')
        : epsAndSingles;
  const displayedEps = filteredEpsAndSingles.slice(0, visibleEpsCount);

  const producedOthersCount = producedAlbums.filter((w) => !w.isOwnWork).length;
  const producedOwnCount = producedAlbums.filter((w) => w.isOwnWork).length;
  const filteredProducedAlbums =
    producedFilter === 'others'
      ? producedAlbums.filter((w) => !w.isOwnWork)
      : producedFilter === 'own'
        ? producedAlbums.filter((w) => w.isOwnWork)
        : producedAlbums;
  const displayedProducedAlbums = filteredProducedAlbums.slice(
    0,
    visibleProducedCount
  );

  const producedWorksSection =
    isLoadingProduced || producedAlbums.length > 0 ? (
      <View style={styles.sectionBlock}>
        <View style={styles.sectionHeaderRow}>
          <Mic size={20} color={colors.primary} />
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            {tr(
              producedAlbums.length > 0
                ? `Trabalhos em Produção e Créditos (${producedAlbums.length})`
                : 'Trabalhos em Produção e Créditos'
            )}
          </Text>
        </View>

        {producedOthersCount > 0 && producedOwnCount > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {(
              [
                { key: 'all', label: `Todos (${producedAlbums.length})` },
                {
                  key: 'others',
                  label: `Para outros artistas (${producedOthersCount})`,
                },
                { key: 'own', label: `Obras próprias (${producedOwnCount})` },
              ] as const
            ).map((chip) => {
              const active = producedFilter === chip.key;
              return (
                <TouchableOpacity
                  key={chip.key}
                  onPress={() => {
                    setProducedFilter(chip.key);
                    setVisibleProducedCount(10);
                  }}
                  activeOpacity={0.8}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 5,
                    borderRadius: 999,
                    borderWidth: 1,
                    backgroundColor: active
                      ? `${colors.primary}18`
                      : 'transparent',
                    borderColor: active
                      ? `${colors.primary}55`
                      : colors.border,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      color: active
                        ? colors.primary
                        : colors.mutedForeground,
                    }}
                  >
                    {tr(chip.label)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {isLoadingProduced && producedAlbums.length === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: 'center', gap: 8 }}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
              {tr('Carregando álbuns produzidos e creditados...')}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.grid}>
              {displayedProducedAlbums.map((work) => (
                <TouchableOpacity
                  key={`${work.id}-${work.artistName}`}
                  style={[
                    styles.releaseCard,
                    {
                      width: CARD_WIDTH,
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => router.push(`/album/${work.id}` as any)}
                  activeOpacity={0.85}
                >
                  <CoverImage
                    uri={work.coverUrl}
                    albumTitle={work.title}
                    albumArtist={work.artistName}
                    style={styles.releaseCover}
                    quality="low"
                  />
                  <Text
                    style={[
                      styles.releaseTitle,
                      { color: colors.foreground },
                    ]}
                  >
                    {work.title}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '600',
                      color: colors.primary,
                      marginTop: 2,
                    }}
                  >
                    {work.artistName}
                  </Text>
                  <View style={[styles.releaseFooter, { marginTop: 6 }]}>
                    <Text
                      style={{
                        fontSize: 11,
                        color: colors.mutedForeground,
                      }}
                    >
                      {work.releaseDate?.substring(0, 4) || '—'}
                    </Text>
                    <View
                      style={[
                        styles.tagPill,
                        { backgroundColor: `${colors.primary}18`, maxWidth: CARD_WIDTH - 64 },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 9.5,
                          fontWeight: '700',
                          color: colors.primary,
                        }}
                        numberOfLines={1}
                      >
                        {tr(work.roles[0] || 'Créditos')}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            {(visibleProducedCount < filteredProducedAlbums.length ||
              producedNextPage !== null) && (
              <TouchableOpacity
                onPress={handleLoadMoreProduced}
                disabled={isLoadingMoreProduced}
                style={[
                  styles.loadMoreBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: isLoadingMoreProduced ? 0.7 : 1,
                  },
                ]}
              >
                {isLoadingMoreProduced ? (
                  <>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: colors.foreground,
                      }}
                    >
                      {tr('Carregando mais trabalhos...')}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: colors.foreground,
                      }}
                    >
                      {visibleProducedCount < filteredProducedAlbums.length
                        ? tr(
                            `Ver mais trabalhos (+${Math.min(
                              10,
                              filteredProducedAlbums.length - visibleProducedCount
                            )})`
                          )
                        : tr('Carregar mais trabalhos (+10)')}
                    </Text>
                    <ChevronDown size={16} color={colors.foreground} />
                  </>
                )}
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Botões de topo fixos / flutuantes sobre a capa */}
      <View
        style={[
          styles.floatingTopBar,
          { top: Math.max(insets.top, 10) },
        ]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={styles.backFloatingBtn}
          onPress={handleGoBack}
          activeOpacity={0.85}
        >
          <ArrowLeft size={18} color="#fff" />
        </TouchableOpacity>

        {isSyncing && (
          <View style={styles.syncPill}>
            <ActivityIndicator size="small" color="#fff" />
            <Text style={styles.syncPillText}>{tr('Sincronizando...')}</Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.infoFloatingBtn}
          onPress={() => setIsInfoModalOpen(true)}
          activeOpacity={0.85}
          accessibilityLabel="Informações do Artista"
        >
          <Info size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 110 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={handleTabBarScroll}
        scrollEventThrottle={32}
      >
        {/* Banner Hero estilo YouTube Music com capa cheia e blur na parte inferior */}
        <View
          style={[
            styles.heroContainer,
            { backgroundColor: colors.background },
          ]}
        >
          {/* Capa de fundo preenchendo toda a largura do banner na frente com alta resolução */}
          <CoverImage
            uri={artistBanner}
            artistName={artistName || undefined}
            style={styles.heroBackgroundImage}
            fallbackType="artist"
            quality="high"
          />

          {/* Gradiente sutil superior para legibilidade dos botões */}
          <LinearGradient
            colors={[
              isDark ? 'rgba(0, 0, 0, 0.7)' : 'rgba(0, 0, 0, 0.45)',
              'transparent',
            ]}
            style={styles.topVignette}
            pointerEvents="none"
          />

          {/* Transição suave em gradiente na parte debaixo da capa sem cortes/linhas */}
          <View style={styles.bottomBlurWrapper} pointerEvents="none">
            <LinearGradient
              colors={
                isDark
                  ? [
                      'transparent',
                      'rgba(9, 9, 11, 0.15)',
                      'rgba(9, 9, 11, 0.45)',
                      'rgba(9, 9, 11, 0.82)',
                      colors.background,
                    ]
                  : [
                      'transparent',
                      'rgba(255, 255, 255, 0.08)',
                      'rgba(255, 255, 255, 0.38)',
                      'rgba(255, 255, 255, 0.78)',
                      colors.background,
                    ]
              }
              locations={
                isDark
                  ? [0, 0.25, 0.55, 0.82, 1]
                  : [0, 0.25, 0.55, 0.82, 1]
              }
              style={StyleSheet.absoluteFill}
            />
          </View>

          {/* Título e Badges do Artista integrados na parte inferior da capa */}
          <View style={styles.heroArtistDetails}>
            <View style={styles.artistTitleRow}>
              <Text
                style={[
                  styles.artistHeroTitle,
                  {
                    color: isDark ? '#ffffff' : colors.foreground,
                    textShadowColor: isDark ? 'rgba(0, 0, 0, 0.65)' : 'transparent',
                  },
                ]}
              >
                {artistName || 'Detalhes do Artista'}
              </Text>
              <View
                style={styles.verifiedCheckBadge}
                accessibilityLabel="Artista Verificado Oficial"
              >
                <Check size={11} color="#ffffff" strokeWidth={3.5} />
              </View>
            </View>

            <View style={styles.artistMetaRow}>

              {/* Tipo: Artista ou Banda */}
              <View
                style={[
                  styles.genreBadge,
                  {
                    backgroundColor: isDark
                      ? 'rgba(139, 92, 246, 0.28)'
                      : 'rgba(139, 92, 246, 0.15)',
                    borderColor: isDark
                      ? 'rgba(139, 92, 246, 0.55)'
                      : 'rgba(139, 92, 246, 0.35)',
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: isDark ? '#c4b5fd' : '#7c3aed',
                  }}
                >
                  {tr(artistKindLabel)}
                </Text>
              </View>

              {/* Botão de Seguir / Seguindo na mesma linha */}
              <TouchableOpacity
                onPress={handleToggleFollow}
                style={[
                  styles.heroFollowBtn,
                  isFollowing
                    ? {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      }
                    : {
                        backgroundColor: isDark
                          ? 'rgba(0, 0, 0, 0.55)'
                          : 'rgba(0, 0, 0, 0.06)',
                        borderColor: isDark
                          ? 'rgba(255, 255, 255, 0.35)'
                          : 'rgba(0, 0, 0, 0.12)',
                      },
                ]}
                activeOpacity={0.85}
              >
                {isFollowing ? (
                  <Check size={12} color="#fff" strokeWidth={3} />
                ) : (
                  <Award
                    size={12}
                    color={isDark ? '#fff' : colors.foreground}
                  />
                )}
                <Text
                  style={[
                    styles.heroFollowBtnText,
                    !isFollowing && !isDark && { color: colors.foreground },
                  ]}
                >
                  {isFollowing ? t('artist.following') : t('artist.follow')}
                </Text>
              </TouchableOpacity>

              {/* Botão de Superfã com estrela dourada */}
              <Animated.View style={{ transform: [{ scale: superfanBtnScale }] }}>
                <TouchableOpacity
                  onPress={handleToggleSuperfan}
                  style={[
                    styles.heroFollowBtn,
                    isSuperfan
                      ? {
                          backgroundColor: 'rgba(245, 158, 11, 0.24)',
                          borderColor: '#f59e0b',
                        }
                      : {
                          backgroundColor: isDark
                            ? 'rgba(0, 0, 0, 0.55)'
                            : 'rgba(245, 158, 11, 0.10)',
                          borderColor: isDark
                            ? 'rgba(251, 191, 36, 0.55)'
                            : 'rgba(217, 119, 6, 0.35)',
                        },
                  ]}
                  activeOpacity={0.85}
                  accessibilityLabel={isSuperfan ? 'Remover Superfã' : 'Tornar-se Superfã'}
                >
                  <Star
                    size={12}
                    color="#fbbf24"
                    fill={isSuperfan ? '#fbbf24' : 'transparent'}
                  />
                  <Text
                    style={[
                      styles.heroFollowBtnText,
                      { color: isSuperfan ? '#fbbf24' : isDark ? '#fde68a' : '#b45309' },
                    ]}
                  >
                    {tr('Superfã')}
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        </View>

        {/* Corpo de Ações e Informações */}
        <View style={styles.bodyContent}>
          {/* Métricas em Destaque Minimalistas (estilo Spotify / Apple Music / YouTube Music) */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 10,
              paddingHorizontal: 4,
            }}
          >
            {[
              {
                key: 'primary',
                value: isProducerView ? String(producedAlbums.length) : String(albums.length),
                label: isProducerView ? tr('Produções') : tr('Álbuns'),
              },
              {
                key: 'singles',
                value: isProducerView ? String(albums.length) : String(epsAndSingles.length),
                label: isProducerView ? tr('Álbuns') : tr('Singles & EPs'),
              },
              {
                key: 'listeners',
                value:
                  artistFans >= 1_000_000
                    ? `${(artistFans / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
                    : artistFans >= 1_000
                      ? `${(artistFans / 1_000).toFixed(1).replace(/\.0$/, '')}K`
                      : artistFans.toLocaleString(),
                label: tr('Ouvintes'),
              },
            ].map((stat, idx) => (
              <React.Fragment key={stat.key}>
                {idx > 0 && (
                  <View
                    style={{
                      width: 1,
                      height: 26,
                      backgroundColor: colors.border,
                      opacity: 0.65,
                    }}
                  />
                )}
                <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                  <Text
                    style={{
                      fontSize: 22,
                      fontWeight: '900',
                      color: colors.foreground,
                      letterSpacing: -0.6,
                    }}
                    numberOfLines={1}
                  >
                    {stat.value}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '600',
                      color: colors.mutedForeground,
                    }}
                    numberOfLines={1}
                  >
                    {stat.label}
                  </Text>
                </View>
              </React.Fragment>
            ))}
          </View>

          {/* Quando aberto via Produção e Créditos, exibe os álbuns produzidos/creditados em destaque primeiro */}
          {isProducerView && producedWorksSection}

          {/* Seção de Álbuns */}
          {albums.length > 0 && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Disc size={20} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                  {tr(`Álbuns Oficiais (${albums.length})`)}
                </Text>
              </View>

              <View style={styles.grid}>
                {displayedAlbums.map((album) => (
                  <TouchableOpacity
                    key={album.id}
                    style={[
                      styles.releaseCard,
                      {
                        width: CARD_WIDTH,
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => router.push(`/album/${album.id}` as any)}
                    activeOpacity={0.85}
                  >
                    <CoverImage
                      uri={album.cover_medium || album.cover_big || album.cover_small}
                      albumTitle={album.title}
                      albumArtist={artistName || album.artist?.name}
                      style={styles.releaseCover}
                      quality="medium"
                    />
                    <Text
                      style={[
                        styles.releaseTitle,
                        { color: colors.foreground },
                      ]}
                    >
                      {album.title}
                    </Text>
                    <View style={styles.releaseFooter}>
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.mutedForeground,
                        }}
                      >
                        {album.release_date?.substring(0, 4) || '—'}
                      </Text>
                      <View
                        style={[
                          styles.tagPill,
                          { backgroundColor: colors.secondary },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 9.5,
                            fontWeight: '700',
                            color: colors.mutedForeground,
                          }}
                        >
                          {tr('Álbum')}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              {visibleAlbumsCount < albums.length && (
                <TouchableOpacity
                  onPress={() => setVisibleAlbumsCount((prev) => prev + 10)}
                  style={[
                    styles.loadMoreBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: colors.foreground,
                    }}
                  >
                    {tr('Ver mais álbuns')}
                  </Text>
                  <ChevronDown size={16} color={colors.foreground} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Seção de Singles e EPs */}
          {epsAndSingles.length > 0 && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Radio size={20} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                  {tr(`Singles e EPs (${epsAndSingles.length})`)}
                </Text>
              </View>

              {epsOnlyCount > 0 && singlesOnlyCount > 0 && (
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  {(
                    [
                      { key: 'all', label: `Todos (${epsAndSingles.length})` },
                      { key: 'ep', label: `EPs (${epsOnlyCount})` },
                      { key: 'single', label: `Singles (${singlesOnlyCount})` },
                    ] as const
                  ).map((chip) => {
                    const active = singlesFilter === chip.key;
                    return (
                      <TouchableOpacity
                        key={chip.key}
                        onPress={() => {
                          setSinglesFilter(chip.key);
                          setVisibleEpsCount(10);
                        }}
                        activeOpacity={0.8}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 5,
                          borderRadius: 999,
                          borderWidth: 1,
                          backgroundColor: active
                            ? `${colors.primary}18`
                            : 'transparent',
                          borderColor: active
                            ? `${colors.primary}55`
                            : colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: active
                              ? colors.primary
                              : colors.mutedForeground,
                          }}
                        >
                          {chip.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <View style={styles.grid}>
                {displayedEps.map((item) => {
                  const isEp = item.record_type === 'ep';
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.releaseCard,
                        {
                          width: CARD_WIDTH,
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                      onPress={() => router.push(`/album/${item.id}` as any)}
                      activeOpacity={0.85}
                    >
                      <CoverImage
                        uri={item.cover_medium || item.cover_big || item.cover_small}
                        albumTitle={item.title}
                        albumArtist={artistName || item.artist?.name}
                        style={styles.releaseCover}
                        quality="medium"
                      />
                      <Text
                        style={[
                          styles.releaseTitle,
                          { color: colors.foreground },
                        ]}
                      >
                        {item.title}
                      </Text>
                      <View style={styles.releaseFooter}>
                        <Text
                          style={{
                            fontSize: 11,
                            color: colors.mutedForeground,
                          }}
                        >
                          {item.release_date?.substring(0, 4) || '—'}
                        </Text>
                        <View
                          style={[
                            styles.tagPill,
                            {
                              backgroundColor: isEp
                                ? `${colors.primary}18`
                                : colors.secondary,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 9.5,
                              fontWeight: '700',
                              color: isEp
                                ? colors.primary
                                : colors.mutedForeground,
                            }}
                          >
                            {isEp ? 'EP' : 'SINGLE'}
                          </Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {visibleEpsCount < filteredEpsAndSingles.length && (
                <TouchableOpacity
                  onPress={() => setVisibleEpsCount((prev) => prev + 10)}
                  style={[
                    styles.loadMoreBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: colors.foreground,
                    }}
                  >
                    {tr('Ver mais Singles e EPs')}
                  </Text>
                  <ChevronDown size={16} color={colors.foreground} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Para artistas abertos normalmente, exibe também os álbuns que produziram/creditaram para outros artistas */}
          {!isProducerView && producedWorksSection}

          {/* Seção de Indicações e Premiações (todas as premiações e indicações da carreira) */}
          {(isLoadingAwards || artistAwards.length > 0) && (() => {
            const winsCount = artistAwards.filter((a) => Boolean(a.isWinner)).length;
            const nomsCount = artistAwards.length - winsCount;
            const filteredArtistAwards =
              awardsFilter === 'wins'
                ? artistAwards.filter((a) => Boolean(a.isWinner))
                : awardsFilter === 'nominations'
                  ? artistAwards.filter((a) => !a.isWinner)
                  : artistAwards;

            return (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Award size={20} color={colors.amber} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground }]}
                >
                  {tr(`Indicações e Premiações (${artistAwards.length})`)}
                </Text>
              </View>

              {artistAwards.length > 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {winsCount > 0 && (
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => {
                        setAwardsFilter((prev) => (prev === 'wins' ? 'all' : 'wins'));
                        setVisibleAwardsCount(5);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor:
                          awardsFilter === 'wins'
                            ? '#eab308'
                            : 'rgba(234, 179, 8, 0.16)',
                        borderWidth: 1,
                        borderColor:
                          awardsFilter === 'wins'
                            ? '#eab308'
                            : 'rgba(234, 179, 8, 0.4)',
                      }}
                    >
                      <Trophy
                        size={11}
                        color={awardsFilter === 'wins' ? '#18181b' : '#eab308'}
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: awardsFilter === 'wins' ? '#18181b' : '#eab308',
                        }}
                      >
                        {winsCount} {winsCount === 1 ? tr('Vitória') : tr('Vitórias')}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {nomsCount > 0 && (
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => {
                        setAwardsFilter((prev) =>
                          prev === 'nominations' ? 'all' : 'nominations'
                        );
                        setVisibleAwardsCount(5);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor:
                          awardsFilter === 'nominations'
                            ? colors.primary
                            : colors.card,
                        borderWidth: 1,
                        borderColor:
                          awardsFilter === 'nominations'
                            ? colors.primary
                            : colors.border,
                      }}
                    >
                      <Award
                        size={11}
                        color={
                          awardsFilter === 'nominations'
                            ? '#ffffff'
                            : colors.mutedForeground
                        }
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color:
                            awardsFilter === 'nominations'
                              ? '#ffffff'
                              : colors.mutedForeground,
                        }}
                      >
                        {nomsCount} {nomsCount === 1 ? tr('Indicação') : tr('Indicações')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {isLoadingAwards && artistAwards.length === 0 ? (
                <View
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 16,
                    paddingVertical: 18,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                  }}
                >
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={{ fontSize: 12.5, color: colors.mutedForeground }}>
                    {tr('Consultando premiações e indicações oficiais...')}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={{ gap: 10 }}>
                    {filteredArtistAwards.slice(0, visibleAwardsCount).map((aw) => {
                      const isWinner = Boolean(aw.isWinner);
                      return (
                        <View
                          key={aw.id}
                          style={{
                            backgroundColor: colors.card,
                            borderColor: isWinner ? `${colors.amber}55` : colors.border,
                            borderWidth: 1,
                            borderRadius: 16,
                            padding: 12,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                          }}
                        >
                          <AwardLogo
                            ceremonyName={aw.ceremonyName || aw.awardName || aw.category}
                            logoUrl={aw.logoUrl}
                            size={44}
                            isWinner={isWinner}
                          />

                          <View style={{ flex: 1, gap: 4 }}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 13,
                                  fontWeight: '800',
                                  color: colors.foreground,
                                  flex: 1,
                                }}
                                numberOfLines={1}
                              >
                                {aw.ceremonyName} {aw.year ? `• ${aw.year}` : ''}
                              </Text>
                              <View
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 2,
                                  borderRadius: 999,
                                  backgroundColor: isWinner
                                    ? `${colors.amber}22`
                                    : `${colors.mutedForeground}22`,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 10,
                                    fontWeight: '800',
                                    color: isWinner ? colors.amber : colors.mutedForeground,
                                  }}
                                >
                                  {isWinner ? tr('Vencedor') : tr('Indicado')}
                                </Text>
                              </View>
                            </View>

                            <Text
                              style={{
                                fontSize: 12,
                                color: colors.primary,
                                fontWeight: '700',
                              }}
                            >
                              {aw.category}
                            </Text>

                            {Boolean(aw.albumTitle) && (
                              <Text
                                style={{
                                  fontSize: 11,
                                  color: colors.mutedForeground,
                                  fontWeight: '600',
                                }}
                                numberOfLines={1}
                              >
                                {tr('Obra:')} {aw.albumTitle}
                              </Text>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  {filteredArtistAwards.length > 5 && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      {visibleAwardsCount < filteredArtistAwards.length && (
                        <TouchableOpacity
                          onPress={() =>
                            setVisibleAwardsCount((prev) =>
                              Math.min(filteredArtistAwards.length, prev + 5)
                            )
                          }
                          style={[
                            styles.loadMoreBtn,
                            {
                              flexGrow: 1,
                              backgroundColor: `${colors.primary}14`,
                              borderColor: `${colors.primary}38`,
                            },
                          ]}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                            {tr(
                              `Ver mais (+${Math.min(5, filteredArtistAwards.length - visibleAwardsCount)})`
                            )}
                          </Text>
                          <ChevronDown size={14} color={colors.primary} />
                        </TouchableOpacity>
                      )}
                      {visibleAwardsCount < filteredArtistAwards.length && (
                        <TouchableOpacity
                          onPress={() => setVisibleAwardsCount(filteredArtistAwards.length)}
                          style={[
                            styles.loadMoreBtn,
                            {
                              backgroundColor: colors.card,
                              borderColor: colors.border,
                              paddingHorizontal: 14,
                            },
                          ]}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.foreground }}>
                            {tr('Ver todos')}
                          </Text>
                        </TouchableOpacity>
                      )}
                      {visibleAwardsCount > 5 && (
                        <TouchableOpacity
                          onPress={() => setVisibleAwardsCount(5)}
                          style={[
                            styles.loadMoreBtn,
                            {
                              flexGrow: visibleAwardsCount < filteredArtistAwards.length ? 0 : 1,
                              backgroundColor: colors.secondary,
                              borderColor: colors.border,
                              paddingHorizontal: 14,
                            },
                          ]}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.mutedForeground }}>
                            {tr('Ocultar todos')}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </>
              )}
            </View>
            );
          })()}

          {/* Seção de Artistas Parecidos */}
          {relatedArtists.length > 0 && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Users size={20} color={colors.primary} />
                <Text
                  style={[styles.sectionTitle, { color: colors.foreground, flex: 1 }]}
                  numberOfLines={1}
                >
                  {tr('Artistas parecidos com')} {artistName}
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.relatedScrollRow}
              >
                {relatedArtists.map((relArtist) => (
                  <TouchableOpacity
                    key={relArtist.id}
                    style={[
                      styles.relatedArtistCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() =>
                      router.push(`/artist/${relArtist.id}` as any)
                    }
                    activeOpacity={0.8}
                  >
                    <CoverImage
                      uri={relArtist.imageUrl}
                      artistName={relArtist.name}
                      style={styles.relatedArtistAvatar}
                      fallbackType="artist"
                      quality="medium"
                    />
                    <Text
                      style={[
                        styles.relatedArtistName,
                        { color: colors.foreground },
                      ]}
                    >
                      {relArtist.name}
                    </Text>
                    <Text
                      style={[
                        styles.relatedArtistGenre,
                        { color: colors.mutedForeground },
                      ]}
                      numberOfLines={1}
                    >
                      {relArtist.genre}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      </ScrollView>

      <FloatingBottomNav />

      {/* Animação de celebração ao se tornar Superfã */}
      <SuperfanCelebration
        visible={showSuperfanCelebration}
        artistName={artistName}
        onComplete={handleCloseSuperfanCelebration}
      />

      {/* Modal de Informações Detalhadas do Artista */}
      <SmoothModal
        visible={isInfoModalOpen}
        onClose={() => {
          setIsInfoModalOpen(false);
          setIsBioExpanded(false);
        }}
        variant="sheet"
      >
        <View
          style={[
            styles.modalContent,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 12 : 20,
            },
          ]}
        >
            <View style={styles.modalDragIndicator} />

            <View style={styles.modalHeader}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  flex: 1,
                }}
              >
                <CoverImage
                  uri={artistBanner}
                  artistName={artistName || undefined}
                  style={styles.modalArtistThumb}
                  fallbackType="artist"
                  quality="low"
                />
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Text
                      style={[
                        styles.modalArtistName,
                        { color: colors.foreground },
                      ]}
                      numberOfLines={1}
                    >
                      {artistName}
                    </Text>
                    <View style={styles.verifiedCheckBadge}>
                      <Check size={9} color="#fff" strokeWidth={3.5} />
                    </View>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 6,
                      marginTop: 2,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: colors.primary,
                      }}
                    >
                      {tr('Perfil Verificado')}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                      •
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color: colors.mutedForeground,
                      }}
                      numberOfLines={1}
                    >
                      {tr(artistGenre || 'Música')}
                    </Text>
                  </View>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => setIsInfoModalOpen(false)}
                style={[
                  styles.modalCloseBtn,
                  { backgroundColor: colors.secondary },
                ]}
              >
                <X size={16} color={colors.foreground} />
              </TouchableOpacity>
            </View>

            {/* Ficha Técnica Rápida */}
            <View style={styles.quickFactsGrid}>
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={
                  !artistInfo.label ||
                  artistInfo.label === 'Não informada' ||
                  artistInfo.label === 'Oficial'
                }
                onPress={() => {
                  if (!artistInfo.label) return;
                  setIsInfoModalOpen(false);
                  router.push(`/label/${encodeURIComponent(artistInfo.label)}` as any);
                }}
                style={[
                  styles.factCard,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <RecordLabelLogo
                  name={artistInfo.label || 'Gravadora'}
                  size={28}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.factLabel}>{t('artist.label')}</Text>
                  <Text
                    style={[
                      styles.factValue,
                      { color: colors.foreground },
                    ]}
                    numberOfLines={1}
                  >
                    {artistInfo.label || 'Não informada'}
                  </Text>
                </View>
                {Boolean(
                  artistInfo.label &&
                    artistInfo.label !== 'Não informada' &&
                    artistInfo.label !== 'Oficial'
                ) && <ChevronRight size={15} color={colors.primary} />}
              </TouchableOpacity>

              <View
                style={[
                  styles.factCard,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Globe size={15} color="#38bdf8" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.factLabel}>{tr('País / Origem')}</Text>
                  <Text
                    style={[
                      styles.factValue,
                      { color: colors.foreground },
                    ]}
                    numberOfLines={1}
                  >
                    {artistCountry || 'Não informado'}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.factCard,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Calendar size={15} color="#a855f7" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.factLabel}>{t('artist.activeYears')}</Text>
                  <Text
                    style={[
                      styles.factValue,
                      { color: colors.foreground },
                    ]}
                    numberOfLines={1}
                  >
                    {formattedActiveYears || (isLoadingOfficialFacts ? '...' : '—')}
                  </Text>
                </View>
              </View>

              {/* Site Oficial */}
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={!artistInfo.officialWebsite}
                onPress={() => {
                  if (!artistInfo.officialWebsite) return;
                  Linking.openURL(artistInfo.officialWebsite).catch(() => {});
                }}
                style={[
                  styles.factCard,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <ExternalLink
                  size={15}
                  color={artistInfo.officialWebsite ? colors.primary : colors.mutedForeground}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.factLabel}>{tr('Site Oficial')}</Text>
                  <Text
                    style={[
                      styles.factValue,
                      {
                        color: artistInfo.officialWebsite
                          ? colors.primary
                          : colors.mutedForeground,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {artistInfo.officialWebsite
                      ? artistInfo.officialWebsite
                          .replace(/^https?:\/\/(www\.)?/i, '')
                          .replace(/\/$/, '')
                      : isLoadingOfficialFacts
                        ? '...'
                        : tr('Não informado')}
                  </Text>
                </View>
                {Boolean(artistInfo.officialWebsite) && (
                  <ChevronRight size={15} color={colors.primary} />
                )}
              </TouchableOpacity>
            </View>

            {/* Descrição / Biografia */}
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '800',
                  color: colors.foreground,
                }}
              >
                {t('artist.biography')}
              </Text>
              {isSyncingBio && !artistInfo.bio ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={{ fontSize: 12.5, color: colors.mutedForeground }}>
                    ...
                  </Text>
                </View>
              ) : (() => {
                const bioText =
                  translatedArtistBio?.trim() ||
                  artistInfo.bio?.trim() ||
                  t('artist.noBio');
                const canExpand = bioText.length > 160;
                return (
                  <View style={{ gap: 6 }}>
                    {isBioExpanded ? (
                      <ScrollView
                        style={{ maxHeight: 200, flexGrow: 0 }}
                        showsVerticalScrollIndicator={false}
                      >
                        <Text
                          style={[
                            styles.modalBioText,
                            { color: colors.foreground },
                          ]}
                        >
                          {bioText}
                        </Text>
                      </ScrollView>
                    ) : (
                      <Text
                        style={[
                          styles.modalBioText,
                          { color: colors.foreground },
                        ]}
                        numberOfLines={4}
                      >
                        {bioText}
                      </Text>
                    )}
                    {canExpand && (
                      <TouchableOpacity
                        onPress={() => setIsBioExpanded((prev) => !prev)}
                        activeOpacity={0.75}
                        style={{ alignSelf: 'flex-start', paddingVertical: 2 }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '800',
                            color: colors.primary,
                          }}
                        >
                          {isBioExpanded ? 'Ver menos' : 'Ver mais'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })()}
            </View>

            {/* Rodapé com Fonte */}
            <View
              style={[
                styles.modalFooterSource,
                { borderTopColor: colors.border },
              ]}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  color: colors.mutedForeground,
                  fontStyle: 'italic',
                }}
              >
                {tr('Fonte:')} {artistInfo.source}
              </Text>
            </View>
          </View>
      </SmoothModal>
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingTopBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backFloatingBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  topRightBadgeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 11, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(139, 92, 246, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  syncPillText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  scrollContent: {
    paddingBottom: 48,
  },
  heroContainer: {
    width: SCREEN_WIDTH,
    height: HERO_HEIGHT,
    position: 'relative',
    overflow: 'hidden',
  },
  heroBackgroundImage: {
    width: '100%',
    height: '100%',
  },
  topVignette: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
    zIndex: 5,
  },
  bottomBlurWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 220,
    overflow: 'hidden',
    zIndex: 6,
  },
  heroArtistDetails: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 16,
    zIndex: 10,
    gap: 8,
  },
  artistHeroTitle: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.65)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  artistMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  genreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  countryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(139, 92, 246, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
  },
  heroFollowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroFollowBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
  },
  bodyContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 20,
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  followArtistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  statItem: {
    alignItems: 'center',
    gap: 3,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 26,
  },
  sectionBlock: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  releaseCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 9,
    gap: 6,
    justifyContent: 'space-between',
  },
  releaseCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
  },
  releaseTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  releaseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tagPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 6,
  },
  infoFloatingBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  artistTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  verifiedCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 4,
  },
  relatedScrollRow: {
    paddingVertical: 6,
    gap: 12,
  },
  relatedArtistCard: {
    width: 120,
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  relatedArtistAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  relatedArtistName: {
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  relatedArtistGenre: {
    fontSize: 10.5,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    marginBottom: 0,
    padding: 20,
    maxHeight: Math.round(Dimensions.get('window').height * 0.82),
    gap: 14,
  },
  modalDragIndicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(150, 150, 150, 0.4)',
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalArtistThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  modalArtistName: {
    fontSize: 16,
    fontWeight: '900',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickFactsGrid: {
    gap: 8,
  },
  factCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  factLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: 'gray',
    textTransform: 'uppercase',
  },
  factValue: {
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 1,
  },
  modalBioText: {
    fontSize: 13,
    lineHeight: 20,
    opacity: 0.9,
  },
  modalFooterSource: {
    paddingTop: 10,
    borderTopWidth: 1,
    alignItems: 'center',
  },
});
