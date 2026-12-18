import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Flame,
  TrendingUp,
  Award,
  Trophy,
  Globe,
  Headphones,
  Calendar,
  Search,
  X,
  ChevronDown,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { formatRating } from '@/utils/rating';
import { AppEvents } from '@/services/storage';
import { useTabBarScroll } from '@/hooks/use-tab-bar-scroll';
import {
  type CatalogAlbum,
  type RankingRegionScope,
  isLocalBrazilianAlbum,
  fetchPopularAlbumsFromApi,
  fetchTopAlbumsByGenreFromApi,
  fetchNewAlbumReleasesFromApi,
  searchAlbumsForRankingFromApi,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  getTopRatedAlbumsFromSupabase,
  getGenresFromSupabase,
} from '@/services/catalog.service';
import { CoverImage } from '@/components/CoverImage';
import { PageHeader } from '@/components/PageHeader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface RankingAlbum extends CatalogAlbum {
  rank: number;
}

type RankingFilterMode = 'top-rated' | 'popular' | 'releases';

const RANKING_PAGE_SIZE = 10;
const SCREEN_CACHE_TTL_MS = 1000 * 60 * 5; // 5 minutos

// Gêneros ocultos em países/regiões onde o gênero não faz sentido como cena local
const HIDDEN_GENRES_BY_REGION: Record<RankingRegionScope, Set<string>> = {
  international: new Set(),
  local: new Set(['k-pop', 'kpop']),
};

function normalizeText(val: string): string {
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatReleaseDateShort(raw?: string): string {
  if (!raw) return '';
  const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const yearMatch = String(raw).match(/^(\d{4})/);
  return yearMatch ? yearMatch[1] : '';
}

export default function RankingsScreen() {
  const { colors } = useAppTheme();
  const { t, tr, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ filter?: string }>();

  const [filterMode, setFilterMode] = useState<RankingFilterMode>('top-rated');
  const [regionScope, setRegionScope] = useState<RankingRegionScope>('international');
  const [rankings, setRankings] = useState<RankingAlbum[]>([]);
  const [allRatedCache, setAllRatedCache] = useState<CatalogAlbum[]>([]);
  const [genresList, setGenresList] = useState<{ name: string; emoji: string }[]>([
    { name: 'Todos', emoji: '🌟' },
  ]);
  const [activeGenre, setActiveGenre] = useState<string>('Todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [apiSearchResults, setApiSearchResults] = useState<CatalogAlbum[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(RANKING_PAGE_SIZE);

  const loadRequestIdRef = useRef<number>(0);
  const searchRequestIdRef = useRef<number>(0);
  const rankingsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const handleTabBarScroll = useTabBarScroll();

  useEffect(() => {
    return AppEvents.on('musicpostr:tab-scroll-top:rankings', () => {
      rankingsScrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, []);
  const screenCacheRef = useRef<
    Map<string, { items: RankingAlbum[]; cachedAt: number }>
  >(new Map());

  const visibleGenres = useMemo(() => {
    const hidden = HIDDEN_GENRES_BY_REGION[regionScope];
    if (!hidden || hidden.size === 0) return genresList;
    return genresList.filter((g) => !hidden.has(normalizeText(g.name)));
  }, [genresList, regionScope]);

  useEffect(() => {
    const hidden = HIDDEN_GENRES_BY_REGION[regionScope];
    if (hidden?.has(normalizeText(activeGenre))) {
      setActiveGenre('Todos');
    }
  }, [regionScope, activeGenre]);

  useEffect(() => {
    if (
      params.filter &&
      ['top-rated', 'popular', 'releases'].includes(params.filter)
    ) {
      setFilterMode(params.filter as RankingFilterMode);
    }
  }, [params.filter]);

  useEffect(() => {
    let isMounted = true;
    getGenresFromSupabase().then((dbGenres) => {
      if (isMounted && dbGenres.length > 0) {
        setGenresList([{ name: 'Todos', emoji: '🌟' }, ...dbGenres]);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const loadRankings = useCallback(
    async (forceRefresh = false) => {
      const reqId = ++loadRequestIdRef.current;
      const cacheKey = `${filterMode}::${regionScope}::${activeGenre}`;

      if (!forceRefresh) {
        const cached = screenCacheRef.current.get(cacheKey);
        if (cached && Date.now() - cached.cachedAt < SCREEN_CACHE_TTL_MS) {
          setRankings(cached.items);
          setIsLoadingList(false);
          setHasLoadedOnce(true);
          return;
        }
      }

      setIsLoadingList(true);
      try {
        const matchesGenre = (album: CatalogAlbum, genre: string) => {
          if (genre === 'Todos') return true;
          const target = normalizeText(genre);
          const candidate = normalizeText(album.genreName || '');
          if (!candidate) return false;
          return (
            candidate === target ||
            candidate.includes(target) ||
            target.includes(candidate)
          );
        };

        const matchesRegion = (album: CatalogAlbum) => {
          const isLocal = isLocalBrazilianAlbum(album);
          return regionScope === 'local' ? isLocal : !isLocal;
        };

        let items: CatalogAlbum[] = [];

        if (filterMode === 'top-rated') {
          const allTopRated = await getTopRatedAlbumsFromSupabase(200);
          if (reqId !== loadRequestIdRef.current) return;
          setAllRatedCache(allTopRated);
          items = allTopRated.filter(
            (item) => matchesRegion(item) && matchesGenre(item, activeGenre)
          );
        } else if (filterMode === 'releases') {
          items = await fetchNewAlbumReleasesFromApi(
            50,
            regionScope,
            activeGenre !== 'Todos' ? activeGenre : undefined,
            forceRefresh
          ).catch(() => []);
        } else {
          items =
            activeGenre !== 'Todos'
              ? await fetchTopAlbumsByGenreFromApi(
                  activeGenre,
                  50,
                  regionScope,
                  forceRefresh
                ).catch(() => [])
              : await fetchPopularAlbumsFromApi(
                  50,
                  regionScope,
                  forceRefresh
                ).catch(() => []);
        }

        if (reqId !== loadRequestIdRef.current) return;
        const rankedItems = items.map((item, idx) => ({ ...item, rank: idx + 1 }));
        screenCacheRef.current.set(cacheKey, {
          items: rankedItems,
          cachedAt: Date.now(),
        });
        setRankings(rankedItems);
      } finally {
        if (reqId === loadRequestIdRef.current) {
          setIsLoadingList(false);
          setHasLoadedOnce(true);
        }
      }
    },
    [filterMode, activeGenre, regionScope]
  );

  useEffect(() => {
    loadRankings(false);

    const unsubscribe = subscribeAlbumsUpdated(() => {
      // Invalida o cache de Mais Bem Avaliados quando uma nova avaliação é feita
      for (const key of Array.from(screenCacheRef.current.keys())) {
        if (key.startsWith('top-rated::')) {
          screenCacheRef.current.delete(key);
        }
      }
      if (filterMode === 'top-rated') {
        loadRankings(true);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [filterMode, activeGenre, regionScope, loadRankings]);

  // Busca remota em tempo real (com debounce) para garantir busca 100% funcional
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      searchRequestIdRef.current += 1;
      setApiSearchResults([]);
      setIsSearchingApi(false);
      return;
    }

    const reqId = ++searchRequestIdRef.current;
    setIsSearchingApi(true);

    const timer = setTimeout(async () => {
      try {
        const results = await searchAlbumsForRankingFromApi(
          trimmed,
          regionScope,
          30
        ).catch(() => []);
        if (reqId !== searchRequestIdRef.current) return;
        const ordered =
          filterMode === 'releases'
            ? [...results].sort((a, b) =>
                String(b.release_date || '').localeCompare(String(a.release_date || ''))
              )
            : results;
        setApiSearchResults(ordered);
      } finally {
        if (reqId === searchRequestIdRef.current) {
          setIsSearchingApi(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [searchQuery, regionScope, filterMode]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadRankings(true);
    } finally {
      setRefreshing(false);
    }
  }, [loadRankings]);

  const filteredRankings = useMemo(() => {
    const q = normalizeText(searchQuery);
    if (!q) {
      return rankings.map((item, idx) => ({ ...item, rank: idx + 1 }));
    }

    const matchesQuery = (r: CatalogAlbum) =>
      normalizeText(r.title).includes(q) ||
      normalizeText(r.artist.name).includes(q) ||
      normalizeText(r.genreName || '').includes(q);

    const localMatches = rankings.filter(matchesQuery);
    const merged: CatalogAlbum[] = [];
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();

    const pushIfNew = (item: CatalogAlbum) => {
      const dedupKey = `${normalizeText(item.title)}::${normalizeText(item.artist.name)}`;
      if (seenIds.has(item.id) || seenKeys.has(dedupKey)) return;
      seenIds.add(item.id);
      seenKeys.add(dedupKey);
      merged.push(item);
    };

    for (const item of localMatches) pushIfNew(item);

    // Em "Mais Bem Avaliados", também inclui outros álbuns avaliados no app que correspondam à busca
    if (filterMode === 'top-rated') {
      for (const item of allRatedCache) {
        if (matchesQuery(item)) pushIfNew(item);
      }
    }

    // Complementa com resultados ao vivo da API de música (para busca 100% funcional)
    if (filterMode !== 'top-rated' || merged.length === 0) {
      for (const item of apiSearchResults) {
        pushIfNew(item);
      }
    }

    return merged.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [rankings, searchQuery, filterMode, allRatedCache, apiSearchResults]);

  useEffect(() => {
    setVisibleCount(RANKING_PAGE_SIZE);
  }, [filterMode, activeGenre, regionScope, searchQuery]);

  // Mantém a seção Top 3 sempre ativa quando há álbuns (inclusive em Locais), e lista abaixo a partir do #4
  const showPodium = !isLoadingList && filteredRankings.length > 0;
  const podiumItems = showPodium ? filteredRankings.slice(0, 3) : [];
  const remainingRankings = showPodium ? filteredRankings.slice(3) : filteredRankings;
  const displayedRankings = remainingRankings.slice(0, visibleCount);

  if (!hasLoadedOnce && isLoadingList && rankings.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      ref={rankingsScrollRef}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        { paddingTop: Math.max(insets.top, 16) },
      ]}
      showsVerticalScrollIndicator={false}
      onScroll={handleTabBarScroll}
      scrollEventThrottle={32}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      {/* Título Principal da Página */}
      <PageHeader title={t('rankings.title')} />

      {/* Barra de Pesquisa com seletor Internacional / Local no lado direito */}
      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Search size={16} color={colors.mutedForeground} />
        <TextInput
          placeholder={t('search.placeholder')}
          placeholderTextColor={colors.mutedForeground}
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={[styles.searchInput, { color: colors.foreground }]}
          returnKeyType="search"
        />
        {isSearchingApi && (
          <ActivityIndicator size="small" color={colors.primary} />
        )}
        {Boolean(searchQuery) && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <X size={16} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}
        <View
          style={[
            styles.searchRegionDivider,
            { backgroundColor: colors.border },
          ]}
        />
        <TouchableOpacity
          onPress={() => {
            triggerHaptic(8);
            setRegionScope((prev) =>
              prev === 'international' ? 'local' : 'international'
            );
          }}
          activeOpacity={0.78}
          accessibilityLabel={
            regionScope === 'international'
              ? tr('Internacional')
              : tr('Local')
          }
          style={[
            styles.searchRegionBtn,
            {
              backgroundColor:
                regionScope === 'local'
                  ? `${colors.primary}20`
                  : colors.secondary,
              borderColor:
                regionScope === 'local'
                  ? `${colors.primary}60`
                  : colors.border,
            },
          ]}
        >
          <Globe
            size={13}
            color={
              regionScope === 'local' ? colors.primary : colors.foreground
            }
          />
          <Text
            style={[
              styles.searchRegionText,
              {
                color:
                  regionScope === 'local' ? colors.primary : colors.foreground,
              },
            ]}
            numberOfLines={1}
          >
            {regionScope === 'international'
              ? tr('Internacional')
              : tr('Local')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Loading logo abaixo do campo de busca enquanto pesquisa */}
      {isSearchingApi && searchQuery.trim().length >= 2 && (
        <View
          style={[
            styles.searchLoadingBar,
            {
              backgroundColor: colors.card,
              borderColor: `${colors.primary}35`,
            },
          ]}
        >
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.searchLoadingText, { color: colors.mutedForeground }]}>
            {tr('Buscando resultados...')}
          </Text>
        </View>
      )}
      {/* Filtros de Ranking no Topo */}
      <View style={styles.filterBarContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          <TouchableOpacity
            onPress={() => setFilterMode('top-rated')}
            style={[
              styles.modePill,
              {
                backgroundColor:
                  filterMode === 'top-rated' ? colors.primary : colors.card,
                borderColor:
                  filterMode === 'top-rated' ? colors.primary : colors.border,
              },
            ]}
          >
            <Award
              size={14}
              color={
                filterMode === 'top-rated' ? '#fff' : colors.mutedForeground
              }
            />
            <Text
              style={[
                styles.modePillText,
                {
                  color:
                    filterMode === 'top-rated' ? '#fff' : colors.foreground,
                },
              ]}
            >
              {t('rankings.topRated')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setFilterMode('popular')}
            style={[
              styles.modePill,
              {
                backgroundColor:
                  filterMode === 'popular' ? colors.primary : colors.card,
                borderColor:
                  filterMode === 'popular' ? colors.primary : colors.border,
              },
            ]}
          >
            <TrendingUp
              size={14}
              color={
                filterMode === 'popular' ? '#fff' : colors.mutedForeground
              }
            />
            <Text
              style={[
                styles.modePillText,
                {
                  color: filterMode === 'popular' ? '#fff' : colors.foreground,
                },
              ]}
            >
              {tr('Populares')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setFilterMode('releases')}
            style={[
              styles.modePill,
              {
                backgroundColor:
                  filterMode === 'releases' ? colors.primary : colors.card,
                borderColor:
                  filterMode === 'releases' ? colors.primary : colors.border,
              },
            ]}
          >
            <Flame
              size={14}
              color={
                filterMode === 'releases' ? '#fff' : colors.mutedForeground
              }
            />
            <Text
              style={[
                styles.modePillText,
                {
                  color: filterMode === 'releases' ? '#fff' : colors.foreground,
                },
              ]}
            >
              {tr('Novos Lançamentos')}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Top 3 em Destaque com Troféus Ouro, Prata e Bronze */}
      {showPodium && (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeadingRow}>
            <Trophy size={18} color="#f59e0b" />
            <Text style={[styles.sectionHeading, { color: colors.foreground }]}>
              {searchQuery.trim()
                ? tr('Top 3 da Busca')
                : `${
                    activeGenre !== 'Todos'
                      ? `Top 3 • ${tr(activeGenre)}`
                      : filterMode === 'popular'
                        ? tr('Top 3 Populares')
                        : filterMode === 'releases'
                          ? tr('Top 3 Novos Lançamentos')
                          : tr('Top 3 Mais Bem Avaliados')
                  }${regionScope === 'local' ? ` ${tr('• Brasil')}` : ''}`}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12 }}
          >
            {podiumItems.map((album, idx) => {
              const trophyMeta = [
                { bg: '#f59e0b', border: '#f59e0b99', label: '#1', iconColor: '#fff', textColor: '#fff' },
                { bg: '#94a3b8', border: '#94a3b899', label: '#2', iconColor: '#fff', textColor: '#fff' },
                { bg: '#cd7f32', border: '#cd7f3299', label: '#3', iconColor: '#fff', textColor: '#fff' },
              ][idx];
              const releaseShort = formatReleaseDateShort(album.release_date);
              return (
                <TouchableOpacity
                  key={album.id}
                  style={[
                    styles.podiumCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: trophyMeta.border,
                    },
                  ]}
                  onPress={() => router.push(`/album/${album.id}` as any)}
                  activeOpacity={0.85}
                >
                  <View
                    style={[
                      styles.podiumBadge,
                      { backgroundColor: trophyMeta.bg },
                    ]}
                  >
                    <Trophy size={11} color={trophyMeta.iconColor} />
                    <Text
                      style={[
                        styles.podiumBadgeText,
                        { color: trophyMeta.textColor },
                      ]}
                    >
                      {trophyMeta.label}
                    </Text>
                  </View>
                  <CoverImage
                    uri={album.cover_medium || album.cover_big}
                    style={styles.podiumCover}
                    quality="low"
                    albumTitle={album.title}
                    albumArtist={album.artist.name}
                  />
                  <Text
                    style={[styles.podiumTitle, { color: colors.foreground }]}
                  >
                    {album.title}
                  </Text>
                  <Text
                    style={[
                      styles.podiumArtist,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {album.artist.name}
                  </Text>
                  <View style={styles.podiumScoreRow}>
                    {filterMode === 'releases' && releaseShort ? (
                      <>
                        <Calendar size={12} color={colors.primary} />
                        <Text
                          style={[styles.podiumScoreText, { color: colors.primary }]}
                        >
                          {releaseShort}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Award size={14} color={colors.primary} />
                        <Text
                          style={[styles.podiumScoreText, { color: colors.primary }]}
                        >
                          {formatRating(album.communityRating)} / 10
                        </Text>
                      </>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Filtro de Gênero */}
      <View style={styles.sectionBlock}>
        <Text
          style={[
            styles.sectionHeading,
            { color: colors.foreground, marginBottom: 8 },
          ]}
        >
          {tr('Momentos e Gêneros')}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {visibleGenres.map((item) => {
            const active = activeGenre === item.name;
            return (
              <TouchableOpacity
                key={item.name}
                onPress={() => setActiveGenre(item.name)}
                style={[
                  styles.genreChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 14 }}>{item.emoji}</Text>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? '#fff' : colors.foreground,
                  }}
                >
                  {tr(item.name)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Lista / Tabela de Rankings */}
      {isLoadingList || (isSearchingApi && filteredRankings.length === 0) ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : filteredRankings.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={{ color: colors.mutedForeground, fontSize: 13, textAlign: 'center' }}>
            {tr('Nenhum álbum encontrado para esse filtro ou busca.')}
          </Text>
        </View>
      ) : displayedRankings.length === 0 ? null : (
      <>
      <View
        style={[
          styles.tableContainer,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        {displayedRankings.map((item, index) => (
          <TouchableOpacity
            key={item.id}
            style={[
              styles.rankingRow,
              index < displayedRankings.length - 1 && {
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              },
            ]}
            onPress={() => router.push(`/album/${item.id}` as any)}
            activeOpacity={0.85}
          >
            <View style={styles.rankPosCol}>
              <Text
                style={[
                  styles.rankPosNumber,
                  {
                    color:
                      item.rank <= 3 ? colors.amber : colors.mutedForeground,
                  },
                ]}
              >
                #{item.rank}
              </Text>
              <TrendingUp size={11} color={colors.emerald} />
            </View>

            <CoverImage
              uri={item.cover_medium || item.cover_big}
              style={styles.rowThumb}
              quality="low"
              albumTitle={item.title}
              albumArtist={item.artist.name}
            />

            <View style={styles.rowInfoCol}>
              <Text
                style={[styles.rowAlbumTitle, { color: colors.foreground }]}
              >
                {item.title}
              </Text>
              <Text
                style={[
                  styles.rowArtistName,
                  { color: colors.mutedForeground },
                ]}
              >
                {item.artist.name}
              </Text>
              <View style={styles.rowSubMeta}>
                <View
                  style={[
                    styles.genreMiniTag,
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
                    {tr(item.genreName || 'Geral')}
                  </Text>
                </View>
                {filterMode === 'releases' && formatReleaseDateShort(item.release_date) ? (
                  <>
                    <Calendar size={10} color={colors.primary} />
                    <Text
                      style={{ fontSize: 10, color: colors.mutedForeground }}
                    >
                      {formatReleaseDateShort(item.release_date)}
                    </Text>
                  </>
                ) : (
                  <>
                    <Headphones size={10} color={colors.primary} />
                    <Text
                      style={{ fontSize: 10, color: colors.mutedForeground }}
                    >
                      {item.listenersCount.toLocaleString()} •{' '}
                      {item.totalReviews} {tr('aval.')}
                    </Text>
                  </>
                )}
              </View>
            </View>

            <View
              style={[
                styles.scoreCellBadge,
                {
                  backgroundColor: `${colors.primary}18`,
                  borderColor: `${colors.primary}40`,
                },
              ]}
            >
              <Text style={[styles.scoreCellText, { color: colors.primary }]}>
                {formatRating(item.communityRating)}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {visibleCount < remainingRankings.length && (
        <TouchableOpacity
          onPress={() =>
            setVisibleCount((prev) =>
              Math.min(remainingRankings.length, prev + RANKING_PAGE_SIZE)
            )
          }
          activeOpacity={0.85}
          style={[
            styles.loadMoreBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <ChevronDown size={15} color={colors.primary} />
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.primary }}>
            {tr(`Ver mais (${Math.min(RANKING_PAGE_SIZE, remainingRankings.length - visibleCount)} de ${remainingRankings.length - visibleCount} restantes)`)}
          </Text>
        </TouchableOpacity>
      )}
      </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 110,
    gap: 16,
  },
  pageHeaderBlock: {
    paddingVertical: 2,
    marginBottom: -4,
  },
  mainPageTitle: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  filterBarContainer: {
    marginBottom: 4,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 7,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    minWidth: 0,
  },
  searchRegionDivider: {
    width: 1,
    height: 20,
  },
  searchRegionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  searchRegionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  searchLoadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: -8,
  },
  searchLoadingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyBox: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 30,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  modePillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  sectionBlock: {
    marginBottom: 18,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  podiumCard: {
    width: 162,
    borderRadius: 20,
    borderWidth: 1,
    padding: 11,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  regionRowDiscreet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -8,
  },
  regionChipDiscreet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  regionChipTextDiscreet: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  podiumBadge: {
    position: 'absolute',
    top: 18,
    left: 18,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  podiumBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '900',
  },
  podiumCover: {
    width: '100%',
    height: 140,
    borderRadius: 14,
    marginBottom: 9,
  },
  podiumTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  podiumArtist: {
    fontSize: 11.5,
    marginTop: 2,
  },
  podiumScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 7,
  },
  podiumScoreText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  genreChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  tableContainer: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rankingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  rankPosCol: {
    width: 32,
    alignItems: 'center',
    gap: 2,
  },
  rankPosNumber: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  rowThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
  },
  rowInfoCol: {
    flex: 1,
    gap: 2,
  },
  rowAlbumTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  rowArtistName: {
    fontSize: 11.5,
  },
  rowSubMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  genreMiniTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  scoreCellBadge: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  scoreCellText: {
    fontSize: 13,
    fontWeight: '900',
  },
});
