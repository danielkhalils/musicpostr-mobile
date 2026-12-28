import { CoverImage } from '@/components/CoverImage';
import { PageHeader } from '@/components/PageHeader';
import { FeedPostCard } from '@/components/FeedPostCard';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
import { useTabBarScroll } from '@/hooks/use-tab-bar-scroll';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { INFINITE_PAGE_SIZE } from '@/utils/pagination';
import { useAuth } from '@/context/AuthContext';
import {
  searchAlbumsForRankingFromApi,
  subscribeAlbumsUpdated,
  type CatalogAlbum,
  type FeedPostItem,
} from '@/services/musicBrainz.service';
import {
  getAlbumCommunitiesFromSupabase,
  getCommunityReviewsFromSupabase,
  searchAlbumsInSupabase,
  toggleReviewLikeInSupabase,
  type AlbumCommunitySummary,
  type CommunityReviewItem,
} from '@/services/catalog.service';
import { AppEvents } from '@/services/storage';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Award,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  MessageSquare,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type CommunityFilter = 'all' | 'recent' | 'top_rated' | 'popular' | 'album_specific';

type CommunityReviewCardItem = CommunityReviewItem;

export default function CommunityReviewsScreen() {
  const params = useLocalSearchParams<{ albumId?: string; search?: string }>();
  const { colors } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { mode: cardMode } = useActivityCardMode();
  const reviewsListRef = useRef<FlatList<any>>(null);
  const handleTabBarScroll = useTabBarScroll();

  useEffect(() => {
    return AppEvents.on('musicpostr:tab-scroll-top:reviews', () => {
      reviewsListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
  }, []);

  const [filter, setFilter] = useState<CommunityFilter>('all');
  const [searchTerm, setSearchTerm] = useState(params.search || '');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(params.albumId || null);

  useEffect(() => {
    if (params.albumId) {
      setSelectedAlbumId(params.albumId);
    }
    if (params.search !== undefined) {
      setSearchTerm(params.search);
    }
  }, [params.albumId, params.search]);
  const [visibleCount, setVisibleCount] = useState(10);

  const [allReviews, setAllReviews] = useState<CommunityReviewCardItem[]>([]);
  const [albumCommunities, setAlbumCommunities] = useState<AlbumCommunitySummary[]>([]);
  const [searchedAlbums, setSearchedAlbums] = useState<CatalogAlbum[]>([]);
  const [isSearchingAlbums, setIsSearchingAlbums] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [reviewsData, communitiesData] = await Promise.all([
        getCommunityReviewsFromSupabase(user?.id),
        getAlbumCommunitiesFromSupabase(40),
      ]);
      if (active) {
        setAllReviews(reviewsData);
        setAlbumCommunities(communitiesData);
      }
    };
    load();
    const unsubscribe = subscribeAlbumsUpdated(() => {
      load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.id]);

  useEffect(() => {
    setVisibleCount(10);
  }, [filter, searchTerm, selectedAlbumId]);

  // Busca álbuns no catálogo (Supabase + API) para exibir a comunidade ou opção de iniciar discussão
  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSearchedAlbums([]);
      setIsSearchingAlbums(false);
      return;
    }

    let alive = true;
    setIsSearchingAlbums(true);
    const timer = setTimeout(async () => {
      try {
        const [dbAlbums, apiAlbums] = await Promise.all([
          searchAlbumsInSupabase(q, 8).catch(() => []),
          searchAlbumsForRankingFromApi(q, 'international', 10).catch(() => []),
        ]);
        if (!alive) return;

        const merged: CatalogAlbum[] = [];
        const seenIds = new Set<string>();
        const seenKeys = new Set<string>();
        const norm = (s: string) =>
          s
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();

        for (const alb of [...dbAlbums, ...apiAlbums]) {
          const key = `${norm(alb.title)}::${norm(alb.artist?.name || '')}`;
          if (seenIds.has(alb.id) || seenKeys.has(key)) continue;
          seenIds.add(alb.id);
          seenKeys.add(key);
          merged.push(alb);
          if (merged.length >= 10) break;
        }
        setSearchedAlbums(merged);
      } finally {
        if (alive) setIsSearchingAlbums(false);
      }
    }, 350);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [searchTerm]);

  const handleToggleLike = useCallback(
    async (reviewId: string) => {
      const target = allReviews.find((item) => item.id === reviewId);
      if (!target) return;
      const prevLiked = target.isLiked;

      setAllReviews((prev) =>
        prev.map((item) =>
          item.id === reviewId
            ? {
                ...item,
                isLiked: !prevLiked,
                likesCount: Math.max(0, prevLiked ? item.likesCount - 1 : item.likesCount + 1),
              }
            : item
        )
      );

      if (user) {
        await toggleReviewLikeInSupabase(reviewId, user.id, prevLiked);
      }
    },
    [allReviews, user]
  );

  const handleShareReview = useCallback(async (review: CommunityReviewCardItem) => {
    try {
      await Share.share({
        title: `Review de ${review.userName}`,
        message: `Veja a review de ${review.userName} para o álbum "${review.albumTitle}" (${review.artistName}) no Musicpostr: Nota ${review.rating}/10! "${review.comment}"`,
      });
    } catch {
      // ignore
    }
  }, []);

  // Filtragem de Reviews
  const filteredReviews = allReviews.filter((item) => {
    // Filtro por álbum específico selecionado
    if (selectedAlbumId && item.albumId !== selectedAlbumId) {
      return false;
    }

    // Busca textual por álbum, artista, usuário ou comentário
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      const matchAlbum = item.albumTitle.toLowerCase().includes(term);
      const matchArtist = item.artistName.toLowerCase().includes(term);
      const matchUser =
        item.userName.toLowerCase().includes(term) ||
        item.username.toLowerCase().includes(term);
      const matchComment = item.comment.toLowerCase().includes(term);
      if (!matchAlbum && !matchArtist && !matchUser && !matchComment) {
        return false;
      }
    }

    // Filtros de comunidade
    if (filter === 'top_rated') {
      return item.rating >= 8.5;
    }
    return true;
  });

  const sortedFilteredReviews =
    filter === 'popular'
      ? [...filteredReviews].sort(
          (a, b) =>
            b.likesCount + b.commentsCount * 2 - (a.likesCount + a.commentsCount * 2)
        )
      : filteredReviews;

  const displayedReviews = sortedFilteredReviews.slice(0, visibleCount);

  // Índice rápido das comunidades já criadas (1 comunidade única por álbum)
  const communityLookup = React.useMemo(() => {
    const byId = new Map<string, AlbumCommunitySummary>();
    const byKey = new Map<string, AlbumCommunitySummary>();
    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    for (const comm of albumCommunities) {
      if (!comm.albumId) continue;
      byId.set(comm.albumId, comm);
      byKey.set(`${norm(comm.title)}::${norm(comm.artistName)}`, comm);
    }
    return { byId, byKey, norm };
  }, [albumCommunities]);

  // Exibe apenas comunidades efetivamente criadas (1 por álbum)
  const uniqueAlbumCommunities = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return albumCommunities;
    return albumCommunities.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.artistName.toLowerCase().includes(q)
    );
  }, [albumCommunities, searchTerm]);

  const [refreshing, setRefreshing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const [reviewsData, communitiesData] = await Promise.all([
        getCommunityReviewsFromSupabase(user?.id),
        getAlbumCommunitiesFromSupabase(40),
      ]);
      setAllReviews(reviewsData);
      setAlbumCommunities(communitiesData);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (allReviews.length > 0) {
      setIsInitialLoading(false);
    }
  }, [allReviews.length]);

  useEffect(() => {
    const timer = setTimeout(() => setIsInitialLoading(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  const handleLoadMoreReviews = useCallback(() => {
    setVisibleCount((prev) =>
      prev < filteredReviews.length
        ? Math.min(filteredReviews.length, prev + INFINITE_PAGE_SIZE)
        : prev
    );
  }, [filteredReviews.length]);

  const mappedReviewItems = useMemo(
    () =>
      displayedReviews.map((review) => ({
        review,
        postItem: {
          id: review.id,
          userId: review.userId,
          activityType: 'review' as const,
          friendName: review.userName,
          friendUsername: review.username,
          friendAvatar: review.userAvatar,
          albumTitle: review.albumTitle,
          artistName: review.artistName,
          albumCover: review.albumCover,
          albumId: review.albumId,
          rating: review.rating,
          comment: review.comment,
          favoriteTrack: review.favoriteTrack,
          timeAgo: review.timeAgo,
          likesCount: review.likesCount,
          isLiked: review.isLiked,
          isEdited: review.isEdited,
          comments: [],
        } as FeedPostItem,
      })),
    [displayedReviews]
  );

  const renderCommunityReviewItem = useCallback(
    ({ item }: { item: { review: CommunityReviewCardItem; postItem: FeedPostItem } }) => {
      const { review, postItem } = item;
      return (
        <View style={cardMode === 'social' ? { marginHorizontal: -14 } : undefined}>
          <FeedPostCard
            item={postItem}
            cardMode={cardMode}
            variant={cardMode === 'social' ? 'flat' : 'card'}
            commentsCount={review.commentsCount}
            canShare
            onPressTarget={() => router.push(`/album/${review.albumId}` as any)}
            onPressAuthor={() => router.push(`/user/${review.username}` as any)}
            onToggleLike={() => handleToggleLike(review.id)}
            onPressComment={() => router.push(`/album/${review.albumId}` as any)}
            onShare={() => handleShareReview(review)}
          />
        </View>
      );
    },
    [cardMode, handleToggleLike, handleShareReview]
  );

  const renderReviewSeparator = useCallback(
    () =>
      cardMode === 'social' ? (
        <View
          style={[
            styles.feedDivider,
            { backgroundColor: colors.border, marginHorizontal: -14 },
          ]}
        />
      ) : (
        <View style={{ height: 12 }} />
      ),
    [cardMode, colors.border]
  );

  const reviewKeyExtractor = useCallback(
    (item: { review: CommunityReviewCardItem; postItem: FeedPostItem }) =>
      item.review.id,
    []
  );

  if (isInitialLoading && allReviews.length === 0) {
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

  const communityListHeader = (
    <View style={{ gap: 16, marginBottom: cardMode === 'social' ? 4 : 12 }}>
      {/* Título Principal da Página */}
      <PageHeader title={t('communities.title')} />
      {/* 1. Barra de Busca de Reviews e Álbuns */}
      <View style={styles.topSearchContainer}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Search size={18} color={colors.mutedForeground} />
          <TextInput
            placeholder={t('communities.searchPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            value={searchTerm}
            onChangeText={setSearchTerm}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {searchTerm.length > 0 && (
            <TouchableOpacity onPress={() => setSearchTerm('')}>
              <X size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {isSearchingAlbums && searchTerm.trim().length >= 2 && (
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

      {/* 2. Filtros da Comunidade */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtersScrollRow}
      >
        <TouchableOpacity
          onPress={() => {
            setFilter('all');
            setSelectedAlbumId(null);
          }}
          style={[
            styles.filterChip,
            {
              backgroundColor:
                filter === 'all' && !selectedAlbumId
                  ? colors.primary
                  : colors.card,
              borderColor:
                filter === 'all' && !selectedAlbumId
                  ? colors.primary
                  : colors.border,
            },
          ]}
          activeOpacity={0.8}
        >
          <Sparkles
            size={13}
            color={filter === 'all' && !selectedAlbumId ? '#fff' : colors.mutedForeground}
          />
          <Text
            style={[
              styles.filterChipText,
              {
                color:
                  filter === 'all' && !selectedAlbumId
                    ? '#fff'
                    : colors.foreground,
              },
            ]}
          >
            {tr('Todas as reviews')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setFilter('recent');
            setSelectedAlbumId(null);
          }}
          style={[
            styles.filterChip,
            {
              backgroundColor:
                filter === 'recent' && !selectedAlbumId
                  ? colors.primary
                  : colors.card,
              borderColor:
                filter === 'recent' && !selectedAlbumId
                  ? colors.primary
                  : colors.border,
            },
          ]}
          activeOpacity={0.8}
        >
          <Clock
            size={13}
            color={
              filter === 'recent' && !selectedAlbumId
                ? '#fff'
                : colors.mutedForeground
            }
          />
          <Text
            style={[
              styles.filterChipText,
              {
                color:
                  filter === 'recent' && !selectedAlbumId
                    ? '#fff'
                    : colors.foreground,
              },
            ]}
          >
            {tr('Últimas postadas')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setFilter('top_rated');
            setSelectedAlbumId(null);
          }}
          style={[
            styles.filterChip,
            {
              backgroundColor:
                filter === 'top_rated' && !selectedAlbumId
                  ? colors.primary
                  : colors.card,
              borderColor:
                filter === 'top_rated' && !selectedAlbumId
                  ? colors.primary
                  : colors.border,
            },
          ]}
          activeOpacity={0.8}
        >
          <Award
            size={13}
            color={
              filter === 'top_rated' && !selectedAlbumId
                ? '#fff'
                : colors.mutedForeground
            }
          />
          <Text
            style={[
              styles.filterChipText,
              {
                color:
                  filter === 'top_rated' && !selectedAlbumId
                    ? '#fff'
                    : colors.foreground,
              },
            ]}
          >
            {tr('Melhores notas')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setFilter('popular');
            setSelectedAlbumId(null);
          }}
          style={[
            styles.filterChip,
            {
              backgroundColor:
                filter === 'popular' && !selectedAlbumId
                  ? colors.primary
                  : colors.card,
              borderColor:
                filter === 'popular' && !selectedAlbumId
                  ? colors.primary
                  : colors.border,
            },
          ]}
          activeOpacity={0.8}
        >
          <Flame
            size={13}
            color={
              filter === 'popular' && !selectedAlbumId
                ? '#fff'
                : colors.mutedForeground
            }
          />
          <Text
            style={[
              styles.filterChipText,
              {
                color:
                  filter === 'popular' && !selectedAlbumId
                    ? '#fff'
                    : colors.foreground,
              },
            ]}
          >
            {tr('Mais curtidas')}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* 3. Resultados da Busca de Álbuns / Comunidades */}
      {searchTerm.trim().length >= 2 && (
        <View style={styles.albumSearchResultsSection}>
          <View style={styles.sectionHeaderRow}>
            <Search size={15} color={colors.primary} />
            <Text style={[styles.sectionHeading, { color: colors.foreground }]}>
              {tr('Álbuns e Comunidades')}
            </Text>
            {isSearchingAlbums && (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: 4 }} />
            )}
          </View>

          {!isSearchingAlbums && searchedAlbums.length === 0 ? (
            <View
              style={[
                styles.emptyCommunitiesHint,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={{ fontSize: 12.5, color: colors.mutedForeground }}>
                {t('search.noResults')} (&ldquo;{searchTerm.trim()}&rdquo;)
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {searchedAlbums.map((alb) => {
                const existingCommunity =
                  communityLookup.byId.get(alb.id) ||
                  communityLookup.byKey.get(
                    `${communityLookup.norm(alb.title)}::${communityLookup.norm(alb.artist?.name || '')}`
                  );
                const targetAlbumId = existingCommunity?.albumId || alb.id;
                const cover = existingCommunity?.cover || alb.cover_medium || alb.cover_big || '';

                return (
                  <View
                    key={alb.id}
                    style={[
                      styles.searchAlbumCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <CoverImage
                      uri={cover}
                      style={styles.searchAlbumCover}
                      quality="low"
                      albumTitle={alb.title}
                      albumArtist={alb.artist?.name}
                    />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text
                        style={{ fontSize: 13.5, fontWeight: '800', color: colors.foreground }}
                      >
                        {alb.title}
                      </Text>
                      <Text
                        style={{ fontSize: 11.5, color: colors.mutedForeground }}
                      >
                        {alb.artist?.name || 'Artista'}
                      </Text>
                      {existingCommunity ? (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                          {existingCommunity.commentsCount}{' '}
                          {existingCommunity.commentsCount === 1 ? tr('comentário') : tr('comentários')} •{' '}
                          {t('communities.members', { count: existingCommunity.membersCount })}
                        </Text>
                      ) : (
                        <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                          {tr('Ainda sem comunidade ativa')}
                        </Text>
                      )}
                    </View>

                    <TouchableOpacity
                      onPress={() =>
                        router.push({
                          pathname: '/community/[albumId]',
                          params: {
                            albumId: targetAlbumId,
                            title: existingCommunity?.title || alb.title,
                            artist: existingCommunity?.artistName || alb.artist?.name || 'Artista',
                            cover,
                          },
                        } as any)
                      }
                      activeOpacity={0.85}
                      style={[
                        styles.searchAlbumActionBtn,
                        existingCommunity
                          ? {
                              backgroundColor: `${colors.primary}18`,
                              borderColor: `${colors.primary}45`,
                            }
                          : {
                              backgroundColor: colors.primary,
                              borderColor: colors.primary,
                            },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: existingCommunity ? colors.primary : '#fff',
                        }}
                        numberOfLines={2}
                      >
                        {existingCommunity
                          ? tr('Ver comunidade')
                          : tr('Iniciar discussão na comunidade')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* 4. Comunidades dos álbuns (formato circular com nome abaixo — somente comunidades criadas) */}
      <View style={styles.albumFilterSection}>
        <View style={styles.sectionHeaderRow}>
          <Users size={16} color={colors.primary} />
          <Text style={[styles.sectionHeading, { color: colors.foreground, flex: 1 }]}>
            {tr('Comunidades dos álbuns')}
          </Text>
          {uniqueAlbumCommunities.length > 0 && (
            <TouchableOpacity
              onPress={() => router.push('/communities' as any)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
              activeOpacity={0.75}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary }}>
                {tr('Ver todas')}
              </Text>
              <ChevronRight size={14} color={colors.primary} />
            </TouchableOpacity>
          )}
          {Boolean(selectedAlbumId) && (
            <TouchableOpacity
              onPress={() => setSelectedAlbumId(null)}
              style={styles.clearAlbumFilterBtn}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                {tr('Todas as comunidades')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {uniqueAlbumCommunities.length === 0 ? (
          <View
            style={[
              styles.emptyCommunitiesHint,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={{ fontSize: 12.5, color: colors.mutedForeground, textAlign: 'center' }}>
              {tr('Nenhuma comunidade de álbum criada ainda. Busque um álbum acima para iniciar a primeira discussão!')}
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.circleCommunitiesRow}
          >
            {uniqueAlbumCommunities.slice(0, 8).map((alb) => (
              <TouchableOpacity
                key={alb.albumId}
                onPress={() =>
                  router.push({
                    pathname: '/community/[albumId]',
                    params: {
                      albumId: alb.albumId,
                      title: alb.title,
                      artist: alb.artistName,
                      cover: alb.cover,
                    },
                  } as any)
                }
                style={styles.circleCommunityItem}
                activeOpacity={0.82}
              >
                <View
                  style={[
                    styles.circleCommunityRing,
                    { borderColor: `${colors.primary}70`, backgroundColor: colors.card },
                  ]}
                >
                  <CoverImage
                    uri={alb.cover}
                    style={styles.circleCommunityCover}
                    quality="thumb"
                    albumTitle={alb.title}
                    albumArtist={alb.artistName}
                  />
                </View>
                <Text
                  style={[styles.circleCommunityTitle, { color: colors.foreground }]}
                >
                  {alb.title}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      {/* 4. Cabeçalho da Lista de Reviews da Comunidade */}
      <View style={styles.sectionHeaderRow}>
        <MessageSquare size={16} color={colors.primary} />
        <Text style={[styles.sectionHeading, { color: colors.foreground }]}>
          {selectedAlbumId
            ? tr('Reviews deste álbum')
            : filter === 'recent'
              ? tr('Últimos reviews postados')
              : filter === 'top_rated'
                ? tr('Reviews com as maiores notas')
                : filter === 'popular'
                  ? tr('Reviews mais curtidas')
                  : tr('Reviews da Comunidade')}
        </Text>
      </View>
    </View>
  );

  return (
    <FlatList
      ref={reviewsListRef}
      data={mappedReviewItems}
      keyExtractor={reviewKeyExtractor}
      renderItem={renderCommunityReviewItem}
      ItemSeparatorComponent={renderReviewSeparator}
      ListHeaderComponent={communityListHeader}
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        { paddingTop: Math.max(insets.top, 16) },
      ]}
      showsVerticalScrollIndicator={false}
      onScroll={handleTabBarScroll}
      scrollEventThrottle={32}
      keyboardShouldPersistTaps="handled"
      onEndReached={handleLoadMoreReviews}
      onEndReachedThreshold={0.6}
      initialNumToRender={5}
      maxToRenderPerBatch={4}
      updateCellsBatchingPeriod={50}
      windowSize={5}
      removeClippedSubviews={Platform.OS !== 'web'}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      ListEmptyComponent={
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <MessageSquare size={38} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            {selectedAlbumId
              ? tr('Esta comunidade ainda está vazia. Ela será criada assim que alguém publicar o primeiro comentário sobre este álbum.')
              : tr('Nenhuma review encontrada com os filtros selecionados.')}
          </Text>
        </View>
      }
      ListFooterComponent={
        visibleCount < filteredReviews.length ? (
          <TouchableOpacity
            onPress={() => setVisibleCount((prev) => prev + 10)}
            style={[
              styles.loadMoreBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                marginTop: 12,
              },
            ]}
            activeOpacity={0.8}
          >
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '800',
                color: colors.foreground,
              }}
            >
              {tr('Carregar mais avaliações (+10)')}
            </Text>
            <ChevronDown size={16} color={colors.foreground} />
          </TouchableOpacity>
        ) : undefined
      }
    />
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
  topSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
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
  filtersScrollRow: {
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  albumFilterSection: {
    gap: 10,
  },
  albumSearchResultsSection: {
    gap: 10,
  },
  emptyCommunitiesHint: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  searchAlbumCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  searchAlbumCover: {
    width: 52,
    height: 52,
    borderRadius: 12,
  },
  searchAlbumActionBtn: {
    maxWidth: 132,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCommunitiesRow: {
    gap: 14,
    paddingVertical: 4,
  },
  circleCommunityItem: {
    width: 82,
    alignItems: 'center',
    gap: 6,
  },
  circleCommunityRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCommunityCover: {
    width: 68,
    height: 68,
    borderRadius: 34,
  },
  circleCommunityTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 14.5,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
  },
  clearAlbumFilterBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  albumFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 6,
    paddingRight: 12,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: 190,
  },
  albumFilterCover: {
    width: 32,
    height: 32,
    borderRadius: 7,
  },
  albumFilterTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  albumFilterMeta: {
    fontSize: 10.5,
  },
  reviewsListContainer: {
    gap: 12,
  },
  socialReviewsWrapper: {
    marginHorizontal: -14,
    gap: 0,
  },
  feedDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  emptyCard: {
    padding: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  reviewCard: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  reviewCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  userNameText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  timeAgoText: {
    fontSize: 11,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  ratingBadgeText: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  reviewCommentText: {
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '400',
    fontStyle: 'italic',
  },
  albumAttachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  albumAttachmentCover: {
    width: 42,
    height: 42,
    borderRadius: 8,
  },
  albumAttachmentTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  albumAttachmentArtist: {
    fontSize: 11,
  },
  cardActionsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingTop: 4,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  loadMoreBtn: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 6,
  },
});
