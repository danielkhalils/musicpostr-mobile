import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  View,
  Text,
  StyleSheet,
} from 'react-native';
import { router } from 'expo-router';
import { safeGoBack } from '@/utils/navigation';
import { INFINITE_PAGE_SIZE } from '@/utils/pagination';
import { Music } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { showDynamicToast } from '@/context/ToastContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '@/components/PageHeader';
import { FeedPostCard } from '@/components/FeedPostCard';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
import {
  type FeedPostItem,
  type MyReviewRecord,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  getUserReviews,
  deleteReviewFromSupabase,
} from '@/services/profile.service';

export default function MyReviewsScreen() {
  const { colors } = useAppTheme();
  const { t, tr } = useSettings();
  const { user, profile: authProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const { mode: cardMode } = useActivityCardMode();
  const [reviews, setReviews] = useState<MyReviewRecord[]>([]);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(INFINITE_PAGE_SIZE);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (!user) {
          setReviews([]);
          return;
        }
        const data = await getUserReviews({ userId: user.id });
        if (active) setReviews(data);
      } finally {
        if (active) setIsLoading(false);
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
  }, [user]);

  const executeDelete = useCallback(
    async (id: string) => {
      if (deletingReviewId) return;
      setDeletingReviewId(id);
      try {
        const ok = user ? await deleteReviewFromSupabase(id, user.id) : true;
        if (ok) {
          setReviews((prev) => prev.filter((r) => r.id !== id));
          showDynamicToast({
            title: tr('Avaliação excluída'),
            type: 'info',
          });
        } else {
          showDynamicToast({
            title: tr('Erro ao excluir'),
            subtitle: tr('Não foi possível excluir esta avaliação. Tente novamente.'),
            type: 'error',
          });
        }
      } finally {
        setDeletingReviewId(null);
      }
    },
    [deletingReviewId, user, tr]
  );

  const handleDelete = useCallback(
    (id: string, albumTitle?: string) => {
      if (deletingReviewId) return;
      const message = albumTitle
        ? `Tem certeza que deseja excluir sua avaliação de "${albumTitle}"? Ela também será removida da timeline.`
        : 'Tem certeza que deseja excluir esta avaliação? Ela também será removida da timeline.';

      if (Platform.OS === 'web') {
        const confirmed = typeof window !== 'undefined' && window.confirm(message);
        if (confirmed) {
          executeDelete(id);
        }
        return;
      }

      Alert.alert('Excluir avaliação', message, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => executeDelete(id),
        },
      ]);
    },
    [deletingReviewId, executeDelete]
  );

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) =>
      prev < reviews.length
        ? Math.min(reviews.length, prev + INFINITE_PAGE_SIZE)
        : prev
    );
  }, [reviews.length]);

  const mappedReviews = useMemo(
    () =>
      reviews.slice(0, visibleCount).map((rev) => ({
        rev,
        postItem: {
          id: rev.id,
          userId: user?.id,
          activityType: 'review' as const,
          friendName: authProfile?.full_name || authProfile?.username || 'Você',
          friendUsername: authProfile?.username || 'user',
          friendAvatar: authProfile?.avatar_url || '',
          albumTitle: rev.albumTitle,
          artistName: rev.artistName,
          albumCover: rev.coverUrl,
          albumId: rev.albumId,
          rating: rev.rating,
          comment: rev.comment,
          favoriteTrack: rev.favoriteTrack,
          timeAgo: rev.date,
          likesCount: rev.likesCount ?? 0,
          isLiked: false,
          isEdited: rev.isEdited,
          comments: [],
        } as FeedPostItem,
      })),
    [reviews, visibleCount, user?.id, authProfile?.full_name, authProfile?.username, authProfile?.avatar_url]
  );

  const renderMyReviewItem = useCallback(
    ({ item }: { item: { rev: MyReviewRecord; postItem: FeedPostItem } }) => {
      const { rev, postItem } = item;
      return (
        <View style={cardMode === 'social' ? { marginHorizontal: -14 } : undefined}>
          <FeedPostCard
            item={postItem}
            cardMode={cardMode}
            variant={cardMode === 'social' ? 'flat' : 'card'}
            commentsCount={rev.commentsCount ?? 0}
            onPressTarget={() => router.push(`/album/${rev.albumId}` as any)}
            onPressComment={() => router.push(`/album/${rev.albumId}` as any)}
            onDelete={() => handleDelete(rev.id, rev.albumTitle)}
            isDeleting={deletingReviewId === rev.id}
          />
        </View>
      );
    },
    [cardMode, deletingReviewId, handleDelete]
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
    (item: { rev: MyReviewRecord; postItem: FeedPostItem }) => item.rev.id,
    []
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={isLoading && reviews.length === 0 ? [] : mappedReviews}
        keyExtractor={keyExtractor}
        renderItem={renderMyReviewItem}
        ItemSeparatorComponent={renderSeparator}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.container,
          { paddingTop: Math.max(insets.top, 16) },
        ]}
        showsVerticalScrollIndicator={false}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        removeClippedSubviews={Platform.OS !== 'web'}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <PageHeader
              title={t('myReviews.title')}
              subtitle={t('myReviews.subtitle')}
              onBack={() => safeGoBack('/(tabs)/profile')}
              backLabel={t('settings.backToProfile')}
            />
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={{ flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Music size={42} color={colors.mutedForeground} />
              <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                {tr('Você ainda não publicou nenhuma avaliação.')}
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
    paddingBottom: 36,
    gap: 14,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerBlock: {
    gap: 4,
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '900',
  },
  pageSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  emptyBox: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  reviewCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    gap: 12,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  titleScoreRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  albumTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  scoreBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  commentText: {
    fontSize: 12.5,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
});
