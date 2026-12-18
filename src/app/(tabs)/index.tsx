import { FeedPostCard } from '@/components/FeedPostCard';
import { ListeningStoriesBar } from '@/components/ListeningStoriesBar';
import { FeedCommentsModal, FeedShareModal } from '@/components/FeedPostModals';
import { MobileHeader } from '@/components/MobileHeader';
import { ScreenLoader } from '@/components/ScreenLoader';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
import { useTabBarScroll } from '@/hooks/use-tab-bar-scroll';
import { useHeaderVisibility } from '@/context/HeaderVisibilityContext';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import { getProfileByUsername } from '@/services/profile.service';
import { extractProfilePrivacy } from '@/utils/moderation';
import { INFINITE_PAGE_SIZE } from '@/utils/pagination';
import { useAuth } from '@/context/AuthContext';
import {
  consumeTimelineIntroOnce,
  type FeedPostItem,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  getFeedPostsFromSupabase,
  ensureFeedPostInSupabase,
  toggleFeedPostLikeInSupabase,
  addFeedPostCommentInSupabase,
  updateFeedPostCommentInSupabase,
  deleteFeedPostCommentInSupabase,
} from '@/services/catalog.service';
import { AppEvents } from '@/services/storage';
import { router, useFocusEffect } from 'expo-router';
import { Disc, Sparkles, Star, X } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export default function HomeScreen() {
  const { colors } = useAppTheme();
  const { t, tr, triggerHaptic } = useSettings();
  const { user, profile: authProfile } = useAuth();
  const { setIsHeaderVisible } = useHeaderVisibility();
  const { mode: cardMode } = useActivityCardMode();
  const isSocialMode = cardMode === 'social';
  const lastScrollY = useRef(0);
  const feedListRef = useRef<FlatList<FeedPostItem>>(null);
  const handleTabBarScroll = useTabBarScroll();

  useEffect(() => {
    return AppEvents.on('musicpostr:tab-scroll-top:index', () => {
      setIsHeaderVisible(true);
      feedListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
  }, [setIsHeaderVisible]);

  const [feedItems, setFeedItems] = useState<FeedPostItem[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(INFINITE_PAGE_SIZE);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [showTimelineIntro, setShowTimelineIntro] = useState<boolean>(() =>
    consumeTimelineIntroOnce()
  );
  const [refreshing, setRefreshing] = useState(false);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [sharePostItem, setSharePostItem] = useState<FeedPostItem | null>(null);

  const activeCommentPost = useMemo(
    () => feedItems.find((item) => item.id === activeCommentPostId) ?? null,
    [feedItems, activeCommentPostId]
  );

  const feedLoadingRef = useRef(false);
  const lastFeedFetchAtRef = useRef(0);
  const feedDirtyRef = useRef(true);

  const loadFeed = useCallback(async (force = false) => {
    if (!user?.id) {
      setFeedItems([]);
      setIsInitialLoading(false);
      return;
    }
    if (feedLoadingRef.current) return;
    const now = Date.now();
    if (!force && !feedDirtyRef.current && now - lastFeedFetchAtRef.current < 15_000) {
      return;
    }
    feedLoadingRef.current = true;
    feedDirtyRef.current = false;
    try {
      const posts = await getFeedPostsFromSupabase(user.id);
      lastFeedFetchAtRef.current = Date.now();
      setFeedItems(posts);
    } finally {
      feedLoadingRef.current = false;
      setIsInitialLoading(false);
    }
  }, [user?.id]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setVisibleCount(INFINITE_PAGE_SIZE);
      await loadFeed(true);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, [loadFeed]);

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) =>
      prev < feedItems.length
        ? Math.min(feedItems.length, prev + INFINITE_PAGE_SIZE)
        : prev
    );
  }, [feedItems.length]);

  const displayedFeedItems = useMemo(
    () => feedItems.slice(0, visibleCount),
    [feedItems, visibleCount]
  );

  useEffect(() => {
    const unsubscribe = subscribeAlbumsUpdated(() => {
      feedDirtyRef.current = true;
      void loadFeed(true);
      if (consumeTimelineIntroOnce()) {
        setShowTimelineIntro(true);
      }
    });
    return unsubscribe;
  }, [loadFeed]);

  // Carrega no primeiro foco e revalida apenas se passou >15s ou houve atualização
  useFocusEffect(
    useCallback(() => {
      void loadFeed(false);
    }, [loadFeed])
  );

  useEffect(() => {
    if (!showTimelineIntro) return;
    const timer = setTimeout(() => {
      setShowTimelineIntro(false);
    }, 6500);
    return () => clearTimeout(timer);
  }, [showTimelineIntro]);

  useEffect(() => {
    return () => {
      setIsHeaderVisible(true);
    };
  }, [setIsHeaderVisible]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    handleTabBarScroll(event);
    const currentScrollY = event.nativeEvent.contentOffset.y;
    const diff = currentScrollY - lastScrollY.current;

    if (currentScrollY <= 25) {
      setIsHeaderVisible(true);
    } else if (diff > 20 && currentScrollY > 70) {
      setIsHeaderVisible(false);
    } else if (diff < -15) {
      setIsHeaderVisible(true);
    }

    lastScrollY.current = currentScrollY;
  };

  const handleToggleLike = useCallback(
    async (id: string) => {
      const target = feedItems.find((item) => item.id === id);
      if (!target) return;
      if (
        user &&
        target.userId &&
        target.userId === user.id
      ) {
        return;
      }
      triggerHaptic(12);
      const prevLiked = target.isLiked;

      setFeedItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                isLiked: !prevLiked,
                likesCount: Math.max(0, prevLiked ? item.likesCount - 1 : item.likesCount + 1),
              }
            : item
        )
      );

      if (user) {
        const realPostId = await ensureFeedPostInSupabase(target);
        if (!realPostId) return;
        if (realPostId !== id) {
          setFeedItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, id: realPostId } : item))
          );
          setActiveCommentPostId((prev) => (prev === id ? realPostId : prev));
        }
        await toggleFeedPostLikeInSupabase(realPostId, user.id, prevLiked);
      }
    },
    [feedItems, user, triggerHaptic]
  );

  const handleSharePost = useCallback((item: FeedPostItem) => {
    setSharePostItem(item);
  }, []);

  const handleOpenComments = useCallback((id: string) => {
    setActiveCommentPostId(id);
  }, []);

  const handleAddComment = async (
    id: string,
    commentText: string,
    parentCommentId?: string
  ): Promise<boolean> => {
    const text = commentText.trim();
    if (!text) return false;
    if (!user) {
      setActiveCommentPostId(null);
      router.push('/login' as any);
      return false;
    }

    const target = feedItems.find((item) => item.id === id);
    if (!target) return false;

    // Respeita configuração de privacidade de quem pode comentar nas reviews do autor
    if (
      target.friendUsername &&
      target.friendUsername.toLowerCase() !== (authProfile?.username || '').toLowerCase()
    ) {
      const authorProfile = await getProfileByUsername(target.friendUsername);
      if (authorProfile) {
        const privacy = extractProfilePrivacy(authorProfile.socials);
        if (privacy.whoCanComment === 'nobody') {
          Alert.alert(t('settings.hub.privacy.title'), t('privacy.commentsRestricted'));
          return false;
        }
      }
    }

    const realPostId = await ensureFeedPostInSupabase(target);
    if (!realPostId) return false;

    const authorName = authProfile?.full_name || authProfile?.username || 'Usuário';
    const authorAvatar = authProfile?.avatar_url || '';

    const created = await addFeedPostCommentInSupabase({
      postId: realPostId,
      userId: user.id,
      author: authorName,
      avatar: authorAvatar,
      text,
      parentCommentId,
    });

    if (created) {
      setFeedItems((prev) =>
        prev.map((item) =>
          item.id === id || item.id === realPostId
            ? {
                ...item,
                id: realPostId,
                comments: [...item.comments, created],
              }
            : item
        )
      );
      if (realPostId !== id) {
        setActiveCommentPostId((prev) => (prev === id ? realPostId : prev));
      }
      showDynamicToast({
        title: parentCommentId
          ? tr('Resposta publicada')
          : tr('Comentário publicado'),
        subtitle: target.albumTitle || target.artistName,
        type: 'success',
        imageUri: target.albumCover || undefined,
      });
      return true;
    }
    return false;
  };

  const handleEditComment = async (
    postId: string,
    commentId: string,
    newText: string
  ): Promise<boolean> => {
    const trimmed = newText.trim();
    if (!trimmed) return false;
    const ok = await updateFeedPostCommentInSupabase(commentId, trimmed);
    if (ok) {
      setFeedItems((prev) =>
        prev.map((item) =>
          item.id === postId
            ? {
                ...item,
                comments: item.comments.map((c) =>
                  c.id === commentId
                    ? { ...c, text: trimmed, isEdited: true }
                    : c
                ),
              }
            : item
        )
      );
      showDynamicToast({
        title: tr('Comentário editado'),
        type: 'success',
      });
    }
    return ok;
  };

  const executeDeleteComment = async (postId: string, commentId: string) => {
    if (deletingCommentId) return;
    setDeletingCommentId(commentId);
    try {
      const ok = await deleteFeedPostCommentInSupabase(commentId);
      if (ok) {
        setFeedItems((prev) =>
          prev.map((item) =>
            item.id === postId
              ? {
                  ...item,
                  comments: item.comments.filter(
                    (c) => c.id !== commentId && c.parentCommentId !== commentId
                  ),
                }
              : item
          )
        );
        showDynamicToast({
          title: tr('Comentário excluído'),
          type: 'info',
        });
      } else {
        showDynamicToast({
          title: tr('Erro ao excluir comentário'),
          subtitle: tr('Não foi possível excluir este comentário. Tente novamente.'),
          type: 'error',
        });
      }
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    if (deletingCommentId) return;
    const message = 'Tem certeza que deseja excluir este comentário?';
    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm(message);
      if (confirmed) {
        executeDeleteComment(postId, commentId);
      }
      return;
    }

    Alert.alert('Excluir comentário', message, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => executeDeleteComment(postId, commentId),
      },
    ]);
  };

  const renderFeedItem = useCallback(
    ({ item }: { item: FeedPostItem }) => {
      const isArtistActivity =
        item.activityType === 'follow_idol' ||
        item.activityType === 'superfan';
      const targetRoute = isArtistActivity
        ? `/artist/${item.artistId || ''}`
        : `/album/${item.albumId}`;
      const authorRoute =
        item.friendUsername === 'anabeat' ||
        (authProfile?.username &&
          item.friendUsername.toLowerCase() ===
            authProfile.username.toLowerCase())
          ? '/(tabs)/profile'
          : `/user/${item.friendUsername}`;
      const canShare = Boolean(
        item.activityType !== 'follow_idol' &&
          user &&
          ((item.userId && item.userId === user.id) ||
            (authProfile?.username &&
              item.friendUsername.toLowerCase() ===
                authProfile.username.toLowerCase()))
      );

      return (
        <FeedPostCard
          item={item}
          cardMode={cardMode}
          variant={isSocialMode ? 'flat' : 'card'}
          isCommentsOpen={activeCommentPostId === item.id}
          canShare={canShare}
          onPressAuthor={() => router.push(authorRoute as any)}
          onPressTarget={() => router.push(targetRoute as any)}
          onToggleLike={() => handleToggleLike(item.id)}
          onPressComment={() => handleOpenComments(item.id)}
          onShare={() => handleSharePost(item)}
        />
      );
    },
    [
      authProfile?.username,
      user,
      cardMode,
      isSocialMode,
      activeCommentPostId,
      handleToggleLike,
      handleOpenComments,
      handleSharePost,
    ]
  );

  const renderSeparator = useCallback(
    () =>
      isSocialMode ? (
        <View style={[styles.feedDivider, { backgroundColor: colors.border }]} />
      ) : (
        <View style={{ height: 14 }} />
      ),
    [isSocialMode, colors.border]
  );

  const keyExtractor = useCallback((item: FeedPostItem) => item.id, []);

  if (isInitialLoading && feedItems.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <MobileHeader showNotificationsButton />
        <ScreenLoader />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <MobileHeader showNotificationsButton />
      <FlatList
        ref={feedListRef}
        data={displayedFeedItems}
        keyExtractor={keyExtractor}
        renderItem={renderFeedItem}
        ItemSeparatorComponent={renderSeparator}
        style={{ flex: 1 }}
        contentContainerStyle={
          isSocialMode ? styles.containerSocial : styles.container
        }
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={48}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        removeClippedSubviews={Platform.OS !== 'web'}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
        ListHeaderComponent={
          <View>
            <ListeningStoriesBar />
            {showTimelineIntro ? (
              <View
              style={[
                styles.headerBox,
                isSocialMode && styles.headerBoxSocial,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.headerRow}>
                <LinearGradient
                  colors={['#8b5cf6', '#ec4899']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.iconBox}
                >
                  <Sparkles size={20} color="#ffffff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.pageTitle, { color: colors.foreground }]}>
                    {t('home.welcomeTitle')}
                  </Text>
                  <Text
                    style={[styles.pageSubtitle, { color: colors.mutedForeground }]}
                  >
                    {t('home.welcomeSub')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowTimelineIntro(false)}
                  style={styles.dismissIntroBtn}
                  accessibilityLabel="Fechar boas-vindas"
                >
                  <X size={16} color={colors.mutedForeground} />
                </TouchableOpacity>
              </View>
            </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View
            style={[
              styles.emptyBox,
              isSocialMode && styles.emptyBoxSocial,
              { backgroundColor: colors.card, borderColor: colors.border, gap: 10 },
            ]}
          >
            <Disc size={44} color={colors.primary} />
            <Text
              style={{
                fontSize: 16,
                fontWeight: '900',
                color: colors.foreground,
                textAlign: 'center',
              }}
            >
              {t('home.emptyTitle')}
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: colors.mutedForeground,
                textAlign: 'center',
                lineHeight: 19,
              }}
            >
              {t('home.emptySub')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 }}>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/artists' as any)}
                activeOpacity={0.85}
                style={{
                  backgroundColor: colors.primary,
                  paddingHorizontal: 18,
                  paddingVertical: 11,
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Star size={15} color="#fff" fill="#fff" />
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>
                  {tr('Avaliar meu primeiro álbum')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/reviews' as any)}
                activeOpacity={0.85}
                style={{
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                  borderWidth: 1,
                  paddingHorizontal: 16,
                  paddingVertical: 11,
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '800' }}>
                  {tr('Explorar Comunidades')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        }
      />

      <FeedCommentsModal
        post={activeCommentPost}
        currentUserId={user?.id}
        currentUsername={authProfile?.username}
        currentUserAvatar={authProfile?.avatar_url}
        deletingCommentId={deletingCommentId}
        onClose={() => setActiveCommentPostId(null)}
        onAddComment={handleAddComment}
        onEditComment={handleEditComment}
        onDeleteComment={handleDeleteComment}
      />

      <FeedShareModal
        post={sharePostItem}
        onClose={() => setSharePostItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 110,
  },
  containerSocial: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 110,
  },
  headerBox: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  headerBoxSocial: {
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dismissIntroBtn: {
    padding: 4,
    alignSelf: 'flex-start',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: {
    fontSize: 18,
    fontWeight: '900',
  },
  pageSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  emptyBox: {
    padding: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  emptyBoxSocial: {
    marginHorizontal: 14,
    marginTop: 16,
  },
  feedList: {
    gap: 16,
  },
  feedListSocial: {
    gap: 0,
  },
  feedDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
});
