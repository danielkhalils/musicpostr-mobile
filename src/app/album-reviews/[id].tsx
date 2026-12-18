import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Users } from 'lucide-react-native';
import { PageHeader } from '@/components/PageHeader';
import { FeedPostCard } from '@/components/FeedPostCard';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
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

  const { colors } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { mode: cardMode } = useActivityCardMode();

  const [albumTitle, setAlbumTitle] = useState<string>(String(title || 'Álbum'));
  const [artistName, setArtistName] = useState<string>(String(artist || 'Artista'));
  const [albumCover, setAlbumCover] = useState<string>(String(cover || ''));
  const [friendReviews, setFriendReviews] = useState<AlbumUserReview[]>([]);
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

      const friendUsernameSet = new Set(
        friendsData.map((f) => f.username.toLowerCase().trim())
      );

      if (dbAlbum) {
        setAlbumTitle(dbAlbum.title || String(title || 'Álbum'));
        setArtistName(dbAlbum.artist?.name || String(artist || 'Artista'));
        setAlbumCover(
          dbAlbum.cover_big || dbAlbum.cover_medium || String(cover || '')
        );

        const onlyFriends = (dbAlbum.reviews || [])
          .filter(
            (r) =>
              Boolean(r.username) &&
              friendUsernameSet.has(String(r.username).toLowerCase().trim())
          )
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
    loadFriendReviews();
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

  const mappedItems = useMemo(
    () =>
      friendReviews.map((rev) => {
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
    [friendReviews, albumTitle, artistName, albumCover, id]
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
      <View style={cardMode === 'social' ? { marginHorizontal: -14 } : undefined}>
        <FeedPostCard
          item={item.postItem}
          cardMode={cardMode}
          variant={cardMode === 'social' ? 'flat' : 'card'}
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

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={isLoading ? [] : mappedItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ItemSeparatorComponent={renderSeparator}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.container,
          { paddingTop: Math.max(insets.top, 16) },
        ]}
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
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <PageHeader
              title="Avaliações dos Amigos"
              subtitle={`${albumTitle} • ${artistName}`}
              onBack={() => safeGoBack(`/album/${id}`)}
              backLabel="Voltar ao Álbum"
            />
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.card, borderColor: colors.border },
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
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 40,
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
