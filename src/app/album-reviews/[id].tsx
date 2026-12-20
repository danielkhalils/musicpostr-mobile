import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Disc, Star, Users } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { optimizeCoverUrl } from '@/services/coverArt.service';
import { FeedPostCard } from '@/components/FeedPostCard';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
import { formatRating } from '@/utils/rating';
import { safeGoBack } from '@/utils/navigation';
import {
  type AlbumUserReview,
  type FeedPostItem,
  getFallbackImageUrl,
} from '@/services/musicBrainz.service';
import {
  getAlbumFromSupabase,
  toggleReviewLikeInSupabase,
} from '@/services/catalog.service';
import { getUserFriends } from '@/services/profile.service';

export default function AlbumFriendReviewsScreen() {
  const { id, title, artist, cover } = useLocalSearchParams<{
    id: string;
    title?: string;
    artist?: string;
    cover?: string;
  }>();

  const { colors, isDark } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { mode: cardMode } = useActivityCardMode();

  const [albumTitle, setAlbumTitle] = useState<string>(String(title || 'Álbum'));
  const [artistName, setArtistName] = useState<string>(String(artist || 'Artista'));
  const [albumCover, setAlbumCover] = useState<string>(String(cover || ''));
  const [releaseYear, setReleaseYear] = useState<string>('');
  const [genreName, setGenreName] = useState<string>('');
  const [friendReviews, setFriendReviews] = useState<AlbumUserReview[]>([]);
  const [sortMode, setSortMode] = useState<'popular' | 'recent'>('popular');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadFriendReviews = useCallback(async () => {
    const albumId = String(id || '').trim();
    if (!albumId) {
      setIsLoading(false);
      return;
    }

    try {
      const [dbAlbum, friendsData] = await Promise.all([
        getAlbumFromSupabase(albumId, user?.id),
        user?.id ? getUserFriends({ userId: user.id }) : Promise.resolve([]),
      ]);

      const friendIdSet = new Set(
        friendsData.map((f) => String(f.id)).filter(Boolean)
      );
      const friendUsernameSet = new Set(
        friendsData
          .map((f) => String(f.username || '').replace(/^@/, '').toLowerCase().trim())
          .filter(Boolean)
      );

      if (dbAlbum) {
        setAlbumTitle(dbAlbum.title || String(title || 'Álbum'));
        setArtistName(dbAlbum.artist?.name || String(artist || 'Artista'));
        setAlbumCover(
          dbAlbum.cover_big || dbAlbum.cover_medium || String(cover || '')
        );
        setReleaseYear(
          dbAlbum.release_date ? String(dbAlbum.release_date).slice(0, 4) : ''
        );
        setGenreName(dbAlbum.genreName || '');

        const onlyFriends = (dbAlbum.reviews || [])
          .filter((r) => {
            const byId = Boolean(r.userId) && friendIdSet.has(String(r.userId));
            const normUser = String(r.username || '')
              .replace(/^@/, '')
              .toLowerCase()
              .trim();
            const byUsername = Boolean(normUser) && friendUsernameSet.has(normUser);
            return byId || byUsername;
          })
          .sort((a, b) => {
            const scoreA = (a.likes || 0) + (a.commentsCount || 0) * 2;
            const scoreB = (b.likes || 0) + (b.commentsCount || 0) * 2;
            return scoreB - scoreA;
          });

        setFriendReviews(onlyFriends);
      } else {
        setFriendReviews([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [id, user?.id, title, artist, cover]);

  useEffect(() => {
    void loadFriendReviews();
  }, [loadFriendReviews]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadFriendReviews();
    } finally {
      setRefreshing(false);
    }
  }, [loadFriendReviews]);

  const handleToggleLike = useCallback(
    async (reviewId: string) => {
      const target = friendReviews.find((r) => String(r.id) === reviewId);
      if (!target) return;
      if (user?.id && target.userId && target.userId === user.id) return;
      const prevLiked = Boolean(target.likedByMe);

      setFriendReviews((prev) =>
        prev.map((r) =>
          String(r.id) === reviewId
            ? {
                ...r,
                likedByMe: !prevLiked,
                likes: Math.max(
                  0,
                  prevLiked ? (r.likes || 0) - 1 : (r.likes || 0) + 1
                ),
              }
            : r
        )
      );

      if (user?.id) {
        await toggleReviewLikeInSupabase(reviewId, user.id, prevLiked);
      }
    },
    [friendReviews, user?.id]
  );

  const sortedFriendReviews = useMemo(() => {
    const list = [...friendReviews];
    if (sortMode === 'recent') {
      return list;
    }
    return list.sort((a, b) => {
      const scoreA = (a.likes || 0) + (a.commentsCount || 0) * 2;
      const scoreB = (b.likes || 0) + (b.commentsCount || 0) * 2;
      return scoreB - scoreA;
    });
  }, [friendReviews, sortMode]);

  const mappedItems = useMemo(
    () =>
      sortedFriendReviews.map((rev) => {
        const authorTag = rev.username || rev.user;
        const reviewId = String(rev.id);
        const postItem: FeedPostItem = {
          id: reviewId,
          userId: rev.userId,
          activityType: 'review',
          friendName: rev.user,
          friendUsername: authorTag,
          friendAvatar: rev.avatar || getFallbackImageUrl(rev.user),
          albumTitle,
          artistName,
          albumCover,
          albumId: String(id || ''),
          rating: rev.rating,
          comment: rev.comment,
          favoriteTrack: rev.favoriteTrack,
          timeAgo: rev.date || 'Recente',
          likesCount: rev.likes || 0,
          isLiked: Boolean(rev.likedByMe),
          comments: [],
        };
        return { rev, postItem, reviewId, authorTag };
      }),
    [sortedFriendReviews, albumTitle, artistName, albumCover, id]
  );

  const friendsRated = useMemo(
    () => friendReviews.filter((r) => Number(r.rating) > 0),
    [friendReviews]
  );
  const friendsAverage = useMemo(
    () =>
      friendsRated.length > 0
        ? friendsRated.reduce((acc, r) => acc + Number(r.rating), 0) / friendsRated.length
        : null,
    [friendsRated]
  );

  const renderItem = useCallback(
    ({
      item,
    }: {
      item: {
        rev: AlbumUserReview;
        postItem: FeedPostItem;
        reviewId: string;
        authorTag: string;
      };
    }) => (
      <View style={cardMode === 'social' ? undefined : styles.cardPad}>
        <FeedPostCard
          item={item.postItem}
          cardMode={cardMode}
          variant="card"
          translucent
          commentsCount={item.rev.commentsCount ?? 0}
          onPressAuthor={() => {
            if (item.authorTag) {
              router.push(`/user/${item.authorTag}` as any);
            }
          }}
          onPressTarget={() => {
            if (item.authorTag) {
              router.push(`/user/${item.authorTag}` as any);
            }
          }}
          onToggleLike={() => handleToggleLike(item.reviewId)}
        />
      </View>
    ),
    [cardMode, handleToggleLike]
  );

  const renderSeparator = useCallback(
    () =>
      cardMode === 'social' ? (
        <View
          style={{
            height: StyleSheet.hairlineWidth,
            width: '100%',
            backgroundColor: colors.border,
          }}
        />
      ) : (
        <View style={{ height: 12 }} />
      ),
    [cardMode, colors.border]
  );

  const keyExtractor = useCallback(
    (item: { reviewId: string }) => item.reviewId,
    []
  );

  const ambientCoverUri = albumCover
    ? optimizeCoverUrl(albumCover, 'thumb') || albumCover
    : undefined;

  const friendsScoreColor =
    friendsAverage !== null && friendsAverage >= 8.5
      ? '#10b981'
      : friendsAverage !== null && friendsAverage >= 7
        ? '#84cc16'
        : friendsAverage !== null && friendsAverage >= 5
          ? '#eab308'
          : friendsAverage !== null && friendsAverage > 0
            ? '#f97316'
            : colors.primary;

  const compactHeroHeader = (
    <View>
      {/* Hero Compacto (usa o fundo ambiente contínuo da tela inteira, sem linha de corte) */}
      <View style={styles.compactHeroWrapper}>
        <View
          style={[
            styles.compactHeroContent,
            { paddingTop: Math.max(insets.top + 52, 62) },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => id && router.push(`/album/${id}` as any)}
            style={styles.compactCoverShadow}
          >
            <CoverImage
              uri={albumCover}
              style={styles.compactCover}
              quality="medium"
              albumTitle={albumTitle}
              albumArtist={artistName}
            />
          </TouchableOpacity>

          <View style={styles.compactHeroInfo}>
            <View
              style={[
                styles.communityBadge,
                {
                  backgroundColor: isDark
                    ? 'rgba(15, 15, 20, 0.44)'
                    : 'rgba(255, 255, 255, 0.72)',
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.14)'
                    : 'rgba(9, 9, 11, 0.10)',
                },
              ]}
            >
              <Users size={10} color={colors.primary} />
              <Text style={[styles.communityBadgeText, { color: colors.primary }]}>
                {tr('AVALIAÇÕES DOS AMIGOS')}
              </Text>
            </View>

            <Text
              style={[
                styles.compactAlbumTitle,
                {
                  color: colors.foreground,
                  textShadowColor: isDark
                    ? 'rgba(0, 0, 0, 0.65)'
                    : 'rgba(255, 255, 255, 0.85)',
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 6,
                },
              ]}
            >
              {albumTitle}
            </Text>

            <Text
              style={[
                styles.compactAlbumArtist,
                {
                  color: isDark
                    ? 'rgba(250, 250, 250, 0.86)'
                    : 'rgba(9, 9, 11, 0.78)',
                  textShadowColor: isDark
                    ? 'rgba(0, 0, 0, 0.55)'
                    : 'rgba(255, 255, 255, 0.8)',
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 4,
                },
              ]}
            >
              {artistName}
              {releaseYear ? ` • ${releaseYear}` : ''}
              {genreName ? ` • ${genreName}` : ''}
            </Text>

            <View style={styles.compactStatsRow}>
              <View
                style={[
                  styles.compactStatPill,
                  {
                    backgroundColor: isDark
                      ? 'rgba(15, 15, 20, 0.48)'
                      : 'rgba(255, 255, 255, 0.72)',
                    borderColor: isDark
                      ? 'rgba(255, 255, 255, 0.14)'
                      : 'rgba(9, 9, 11, 0.10)',
                  },
                ]}
              >
                <Users size={11} color={colors.primary} />
                <Text style={[styles.compactStatText, { color: colors.foreground }]}>
                  {friendReviews.length}{' '}
                  {friendReviews.length === 1 ? tr('avaliação') : tr('avaliações')}
                </Text>
              </View>
              {friendsAverage !== null && (
                <View
                  style={[
                    styles.compactStatPill,
                    {
                      backgroundColor: isDark
                        ? 'rgba(15, 15, 20, 0.48)'
                        : 'rgba(255, 255, 255, 0.72)',
                      borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.14)'
                        : 'rgba(9, 9, 11, 0.10)',
                    },
                  ]}
                >
                  <Star size={11} color="#f59e0b" fill="#f59e0b" />
                  <Text style={[styles.compactStatText, { color: colors.foreground }]}>
                    {formatRating(friendsAverage)}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Card Nota dos Amigos (translúcido e clicável para avaliar) */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => id && router.push(`/album/${id}` as any)}
        style={[
          styles.friendsScoreCard,
          {
            backgroundColor: isDark
              ? 'rgba(15, 15, 20, 0.44)'
              : 'rgba(255, 255, 255, 0.72)',
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(9, 9, 11, 0.10)',
          },
        ]}
      >
        <View
          style={[
            styles.friendsScoreCircle,
            {
              backgroundColor: `${friendsScoreColor}16`,
              borderColor: friendsScoreColor,
            },
          ]}
        >
          <Text style={[styles.friendsScoreText, { color: friendsScoreColor }]}>
            {friendsAverage !== null ? formatRating(friendsAverage) : '—'}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.friendsScoreLabel, { color: colors.foreground }]}>
            {t('album.friendsScore')}
          </Text>
          <Text style={[styles.friendsScoreSub, { color: colors.mutedForeground }]}>
            {friendsRated.length > 0
              ? tr(`Baseada em ${friendsRated.length} ${
                  friendsRated.length === 1 ? 'avaliação' : 'avaliações'
                }`)
              : t('album.noFriendsRated')}
          </Text>
        </View>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: `${colors.primary}18`,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
            {tr('Avaliar')}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Cabeçalho da Lista + Filtros de ordenação (idêntico à comunidade) */}
      <View style={styles.sectionHeadingRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <Users size={14} color={colors.primary} />
          <Text style={[styles.sectionHeading, { color: colors.foreground }]}>
            {tr('Avaliações')}
          </Text>
        </View>
        <View
          style={[
            styles.sortPillsWrap,
            {
              backgroundColor: isDark
                ? 'rgba(15, 15, 20, 0.44)'
                : 'rgba(255, 255, 255, 0.60)',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(9, 9, 11, 0.10)',
            },
          ]}
        >
          {(['popular', 'recent'] as const).map((mode) => {
            const active = sortMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                onPress={() => setSortMode(mode)}
                activeOpacity={0.8}
                style={[
                  styles.sortPill,
                  active && {
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.14)'
                      : 'rgba(255, 255, 255, 0.92)',
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: active ? '800' : '600',
                    color: active ? colors.foreground : colors.mutedForeground,
                  }}
                >
                  {mode === 'popular' ? tr('Populares') : tr('Recentes')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Fundo ambiente contínuo com a cor principal do álbum em toda a tela */}
      {Boolean(ambientCoverUri) && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            overflow: 'hidden',
          }}
        >
          <ExpoImage
            source={{ uri: ambientCoverUri }}
            style={{
              width: '100%',
              height: '100%',
              opacity: isDark ? 0.72 : 0.8,
              transform: [{ scale: 1.35 }],
            }}
            contentFit="cover"
            blurRadius={Platform.OS === 'android' ? 42 : 78}
            cachePolicy="memory-disk"
            allowDownscaling
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(9,9,11,0.22)', 'rgba(9,9,11,0.48)', 'rgba(9,9,11,0.68)']
                : ['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0.58)']
            }
            locations={[0, 0.45, 1]}
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
            }}
          />
        </View>
      )}

      {/* Barra superior flutuante idêntica à tela da comunidade */}
      <View
        style={[styles.floatingHeaderBar, { top: Math.max(insets.top, 10) }]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          onPress={() => safeGoBack(`/album/${id}`)}
          activeOpacity={0.85}
          style={[
            styles.backCircleBtn,
            {
              backgroundColor: isDark
                ? 'rgba(15, 15, 20, 0.56)'
                : 'rgba(255, 255, 255, 0.80)',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(9, 9, 11, 0.12)',
            },
          ]}
          accessibilityLabel={tr('Voltar ao Álbum')}
        >
          <ArrowLeft size={18} color={isDark ? '#fff' : colors.foreground} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => id && router.push(`/album/${id}` as any)}
          activeOpacity={0.85}
          style={[
            styles.openAlbumPillBtn,
            {
              backgroundColor: isDark
                ? 'rgba(15, 15, 20, 0.56)'
                : 'rgba(255, 255, 255, 0.80)',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(9, 9, 11, 0.12)',
            },
          ]}
        >
          <Disc size={13} color={isDark ? '#fff' : colors.foreground} />
          <Text
            style={[
              styles.openAlbumPillText,
              { color: isDark ? '#fff' : colors.foreground },
            ]}
          >
            {tr('Ver álbum')}
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={isLoading ? [] : mappedItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ItemSeparatorComponent={renderSeparator}
        style={{ flex: 1 }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={4}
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
        ListHeaderComponent={compactHeroHeader}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <View style={styles.cardPad}>
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: isDark
                      ? 'rgba(15, 15, 20, 0.46)'
                      : 'rgba(255, 255, 255, 0.72)',
                    borderColor: isDark
                      ? 'rgba(255, 255, 255, 0.12)'
                      : 'rgba(9, 9, 11, 0.10)',
                  },
                ]}
              >
                <Users size={34} color={colors.mutedForeground} />
                <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                  {tr('Nenhuma avaliação de amigos ainda')}
                </Text>
                <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                  {t('album.noFriendsRated')}
                </Text>
              </View>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: 40,
  },
  cardPad: {
    paddingHorizontal: 14,
  },
  floatingHeaderBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 11, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  openAlbumPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 11, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  openAlbumPillText: {
    color: '#fff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  compactHeroWrapper: {
    width: '100%',
    overflow: 'hidden',
    paddingBottom: 16,
  },
  compactHeroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
  },
  compactCoverShadow: {
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  compactCover: {
    width: 88,
    height: 88,
    borderRadius: 14,
  },
  compactHeroInfo: {
    flex: 1,
    gap: 4,
  },
  communityBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  communityBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  compactAlbumTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  compactAlbumArtist: {
    fontSize: 12,
    fontWeight: '600',
  },
  compactStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  compactStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  compactStatText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  friendsScoreCard: {
    marginHorizontal: 14,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  friendsScoreCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendsScoreText: {
    fontSize: 15,
    fontWeight: '900',
  },
  friendsScoreLabel: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  friendsScoreSub: {
    fontSize: 11.5,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 12,
    gap: 8,
  },
  sectionHeading: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  sortPillsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    gap: 2,
  },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  emptyBox: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
});
