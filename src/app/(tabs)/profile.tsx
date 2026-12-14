import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Share,
  RefreshControl,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { safeGoBack } from '@/utils/navigation';
import { showDynamicToast } from '@/context/ToastContext';
import {
  User,
  Star,
  Heart,
  Camera,
  Image as ImageIcon,
  Users,
  Award,
  ListMusic,
  Share2,
  Check,
  Settings,
  ArrowLeft,
  LogIn,
  X,
  UserPlus,
  UserCheck,
  UserMinus,
  Clock,
  MoreVertical,
  Ban,
  ShieldOff,
  Flag,
  VolumeX,
  Volume2,
  MessageSquare,
  CornerDownRight,
  Lock,
  MapPin,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { AppEvents } from '@/services/storage';
import { extractProfileExtras, extractProfilePrivacy } from '@/utils/moderation';
import { INFINITE_PAGE_SIZE } from '@/utils/pagination';
import { useAuth } from '@/context/AuthContext';
import {
  pickAndUploadProfileMedia,
  type ImageSourceMode,
  type ProfileMediaKind,
} from '@/services/profileMedia.service';
import {
  type MyReviewRecord,
  type FavoriteAlbumRecord,
  type UserListRecord,
  type FeedPostItem,
  notifyCatalogUpdated,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  isUserMutedInSettings,
  syncMutedUserInSettings,
} from '@/services/settings.service';
import {
  getProfileByUsername,
  getProfileById,
  getUserReviews,
  getUserFavoriteAlbums,
  getUserFollowedArtists,
  getUserListsFromSupabase,
  getUserFriends,
  deleteReviewFromSupabase,
  mapSupabaseProfileToView,
  getRelationshipStatus,
  sendFriendRequest,
  acceptFriendRequest,
  removeOrCancelFriendship,
  blockUser,
  unblockUser,
  reportUser,
  type UnifiedProfileViewData,
  type UserRelationshipStatus,
} from '@/services/profile.service';
import {
  getUserFeedPostsFromSupabase,
  ensureFeedPostInSupabase,
  toggleFeedPostLikeInSupabase,
  addFeedPostCommentInSupabase,
  updateFeedPostCommentInSupabase,
  deleteFeedPostCommentInSupabase,
  getUserJoinedCommunitiesCountFromSupabase,
  getUserCommunityActivityFromSupabase,
  type UserCommunityActivityItem,
} from '@/services/catalog.service';
import { CoverImage } from '@/components/CoverImage';
import { FeedPostCard } from '@/components/FeedPostCard';
import { TranslatableUserText } from '@/components/TranslatableUserText';
import { SmoothModal } from '@/components/SmoothModal';
import { FeedCommentsModal, FeedShareModal } from '@/components/FeedPostModals';
import { SocialIcon } from '@/components/SocialIcon';
import { openSocialLink } from '@/utils/social';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
import { useTabBarScroll } from '@/hooks/use-tab-bar-scroll';

type ProfileHistoryTab = 'all' | 'reviews' | 'favorites' | 'communities';

const REPORT_REASONS = [
  'Spam ou conta falsa',
  'Conteúdo ofensivo ou assédio',
  'Discurso de ódio',
  'Conteúdo inadequado',
  'Outro motivo',
] as const;

export function ProfileView({
  visitingUsername,
}: {
  visitingUsername?: string;
}) {
  const { colors } = useAppTheme();
  const { settings, t, tr } = useSettings();
  const insets = useSafeAreaInsets();
  const { user, profile: authProfile, refreshProfile, updateProfileData } = useAuth();
  const { mode: cardMode } = useActivityCardMode();

  // Verifica se o usuário atual está visitando outro perfil
  const isVisiting = Boolean(
    visitingUsername && visitingUsername !== authProfile?.username
  );
  const canEditMedia = Boolean(user && !isVisiting);

  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [historyTab, setHistoryTab] = useState<ProfileHistoryTab>('all');
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(INFINITE_PAGE_SIZE);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<ProfileMediaKind | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState<ProfileMediaKind | null>(null);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  const [reviews, setReviews] = useState<MyReviewRecord[]>([]);
  const [favorites, setFavorites] = useState<FavoriteAlbumRecord[]>([]);
  const [idolsCount, setIdolsCount] = useState(0);
  const [friendsCount, setFriendsCount] = useState(0);
  const [joinedCommunitiesCount, setJoinedCommunitiesCount] = useState(0);
  const [communityActivities, setCommunityActivities] = useState<UserCommunityActivityItem[]>([]);
  const [lists, setLists] = useState<UserListRecord[]>([]);
  const [feedPosts, setFeedPosts] = useState<FeedPostItem[]>([]);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [sharePostItem, setSharePostItem] = useState<FeedPostItem | null>(null);

  const activeCommentPost = useMemo(
    () => feedPosts.find((item) => item.id === activeCommentPostId) ?? null,
    [feedPosts, activeCommentPostId]
  );

  const filteredFeedPosts = useMemo(() => {
    if (historyTab === 'all') return feedPosts;
    if (historyTab === 'reviews') {
      return feedPosts.filter((p) => (p.activityType || 'review') === 'review');
    }
    if (historyTab === 'favorites') {
      return feedPosts.filter((p) => p.activityType === 'favorite');
    }
    return feedPosts;
  }, [feedPosts, historyTab]);

  // Dados consolidados do perfil carregado
  const [customProfile, setCustomProfile] = useState<UnifiedProfileViewData | null>(null);
  const [visitedUserId, setVisitedUserId] = useState<string | null>(null);
  const [relationshipStatus, setRelationshipStatus] =
    useState<UserRelationshipStatus>('none');
  const [isUserMuted, setIsUserMuted] = useState(false);
  const [isUpdatingRelationship, setIsUpdatingRelationship] = useState(false);
  const [isUserOptionsOpen, setIsUserOptionsOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState<string>(
    REPORT_REASONS[0]
  );
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  const profileLoadingRef = useRef(false);
  const lastProfileFetchAtRef = useRef(0);
  const profileDirtyRef = useRef(true);

  // Carrega os dados reais do Supabase (com dedupe + throttle para evitar 16 queries simultâneas)
  const loadProfileData = useCallback(async (force = false) => {
    if (profileLoadingRef.current) return;
    const now = Date.now();
    if (!force && !profileDirtyRef.current && now - lastProfileFetchAtRef.current < 15_000) {
      return;
    }
    profileLoadingRef.current = true;
    profileDirtyRef.current = false;
    try {
      const computeLiveStats = (
        userRevs: MyReviewRecord[],
        userFavs: FavoriteAlbumRecord[],
        userIdolsCount: number,
        userLists: UserListRecord[],
        userFriendsCount: number
      ) => {
        const validRatings = userRevs
          .map((r) => Number(r.rating))
          .filter((val) => Number.isFinite(val));
        const avgRating =
          validRatings.length > 0
            ? Number(
                (
                  validRatings.reduce((acc, val) => acc + val, 0) /
                  validRatings.length
                ).toFixed(1)
              )
            : 0.0;
        return {
          reviews: userRevs.length,
          favorites: userFavs.length,
          avgRating,
          friends: userFriendsCount,
          idols: userIdolsCount,
          lists: userLists.length,
        };
      };

      if (isVisiting && visitingUsername) {
        // Carrega dados do perfil visitado no Supabase
        const [
          dbProfile,
          userRevs,
          userFavs,
          userIdols,
          userLists,
          userFriends,
          userPosts,
          commCount,
          commActivity,
        ] = await Promise.all([
          getProfileByUsername(visitingUsername),
          getUserReviews({ username: visitingUsername }),
          getUserFavoriteAlbums({ username: visitingUsername }),
          getUserFollowedArtists({ username: visitingUsername }),
          getUserListsFromSupabase({ username: visitingUsername }),
          getUserFriends({ username: visitingUsername }),
          getUserFeedPostsFromSupabase({ username: visitingUsername }, user?.id),
          getUserJoinedCommunitiesCountFromSupabase({ username: visitingUsername }),
          getUserCommunityActivityFromSupabase({ username: visitingUsername }),
        ]);

        const syncedStats = computeLiveStats(
          userRevs,
          userFavs,
          userIdols.length,
          userLists,
          userFriends.length
        );

        if (dbProfile) {
          setCustomProfile(mapSupabaseProfileToView(dbProfile, syncedStats));
          setVisitedUserId(dbProfile.id);
          if (user?.id && dbProfile.id !== user.id) {
            const [rel, muted] = await Promise.all([
              getRelationshipStatus(user.id, dbProfile.id),
              isUserMutedInSettings(user.id, dbProfile.username),
            ]);
            setRelationshipStatus(rel);
            setIsUserMuted(muted);
          } else {
            setRelationshipStatus('none');
            setIsUserMuted(false);
          }
        } else {
          setCustomProfile(null);
          setVisitedUserId(null);
          setRelationshipStatus('none');
          setIsUserMuted(false);
        }
        setReviews(userRevs);
        setFavorites(userFavs);
        setIdolsCount(userIdols.length);
        setFriendsCount(userFriends.length);
        setJoinedCommunitiesCount(commCount);
        setCommunityActivities(commActivity);
        setLists(userLists);
        setFeedPosts(userPosts);
      } else if (user) {
        // Carrega dados do usuário autenticado no Supabase
        const [
          userRevs,
          userFavs,
          userIdols,
          userLists,
          userFriends,
          userPosts,
          commCount,
          commActivity,
        ] = await Promise.all([
          getUserReviews({ userId: user.id }),
          getUserFavoriteAlbums({ userId: user.id }),
          getUserFollowedArtists({ userId: user.id }),
          getUserListsFromSupabase({ userId: user.id }),
          getUserFriends({ userId: user.id }),
          getUserFeedPostsFromSupabase({ userId: user.id }, user.id),
          getUserJoinedCommunitiesCountFromSupabase({ userId: user.id }),
          getUserCommunityActivityFromSupabase({ userId: user.id }),
        ]);

        const syncedStats = computeLiveStats(
          userRevs,
          userFavs,
          userIdols.length,
          userLists,
          userFriends.length
        );

        if (authProfile) {
          setCustomProfile(mapSupabaseProfileToView(authProfile, syncedStats));
        } else {
          const fresh = await getProfileById(user.id);
          if (fresh) {
            setCustomProfile(mapSupabaseProfileToView(fresh, syncedStats));
          }
        }

        setReviews(userRevs);
        setFavorites(userFavs);
        setIdolsCount(userIdols.length);
        setFriendsCount(userFriends.length);
        setJoinedCommunitiesCount(commCount);
        setCommunityActivities(commActivity);
        setLists(userLists);
        setFeedPosts(userPosts);
      } else {
        setCustomProfile(null);
        setReviews([]);
        setFavorites([]);
        setIdolsCount(0);
        setFriendsCount(0);
        setJoinedCommunitiesCount(0);
        setCommunityActivities([]);
        setLists([]);
        setFeedPosts([]);
      }
    } catch (err) {
      console.warn('[ProfileView] Erro ao carregar perfil do Supabase:', err);
    } finally {
      lastProfileFetchAtRef.current = Date.now();
      profileLoadingRef.current = false;
      setIsInitialLoading(false);
    }
  }, [isVisiting, visitingUsername, user, authProfile]);

  useEffect(() => {
    profileDirtyRef.current = true;
  }, [isVisiting, visitingUsername, user?.id]);

  useEffect(() => {
    const unsubscribe = subscribeAlbumsUpdated(() => {
      profileDirtyRef.current = true;
      void loadProfileData(true);
    });
    return unsubscribe;
  }, [loadProfileData]);

  useFocusEffect(
    useCallback(() => {
      void loadProfileData(false);
    }, [loadProfileData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshProfile(), loadProfileData(true)]);
    setRefreshing(false);
  };

  const handleToggleLike = useCallback(
    async (postId: string) => {
      const target = feedPosts.find((item) => item.id === postId);
      if (!target) return;
      if (!user) {
        router.push('/login' as any);
        return;
      }
      const prevLiked = target.isLiked;

      setFeedPosts((prev) =>
        prev.map((item) =>
          item.id === postId
            ? {
                ...item,
                isLiked: !prevLiked,
                likesCount: Math.max(0, prevLiked ? item.likesCount - 1 : item.likesCount + 1),
              }
            : item
        )
      );

      const realPostId = await ensureFeedPostInSupabase(target);
      if (!realPostId) return;

      if (realPostId !== postId) {
        setFeedPosts((prev) =>
          prev.map((item) => (item.id === postId ? { ...item, id: realPostId } : item))
        );
        setActiveCommentPostId((prev) => (prev === postId ? realPostId : prev));
      }

      await toggleFeedPostLikeInSupabase(realPostId, user.id, prevLiked);
    },
    [feedPosts, user]
  );

  const handleAddComment = async (
    postId: string,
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

    const target = feedPosts.find((item) => item.id === postId);
    if (!target) return false;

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
      setFeedPosts((prev) =>
        prev.map((item) =>
          item.id === postId || item.id === realPostId
            ? {
                ...item,
                id: realPostId,
                comments: [...item.comments, created],
              }
            : item
        )
      );
      if (realPostId !== postId) {
        setActiveCommentPostId((prev) => (prev === postId ? realPostId : prev));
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
      setFeedPosts((prev) =>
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
        setFeedPosts((prev) =>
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

  const executeDeleteReview = useCallback(
    async (id: string, albumId?: string) => {
      if (isVisiting || deletingReviewId) return;
      setDeletingReviewId(id);
      try {
        const ok = user ? await deleteReviewFromSupabase(id, user.id) : true;
        if (ok) {
          setReviews((prev) => prev.filter((r) => r.id !== id));
          setFeedPosts((prev) =>
            prev.filter(
              (p) =>
                !(
                  (p.activityType || 'review') === 'review' &&
                  (p.reviewId === id || (albumId && p.albumId === albumId))
                )
            )
          );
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
    [isVisiting, deletingReviewId, user, tr]
  );

  const runConfirmation = (
    title: string,
    message: string,
    confirmLabel: string,
    onConfirm: () => void
  ) => {
    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm(message);
      if (confirmed) onConfirm();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: confirmLabel, style: 'destructive', onPress: onConfirm },
    ]);
  };

  const handleFriendPrimaryAction = async () => {
    if (!user?.id || !visitedUserId || isUpdatingRelationship) return;

    if (relationshipStatus === 'blocked_by_me') {
      await handleUnblockUser();
      return;
    }

    if (relationshipStatus === 'none') {
      setIsUpdatingRelationship(true);
      try {
        const res = await sendFriendRequest(user.id, visitedUserId);
        if (res.ok) {
          setRelationshipStatus(res.status);
          showDynamicToast({
            title:
              res.status === 'friends'
                ? tr('Amizade aceita')
                : tr('Solicitação enviada'),
            subtitle: `@${displayProfile.username}`,
            type: 'success',
          });
        } else if (res.error) {
          showDynamicToast({
            title: tr('Não foi possível adicionar'),
            subtitle: res.error,
            type: 'error',
          });
        }
      } finally {
        setIsUpdatingRelationship(false);
      }
      return;
    }

    if (relationshipStatus === 'pending_received') {
      setIsUpdatingRelationship(true);
      try {
        const ok = await acceptFriendRequest(user.id, visitedUserId);
        if (ok) {
          setRelationshipStatus('friends');
          loadProfileData();
          showDynamicToast({
            title: tr('Amizade aceita'),
            subtitle: `@${displayProfile.username}`,
            type: 'success',
          });
        }
      } finally {
        setIsUpdatingRelationship(false);
      }
      return;
    }

    if (relationshipStatus === 'pending_sent') {
      runConfirmation(
        'Cancelar solicitação',
        `Deseja cancelar a solicitação de amizade enviada para @${displayProfile.username}?`,
        'Cancelar solicitação',
        async () => {
          setIsUpdatingRelationship(true);
          try {
            const ok = await removeOrCancelFriendship(user.id, visitedUserId);
            if (ok) {
              setRelationshipStatus('none');
              showDynamicToast({
                title: tr('Solicitação cancelada'),
                subtitle: `@${displayProfile.username}`,
                type: 'info',
              });
            }
          } finally {
            setIsUpdatingRelationship(false);
          }
        }
      );
      return;
    }

    if (relationshipStatus === 'friends') {
      runConfirmation(
        'Desfazer amizade',
        `Deseja remover @${displayProfile.username} da sua lista de amigos?`,
        'Remover',
        async () => {
          setIsUpdatingRelationship(true);
          try {
            const ok = await removeOrCancelFriendship(user.id, visitedUserId);
            if (ok) {
              setRelationshipStatus('none');
              loadProfileData();
              showDynamicToast({
                title: tr('Amigo removido'),
                subtitle: `@${displayProfile.username}`,
                type: 'info',
              });
            }
          } finally {
            setIsUpdatingRelationship(false);
          }
        }
      );
    }
  };

  const handleDeclineFriendRequest = async () => {
    if (!user?.id || !visitedUserId || isUpdatingRelationship) return;
    setIsUpdatingRelationship(true);
    try {
      const ok = await removeOrCancelFriendship(user.id, visitedUserId);
      if (ok) {
        setRelationshipStatus('none');
        showDynamicToast({
          title: tr('Solicitação recusada'),
          subtitle: `@${displayProfile.username}`,
          type: 'info',
        });
      }
    } finally {
      setIsUpdatingRelationship(false);
    }
  };

  const handleToggleMuteUser = async () => {
    if (!user?.id || !displayProfile.username || isUpdatingRelationship) return;
    setIsUserOptionsOpen(false);
    setIsUpdatingRelationship(true);
    try {
      const nextMuted = !isUserMuted;
      await syncMutedUserInSettings(user.id, displayProfile.username, nextMuted);
      setIsUserMuted(nextMuted);
      notifyCatalogUpdated();
      showDynamicToast({
        title: nextMuted ? tr('Usuário silenciado') : tr('Usuário reativado'),
        subtitle: `@${displayProfile.username}`,
        type: nextMuted ? 'info' : 'success',
      });
    } finally {
      setIsUpdatingRelationship(false);
    }
  };

  const handleBlockUser = () => {
    if (!user?.id || !visitedUserId || isUpdatingRelationship) return;
    setIsUserOptionsOpen(false);
    runConfirmation(
      `Bloquear @${displayProfile.username}?`,
      `Ao bloquear @${displayProfile.username}, vocês deixarão de ser amigos e as avaliações e atividades desta conta não aparecerão mais para você.`,
      'Bloquear',
      async () => {
        setIsUpdatingRelationship(true);
        try {
          const ok = await blockUser(user.id, visitedUserId, displayProfile.username);
          if (ok) {
            setRelationshipStatus('blocked_by_me');
            showDynamicToast({
              title: tr('Usuário bloqueado'),
              subtitle: `@${displayProfile.username}`,
              type: 'info',
            });
          } else {
            showDynamicToast({
              title: tr('Erro ao bloquear'),
              subtitle: tr('Não foi possível bloquear este usuário.'),
              type: 'error',
            });
          }
        } finally {
          setIsUpdatingRelationship(false);
        }
      }
    );
  };

  const handleUnblockUser = async () => {
    if (!user?.id || !visitedUserId || isUpdatingRelationship) return;
    setIsUserOptionsOpen(false);
    setIsUpdatingRelationship(true);
    try {
      const ok = await unblockUser(user.id, visitedUserId, displayProfile.username);
      if (ok) {
        setRelationshipStatus('none');
        loadProfileData();
        showDynamicToast({
          title: tr('Usuário desbloqueado'),
          subtitle: `@${displayProfile.username}`,
          type: 'success',
        });
      }
    } finally {
      setIsUpdatingRelationship(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!user?.id || !visitedUserId || isSubmittingReport) return;
    setIsSubmittingReport(true);
    try {
      const ok = await reportUser(user.id, visitedUserId, selectedReportReason);
      setIsReportModalOpen(false);
      if (ok) {
        showDynamicToast({
          title: tr('Denúncia enviada'),
          subtitle: tr('Obrigado por avisar. Nossa equipe analisará este perfil.'),
          type: 'success',
        });
      } else {
        showDynamicToast({
          title: tr('Erro ao enviar denúncia'),
          subtitle: tr('Não foi possível enviar a denúncia. Tente novamente.'),
          type: 'error',
        });
      }
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const isBlockedRelationship =
    isVisiting &&
    (relationshipStatus === 'blocked_by_me' ||
      relationshipStatus === 'blocked_by_them');

  const handleDeleteReview = useCallback(
    (id: string, albumTitle?: string, albumId?: string) => {
      if (isVisiting || deletingReviewId) return;
      const message = albumTitle
        ? `Tem certeza que deseja excluir sua avaliação de "${albumTitle}"? Ela também será removida da timeline.`
        : 'Tem certeza que deseja excluir esta avaliação? Ela também será removida da timeline.';

      if (Platform.OS === 'web') {
        const confirmed = typeof window !== 'undefined' && window.confirm(message);
        if (confirmed) {
          executeDeleteReview(id, albumId);
        }
        return;
      }

      Alert.alert('Excluir avaliação', message, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => executeDeleteReview(id, albumId),
        },
      ]);
    },
    [isVisiting, deletingReviewId, executeDeleteReview]
  );

  const avgCalculated =
    reviews.length > 0
      ? Number(
          (
            reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) /
            reviews.length
          ).toFixed(1)
        )
      : 0.0;

  const displayProfile: UnifiedProfileViewData = customProfile
    ? {
        ...customProfile,
        stats: {
          reviews: reviews.length,
          favorites: favorites.length,
          avgRating: avgCalculated,
          friends: friendsCount,
          idols: idolsCount,
          lists: lists.length,
        },
      }
    : {
        name: isVisiting ? `@${visitingUsername}` : (authProfile?.full_name || user?.email?.split('@')[0] || 'Visitante'),
        username: isVisiting ? (visitingUsername || 'user') : (authProfile?.username || user?.email?.split('@')[0] || 'visitante'),
        email: isVisiting ? '' : (authProfile?.email || user?.email || ''),
        phone: authProfile?.phone || '',
        bio: authProfile?.bio || '',
        avatarUrl:
          authProfile?.avatar_url ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500',
        bannerUrl:
          authProfile?.banner_url ||
          'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?q=65&w=600&auto=format&fit=crop',
        profileVisibility: authProfile?.profile_visibility || 'public',
        emailNotif: authProfile?.email_notif ?? true,
        communityNotif: authProfile?.community_notif ?? true,
        releasesNotif: authProfile?.releases_notif ?? false,
        isLinkedGoogle: Boolean(authProfile?.is_linked_google),
        isLinkedApple: Boolean(authProfile?.is_linked_apple),
        socials: authProfile?.socials || {},
        stats: {
          reviews: reviews.length,
          favorites: favorites.length,
          avgRating: avgCalculated,
          friends: friendsCount,
          idols: idolsCount,
          lists: lists.length,
        },
      };

  const handleShareProfile = async () => {
    try {
      await Share.share({
        title: `Perfil de ${displayProfile.name} no Musicpostr`,
        message: `Confira o perfil musical de ${displayProfile.name} (@${displayProfile.username}) no Musicpostr!`,
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSelectProfileMedia = async (
    kind: ProfileMediaKind,
    source: ImageSourceMode
  ) => {
    if (!user) return;
    setMediaPickerTarget(null);
    setUploadingMedia(kind);

    try {
      const result = await pickAndUploadProfileMedia(user.id, kind, source);
      if (result.canceled) return;

      if (result.error || !result.url) {
        Alert.alert(
          'Não foi possível atualizar a foto',
          result.error || 'Tente novamente em instantes.'
        );
        return;
      }

      const updatePayload =
        kind === 'avatar'
          ? { avatar_url: result.url }
          : { banner_url: result.url };

      const saved = await updateProfileData(updatePayload);
      if (!saved.success) {
        Alert.alert(
          'Erro ao salvar no perfil',
          'A imagem foi enviada, mas não foi possível salvar no seu perfil.'
        );
        return;
      }

      setCustomProfile((prev) =>
        prev
          ? {
              ...prev,
              avatarUrl: kind === 'avatar' ? result.url! : prev.avatarUrl,
              bannerUrl: kind === 'banner' ? result.url! : prev.bannerUrl,
            }
          : prev
      );
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleLoadMoreHistory = useCallback(() => {
    setVisibleHistoryCount((prev) =>
      prev < filteredFeedPosts.length
        ? Math.min(filteredFeedPosts.length, prev + INFINITE_PAGE_SIZE)
        : prev
    );
  }, [filteredFeedPosts.length]);

  const communityListRef = useRef<FlatList<UserCommunityActivityItem>>(null);
  const historyListRef = useRef<FlatList<FeedPostItem>>(null);
  const handleTabBarScroll = useTabBarScroll();

  useEffect(() => {
    if (isVisiting) return;
    return AppEvents.on('musicpostr:tab-scroll-top:profile', () => {
      communityListRef.current?.scrollToOffset({ offset: 0, animated: true });
      historyListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
  }, [isVisiting]);

  const displayedHistoryPosts = useMemo(() => {
    const isPrivateRestricted =
      isVisiting &&
      displayProfile.profileVisibility === 'private' &&
      relationshipStatus !== 'friends';
    if (isBlockedRelationship || isPrivateRestricted) return [];
    return filteredFeedPosts.slice(0, visibleHistoryCount).map((item) => ({
      ...item,
      friendName: displayProfile.name,
      friendUsername: displayProfile.username,
      friendAvatar: displayProfile.avatarUrl,
    }));
  }, [
    isBlockedRelationship,
    isVisiting,
    displayProfile.profileVisibility,
    relationshipStatus,
    filteredFeedPosts,
    visibleHistoryCount,
    displayProfile.name,
    displayProfile.username,
    displayProfile.avatarUrl,
  ]);

  const reviewIdByAlbumId = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of reviews) {
      if (r.albumId && !map.has(r.albumId)) {
        map.set(r.albumId, r.id);
      }
    }
    return map;
  }, [reviews]);

  const renderHistoryItem = useCallback(
    ({ item }: { item: FeedPostItem }) => {
      const isArtistActivity =
        item.activityType === 'follow_idol' ||
        item.activityType === 'superfan';
      const isReviewActivity = (item.activityType || 'review') === 'review';
      const targetRoute = isArtistActivity
        ? `/artist/${item.artistId || ''}`
        : `/album/${item.albumId}`;
      const linkedReviewId = isReviewActivity
        ? item.reviewId || reviewIdByAlbumId.get(item.albumId)
        : undefined;
      const canShare = Boolean(
        item.activityType !== 'follow_idol' &&
          user &&
          ((item.userId && item.userId === user.id) ||
            (authProfile?.username &&
              item.friendUsername.toLowerCase() ===
                authProfile.username.toLowerCase()))
      );

      return (
        <View style={cardMode === 'social' ? undefined : { paddingHorizontal: 14 }}>
          <FeedPostCard
            item={item}
            cardMode={cardMode}
            variant={cardMode === 'social' ? 'flat' : 'card'}
            isCommentsOpen={activeCommentPostId === item.id}
            canShare={canShare}
            onPressTarget={() => router.push(targetRoute as any)}
            onToggleLike={() => handleToggleLike(item.id)}
            onPressComment={() => setActiveCommentPostId(item.id)}
            onShare={() => setSharePostItem(item)}
            onDelete={
              !isVisiting && linkedReviewId
                ? () =>
                    handleDeleteReview(
                      linkedReviewId,
                      item.albumTitle,
                      item.albumId
                    )
                : undefined
            }
            isDeleting={Boolean(
              linkedReviewId && deletingReviewId === linkedReviewId
            )}
          />
        </View>
      );
    },
    [
      reviewIdByAlbumId,
      user,
      authProfile?.username,
      cardMode,
      activeCommentPostId,
      isVisiting,
      deletingReviewId,
      handleToggleLike,
      handleDeleteReview,
    ]
  );

  const renderHistorySeparator = useCallback(
    () =>
      cardMode === 'social' ? (
        <View style={[styles.feedDivider, { backgroundColor: colors.border }]} />
      ) : (
        <View style={{ height: 14 }} />
      ),
    [cardMode, colors.border]
  );

  const historyKeyExtractor = useCallback((item: FeedPostItem) => item.id, []);

  if (isInitialLoading && !customProfile) {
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

  const profileHeaderElement = (
    <View style={{ marginBottom: cardMode === 'social' ? 6 : 12 }}>
      {/* Banner de Usuário Visitante (Deslogado) */}
      {!user && !isVisiting && (
        <View
          style={{
            marginHorizontal: 14,
            marginTop: Math.max(insets.top + 8, 14),
            marginBottom: 10,
            padding: 14,
            borderRadius: 16,
            backgroundColor: `${colors.primary}18`,
            borderWidth: 1,
            borderColor: `${colors.primary}40`,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.foreground }}>
              {tr('Navegando como visitante')}
            </Text>
            <Text style={{ fontSize: 11, color: colors.mutedForeground, marginTop: 2 }}>
              {tr('Faça login para salvar suas avaliações no Supabase.')}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/login' as any)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: colors.primary,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <LogIn size={13} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
              {tr('Entrar')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {/* Foto de Capa com Botão de Configurações no Topo */}
      <View style={styles.bannerBox}>
        <CoverImage
          uri={displayProfile.bannerUrl}
          style={styles.bannerImg}
          quality="high"
        />
        <View style={styles.bannerOverlay} pointerEvents="none" />

        {/* Ações no topo da tela (Voltar na esquerda, Compartilhar e Configurações na direita) */}
        <View
          style={[
            styles.topHeaderBar,
            { top: Math.max(insets.top + 8, 14) },
          ]}
        >
          {isVisiting ? (
            <TouchableOpacity
              onPress={() => safeGoBack('/(tabs)/reviews')}
              style={styles.topCircleBtn}
              accessibilityLabel="Voltar"
              activeOpacity={0.85}
            >
              <ArrowLeft size={18} color="#fff" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 36, height: 36 }} />
          )}

          <View style={styles.topRightActionsWrap}>
            <TouchableOpacity
              onPress={handleShareProfile}
              style={styles.topCircleBtn}
              accessibilityLabel="Compartilhar Perfil"
              activeOpacity={0.85}
            >
              {copied ? (
                <Check size={17} color={colors.emerald} />
              ) : (
                <Share2 size={17} color="#fff" />
              )}
            </TouchableOpacity>

            {!isVisiting ? (
              <TouchableOpacity
                onPress={() => router.push('/settings' as any)}
                style={styles.topCircleBtn}
                accessibilityLabel="Configurações"
                activeOpacity={0.85}
              >
                <Settings size={18} color="#fff" />
              </TouchableOpacity>
            ) : (
              user &&
              visitedUserId && (
                <TouchableOpacity
                  onPress={() => setIsUserOptionsOpen(true)}
                  style={styles.topCircleBtn}
                  accessibilityLabel="Mais opções do perfil"
                  activeOpacity={0.85}
                >
                  <MoreVertical size={18} color="#fff" />
                </TouchableOpacity>
              )
            )}
          </View>
        </View>
      </View>

      {/* Card Principal de Perfil Social Móvel */}
      <View
        style={[
          styles.mainCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        {/* Linha do Avatar e Identidade */}
        <View style={styles.avatarHeaderRow}>
          <TouchableOpacity
            activeOpacity={canEditMedia ? 0.85 : 1}
            disabled={!canEditMedia || uploadingMedia === 'avatar'}
            onPress={() => canEditMedia && setMediaPickerTarget('avatar')}
            style={[
              styles.avatarWrapper,
              { borderColor: colors.card },
            ]}
          >
            <CoverImage
              uri={displayProfile.avatarUrl}
              style={styles.avatarImg}
              fallbackType="artist"
            />
            {uploadingMedia === 'avatar' && (
              <View style={styles.avatarLoadingOverlay}>
                <ActivityIndicator size="small" color="#fff" />
              </View>
            )}
            {canEditMedia && uploadingMedia !== 'avatar' && (
              <View
                style={[
                  styles.cameraBadge,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Camera size={11} color="#fff" />
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.identityRightCol}>
            <Text
              style={[styles.userName, { color: colors.foreground }]}
              numberOfLines={1}
            >
              {displayProfile.name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <Text style={[styles.handleText, { color: colors.primary }]}>
                @{displayProfile.username}
              </Text>
              {(() => {
                const extras = extractProfileExtras(displayProfile.socials);
                const pronounsText = isVisiting
                  ? extras.pronouns
                  : settings.pronouns || extras.pronouns;
                const locationText = isVisiting
                  ? extras.location
                  : settings.location || extras.location;
                const privacy = extractProfilePrivacy(displayProfile.socials);
                const showOnline = isVisiting
                  ? privacy.showOnlineStatus
                  : settings.showOnlineStatus;
                return (
                  <>
                    {pronounsText ? (
                      <Text style={{ fontSize: 11.5, color: colors.mutedForeground, fontWeight: '600' }}>
                        • {pronounsText}
                      </Text>
                    ) : null}
                    {showOnline ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <View
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 4,
                            backgroundColor: colors.emerald,
                          }}
                        />
                        <Text style={{ fontSize: 10.5, color: colors.emerald, fontWeight: '700' }}>
                          {t('privacy.onlineNow')}
                        </Text>
                      </View>
                    ) : null}
                    {locationText ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <MapPin size={11} color={colors.mutedForeground} />
                        <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                          {locationText}
                        </Text>
                      </View>
                    ) : null}
                  </>
                );
              })()}
            </View>
          </View>
        </View>

        {/* Descrição (Bio) */}
        <Text style={[styles.bioText, { color: colors.foreground }]}>
          {displayProfile.bio}
        </Text>

        {/* Redes Conectadas com Símbolos dos Apps */}
        {displayProfile.socials && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.socialsRow}
          >
            {Object.entries(displayProfile.socials).map(([key, url]) => {
              if (key.startsWith('_')) return null;
              const trimmed = typeof url === 'string' ? url.trim() : '';
              if (!trimmed) return null;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => openSocialLink(key, trimmed)}
                  style={[
                    styles.socialCircleBtn,
                    {
                      backgroundColor: colors.secondary,
                      borderColor: colors.border,
                    },
                  ]}
                  accessibilityLabel={key}
                  activeOpacity={0.8}
                >
                  <SocialIcon
                    name={key}
                    url={trimmed}
                    size={16}
                    color={colors.foreground}
                  />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Ações Sociais ao visitar outro usuário (Adicionar Amigo / Aceitar / Desbloquear / Opções) */}
        {isVisiting && user && visitedUserId && relationshipStatus !== 'blocked_by_them' && (
          <View style={styles.socialActionsRow}>
            <TouchableOpacity
              onPress={() => {
                const visitedPrivacy = extractProfilePrivacy(displayProfile.socials);
                if (relationshipStatus === 'none' && visitedPrivacy.whoCanMessage === 'nobody') {
                  Alert.alert(t('settings.hub.privacy.title'), t('privacy.requestsDisabled'));
                  return;
                }
                void handleFriendPrimaryAction();
              }}
              disabled={isUpdatingRelationship}
              activeOpacity={0.85}
              style={[
                styles.socialPrimaryBtn,
                relationshipStatus === 'none' || relationshipStatus === 'pending_received'
                  ? { backgroundColor: colors.primary, borderColor: colors.primary }
                  : relationshipStatus === 'blocked_by_me'
                    ? {
                        backgroundColor: `${colors.destructive}18`,
                        borderColor: `${colors.destructive}45`,
                      }
                    : {
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                      },
                isUpdatingRelationship && { opacity: 0.65 },
              ]}
            >
              {isUpdatingRelationship ? (
                <ActivityIndicator
                  size="small"
                  color={
                    relationshipStatus === 'none' || relationshipStatus === 'pending_received'
                      ? '#fff'
                      : colors.foreground
                  }
                />
              ) : relationshipStatus === 'friends' ? (
                <UserCheck size={15} color={colors.emerald} />
              ) : relationshipStatus === 'pending_sent' ? (
                <Clock size={15} color={colors.mutedForeground} />
              ) : relationshipStatus === 'pending_received' ? (
                <UserCheck size={15} color="#fff" />
              ) : relationshipStatus === 'blocked_by_me' ? (
                <ShieldOff size={15} color={colors.destructive} />
              ) : (
                <UserPlus size={15} color="#fff" />
              )}
              <Text
                style={[
                  styles.socialPrimaryBtnText,
                  {
                    color:
                      relationshipStatus === 'none' ||
                      relationshipStatus === 'pending_received'
                        ? '#fff'
                        : relationshipStatus === 'blocked_by_me'
                          ? colors.destructive
                          : colors.foreground,
                  },
                ]}
              >
                {relationshipStatus === 'friends'
                  ? t('profile.friendsStatus')
                  : relationshipStatus === 'pending_sent'
                    ? t('profile.requestSent')
                    : relationshipStatus === 'pending_received'
                      ? t('profile.acceptFriend')
                      : relationshipStatus === 'blocked_by_me'
                        ? t('profile.unblockUser')
                        : t('profile.addFriend')}
              </Text>
            </TouchableOpacity>

            {relationshipStatus === 'pending_received' && (
              <TouchableOpacity
                onPress={handleDeclineFriendRequest}
                disabled={isUpdatingRelationship}
                activeOpacity={0.85}
                style={[
                  styles.socialIconOnlyBtn,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                accessibilityLabel="Recusar solicitação"
              >
                <X size={16} color={colors.foreground} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => setIsUserOptionsOpen(true)}
              activeOpacity={0.85}
              style={[
                styles.socialIconOnlyBtn,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
              accessibilityLabel="Mais opções"
            >
              <MoreVertical size={16} color={colors.foreground} />
            </TouchableOpacity>
          </View>
        )}

        {/* Card Unificado de Estatísticas com Separador Pipe */}
        <View
          style={[
            styles.unifiedStatsCard,
            {
              backgroundColor: colors.secondary,
              borderColor: colors.border,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.unifiedStatsScroll}
          >
            {/* Avaliações */}
            <TouchableOpacity
              style={[
                styles.unifiedStatItem,
                historyTab === 'reviews' && {
                  backgroundColor: `${colors.primary}18`,
                  borderRadius: 10,
                },
              ]}
              onPress={() => setHistoryTab('reviews')}
              activeOpacity={0.7}
            >
              <View style={styles.unifiedStatHeader}>
                <Star size={12} color={colors.primary} fill={colors.primary} />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {displayProfile.stats.reviews}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  {
                    color:
                      historyTab === 'reviews'
                        ? colors.primary
                        : colors.mutedForeground,
                  },
                ]}
              >
                {t('profile.reviews')}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.pipeDivider, { backgroundColor: colors.border }]}
            />

            {/* Média */}
            <View style={styles.unifiedStatItem}>
              <View style={styles.unifiedStatHeader}>
                <Award size={12} color={colors.amber} />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {displayProfile.stats.avgRating}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  { color: colors.mutedForeground },
                ]}
              >
                {t('profile.average')}
              </Text>
            </View>

            <View
              style={[styles.pipeDivider, { backgroundColor: colors.border }]}
            />

            {/* Listas */}
            <TouchableOpacity
              style={styles.unifiedStatItem}
              onPress={() =>
                router.push({
                  pathname: '/lists' as any,
                  params: isVisiting
                    ? { username: displayProfile.username }
                    : {},
                })
              }
              activeOpacity={0.7}
            >
              <View style={styles.unifiedStatHeader}>
                <ListMusic size={12} color={colors.emerald} />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {displayProfile.stats.lists}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  { color: colors.mutedForeground },
                ]}
              >
                {t('profile.lists')}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.pipeDivider, { backgroundColor: colors.border }]}
            />

            {/* Amigos */}
            <TouchableOpacity
              style={styles.unifiedStatItem}
              onPress={() =>
                router.push({
                  pathname: '/friends' as any,
                  params: isVisiting
                    ? { username: displayProfile.username }
                    : {},
                })
              }
              activeOpacity={0.7}
            >
              <View style={styles.unifiedStatHeader}>
                <Users size={12} color="#3b82f6" />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {displayProfile.stats.friends}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  { color: colors.mutedForeground },
                ]}
              >
                {t('profile.friends')}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.pipeDivider, { backgroundColor: colors.border }]}
            />

            {/* Comunidades */}
            <TouchableOpacity
              style={[
                styles.unifiedStatItem,
                historyTab === 'communities' && {
                  backgroundColor: `${colors.primary}18`,
                  borderRadius: 10,
                },
              ]}
              onPress={() => setHistoryTab('communities')}
              activeOpacity={0.7}
            >
              <View style={styles.unifiedStatHeader}>
                <MessageSquare size={12} color="#a855f7" />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {joinedCommunitiesCount}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  {
                    color:
                      historyTab === 'communities'
                        ? colors.primary
                        : colors.mutedForeground,
                  },
                ]}
              >
                {t('profile.communities')}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.pipeDivider, { backgroundColor: colors.border }]}
            />

            {/* Favoritos */}
            <TouchableOpacity
              style={[
                styles.unifiedStatItem,
                historyTab === 'favorites' && {
                  backgroundColor: `${colors.rose}18`,
                  borderRadius: 10,
                },
              ]}
              onPress={() => setHistoryTab('favorites')}
              activeOpacity={0.7}
            >
              <View style={styles.unifiedStatHeader}>
                <Heart size={12} color={colors.rose} fill={colors.rose} />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {displayProfile.stats.favorites}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  {
                    color:
                      historyTab === 'favorites'
                        ? colors.rose
                        : colors.mutedForeground,
                  },
                ]}
              >
                {t('profile.favorites')}
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.pipeDivider, { backgroundColor: colors.border }]}
            />

            {/* Ídolos */}
            <TouchableOpacity
              style={styles.unifiedStatItem}
              onPress={() =>
                router.push({
                  pathname: '/idols' as any,
                  params: isVisiting
                    ? { username: displayProfile.username }
                    : {},
                })
              }
              activeOpacity={0.7}
            >
              <View style={styles.unifiedStatHeader}>
                <User size={12} color="#a855f7" />
                <Text
                  style={[styles.unifiedStatValue, { color: colors.foreground }]}
                >
                  {displayProfile.stats.idols}
                </Text>
              </View>
              <Text
                style={[
                  styles.unifiedStatLabel,
                  { color: colors.mutedForeground },
                ]}
              >
                {t('profile.idols')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>

      {/* Aviso de bloqueio, Perfil Privado ou Histórico Completo do Perfil */}
      {isVisiting &&
      !isBlockedRelationship &&
      displayProfile.profileVisibility === 'private' &&
      relationshipStatus !== 'friends' ? (
        <View
          style={[
            styles.blockedNoticeCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Lock size={30} color={colors.primary} />
          <Text
            style={{
              fontSize: 15,
              fontWeight: '800',
              color: colors.foreground,
              textAlign: 'center',
            }}
          >
            {t('privacy.privateProfileTitle')}
          </Text>
          <Text
            style={{
              fontSize: 12.5,
              color: colors.mutedForeground,
              textAlign: 'center',
              lineHeight: 18,
            }}
          >
            {t('privacy.privateProfileSub')}
          </Text>
        </View>
      ) : isBlockedRelationship ? (
        <View
          style={[
            styles.blockedNoticeCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Ban size={32} color={colors.mutedForeground} />
          <Text
            style={{
              fontSize: 15,
              fontWeight: '800',
              color: colors.foreground,
              textAlign: 'center',
            }}
          >
            {relationshipStatus === 'blocked_by_me'
              ? t('profile.blockedByMe', { username: displayProfile.username })
              : t('profile.unavailable')}
          </Text>
          <Text
            style={{
              fontSize: 12.5,
              color: colors.mutedForeground,
              textAlign: 'center',
              lineHeight: 18,
            }}
          >
            {relationshipStatus === 'blocked_by_me'
              ? tr('As avaliações e atividades desta conta ficam ocultas na sua timeline e em Comunidades.')
              : tr('Você não pode visualizar as atividades deste perfil no momento.')}
          </Text>
        </View>
      ) : (
        <>
          {/* Abas de Filtro do Feed Completo do Perfil */}
          <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.historyTabsRow}
      >
        {(
          [
            { key: 'all', label: tr('Todo o Histórico') },
            { key: 'reviews', label: t('profile.reviews') },
            { key: 'favorites', label: t('profile.favorites') },
            { key: 'communities', label: t('profile.communities') },
          ] as const
        ).map((tab) => {
          const active = historyTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setHistoryTab(tab.key)}
              style={[
                styles.historyTabChip,
                {
                  backgroundColor: active ? colors.primary : colors.card,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '700',
                  color: active ? '#fff' : colors.foreground,
                }}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
        </>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {historyTab === 'communities' && !isBlockedRelationship ? (
        <FlatList
          ref={communityListRef}
          data={communityActivities}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={profileHeaderElement}
          style={{ flex: 1 }}
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          onScroll={!isVisiting ? handleTabBarScroll : undefined}
          scrollEventThrottle={32}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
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
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/community/[albumId]' as any,
                  params: {
                    albumId: item.albumId,
                    title: item.albumTitle,
                    artist: item.artistName,
                    cover: item.albumCover,
                  },
                })
              }
              activeOpacity={0.85}
              style={{
                marginHorizontal: 14,
                padding: 12,
                borderRadius: 16,
                borderWidth: 1,
                backgroundColor: colors.card,
                borderColor: colors.border,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <CoverImage
                  uri={item.albumCover}
                  style={{ width: 44, height: 44, borderRadius: 10 }}
                  quality="low"
                  albumTitle={item.albumTitle}
                  albumArtist={item.artistName}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{ fontSize: 13.5, fontWeight: '800', color: colors.foreground }}
                  >
                    {item.albumTitle}
                  </Text>
                  <Text
                    style={{ fontSize: 11.5, color: colors.mutedForeground }}
                  >
                    {item.artistName}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: `${colors.primary}18`,
                  }}
                >
                  {item.isReply ? (
                    <CornerDownRight size={11} color={colors.primary} />
                  ) : (
                    <MessageSquare size={11} color={colors.primary} />
                  )}
                  <Text style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>
                    {item.isReply ? tr('Resposta') : tr('Comentário')}
                  </Text>
                </View>
              </View>

              <TranslatableUserText
                text={item.content}
                quote
                compact
                style={{
                  fontSize: 13,
                  lineHeight: 18.5,
                  color: colors.foreground,
                  fontStyle: 'italic',
                }}
              />

              <Text style={{ fontSize: 10.5, color: colors.mutedForeground }}>
                {tr('Na comunidade de')} {item.albumTitle} • {item.timeAgo}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View
              style={{
                marginHorizontal: 14,
                paddingVertical: 32,
                paddingHorizontal: 20,
                borderRadius: 16,
                borderWidth: 1,
                backgroundColor: colors.card,
                borderColor: colors.border,
                alignItems: 'center',
                gap: 8,
              }}
            >
              <MessageSquare size={30} color={colors.mutedForeground} />
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '800',
                  color: colors.foreground,
                  textAlign: 'center',
                }}
              >
                {tr('Nenhuma atividade em comunidades')}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: colors.mutedForeground,
                  textAlign: 'center',
                  lineHeight: 18,
                }}
              >
                {tr('Comentários e respostas feitos em comunidades de álbuns aparecerão aqui.')}
              </Text>
            </View>
          }
        />
      ) : (
      <FlatList
        ref={historyListRef}
        data={displayedHistoryPosts}
        keyExtractor={historyKeyExtractor}
        renderItem={renderHistoryItem}
        ItemSeparatorComponent={renderHistorySeparator}
        ListHeaderComponent={profileHeaderElement}
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        onScroll={!isVisiting ? handleTabBarScroll : undefined}
        scrollEventThrottle={32}
        onEndReached={handleLoadMoreHistory}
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
      />
      )}

      {/* Modal de Opções do Perfil Visitado (Amigo, Bloquear, Denunciar, Compartilhar) */}
      <SmoothModal
        visible={isUserOptionsOpen}
        onClose={() => setIsUserOptionsOpen(false)}
        variant="sheet"
      >
        <View
          style={[
            styles.mediaModalSheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 14 : 22,
            },
          ]}
        >
          <View style={styles.mediaModalHandle} />
          <View style={styles.mediaModalHeader}>
            <Text style={[styles.mediaModalTitle, { color: colors.foreground }]}>
              {tr(`Opções para @${displayProfile.username}`)}
            </Text>
            <TouchableOpacity
              onPress={() => setIsUserOptionsOpen(false)}
              style={[styles.mediaModalCloseBtn, { backgroundColor: colors.secondary }]}
            >
              <X size={16} color={colors.foreground} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => {
              setIsUserOptionsOpen(false);
              handleShareProfile();
            }}
            style={[
              styles.mediaOptionRow,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
            activeOpacity={0.8}
          >
            <View style={[styles.mediaOptionIcon, { backgroundColor: `${colors.primary}22` }]}>
              <Share2 size={17} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.mediaOptionTitle, { color: colors.foreground }]}>
                {tr('Compartilhar perfil')}
              </Text>
              <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                {tr(`Enviar link de @${displayProfile.username}`)}
              </Text>
            </View>
          </TouchableOpacity>

          {relationshipStatus !== 'blocked_by_me' &&
            relationshipStatus !== 'blocked_by_them' && (
              <TouchableOpacity
                onPress={() => {
                  setIsUserOptionsOpen(false);
                  handleFriendPrimaryAction();
                }}
                style={[
                  styles.mediaOptionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.mediaOptionIcon,
                    {
                      backgroundColor:
                        relationshipStatus === 'friends'
                          ? `${colors.destructive}18`
                          : `${colors.emerald}20`,
                    },
                  ]}
                >
                  {relationshipStatus === 'friends' ? (
                    <UserMinus size={17} color={colors.destructive} />
                  ) : (
                    <UserPlus size={17} color={colors.emerald} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.mediaOptionTitle, { color: colors.foreground }]}>
                    {relationshipStatus === 'friends'
                      ? tr('Desfazer amizade')
                      : relationshipStatus === 'pending_sent'
                        ? tr('Cancelar solicitação de amizade')
                        : relationshipStatus === 'pending_received'
                          ? tr('Aceitar solicitação de amizade')
                          : tr('Adicionar amigo')}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                    {relationshipStatus === 'friends'
                      ? tr('Deixar de ver atividades na tela inicial')
                      : tr('Conectar para acompanhar avaliações na tela inicial')}
                  </Text>
                </View>
              </TouchableOpacity>
            )}

          {relationshipStatus !== 'blocked_by_me' &&
            relationshipStatus !== 'blocked_by_them' && (
              <TouchableOpacity
                onPress={handleToggleMuteUser}
                style={[
                  styles.mediaOptionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.mediaOptionIcon,
                    { backgroundColor: `${colors.primary}18` },
                  ]}
                >
                  {isUserMuted ? (
                    <Volume2 size={17} color={colors.primary} />
                  ) : (
                    <VolumeX size={17} color={colors.mutedForeground} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.mediaOptionTitle, { color: colors.foreground }]}>
                    {isUserMuted ? tr('Reativar usuário') : tr('Silenciar usuário')}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                    {isUserMuted
                      ? tr('Voltar a exibir avaliações desta conta no feed')
                      : tr('Oculta avaliações do seu feed sem desfazer amizade')}
                  </Text>
                </View>
              </TouchableOpacity>
            )}

          <TouchableOpacity
            onPress={
              relationshipStatus === 'blocked_by_me'
                ? handleUnblockUser
                : handleBlockUser
            }
            style={[
              styles.mediaOptionRow,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.mediaOptionIcon,
                { backgroundColor: `${colors.destructive}18` },
              ]}
            >
              {relationshipStatus === 'blocked_by_me' ? (
                <ShieldOff size={17} color={colors.destructive} />
              ) : (
                <Ban size={17} color={colors.destructive} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.mediaOptionTitle, { color: colors.destructive }]}>
                {relationshipStatus === 'blocked_by_me'
                  ? tr('Desbloquear usuário')
                  : tr('Bloquear usuário')}
              </Text>
              <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                {relationshipStatus === 'blocked_by_me'
                  ? tr('Voltar a ver avaliações e permitir conexão')
                  : tr('Oculta avaliações e remove amizade imediatamente')}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setIsUserOptionsOpen(false);
              setSelectedReportReason(REPORT_REASONS[0]);
              setIsReportModalOpen(true);
            }}
            style={[
              styles.mediaOptionRow,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
            activeOpacity={0.8}
          >
            <View style={[styles.mediaOptionIcon, { backgroundColor: 'rgba(245, 158, 11, 0.16)' }]}>
              <Flag size={17} color="#f59e0b" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.mediaOptionTitle, { color: colors.foreground }]}>
                {tr('Denunciar perfil')}
              </Text>
              <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                {tr('Reportar comportamento abusivo ou spam')}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </SmoothModal>

      {/* Modal de Denúncia de Perfil */}
      <SmoothModal
        visible={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        variant="sheet"
      >
        <View
          style={[
            styles.mediaModalSheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 14 : 22,
            },
          ]}
        >
          <View style={styles.mediaModalHandle} />
          <View style={styles.mediaModalHeader}>
            <Text style={[styles.mediaModalTitle, { color: colors.foreground }]}>
              {tr(`Denunciar @${displayProfile.username}`)}
            </Text>
            <TouchableOpacity
              onPress={() => setIsReportModalOpen(false)}
              style={[styles.mediaModalCloseBtn, { backgroundColor: colors.secondary }]}
            >
              <X size={16} color={colors.foreground} />
            </TouchableOpacity>
          </View>

          <Text style={{ fontSize: 12.5, color: colors.mutedForeground, marginBottom: 4 }}>
            {tr('Selecione o motivo da denúncia:')}
          </Text>

          {REPORT_REASONS.map((reason) => {
            const isSelected = selectedReportReason === reason;
            return (
              <TouchableOpacity
                key={reason}
                onPress={() => setSelectedReportReason(reason)}
                activeOpacity={0.8}
                style={[
                  styles.reportReasonRow,
                  {
                    backgroundColor: isSelected
                      ? `${colors.primary}18`
                      : colors.secondary,
                    borderColor: isSelected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: isSelected ? '800' : '600',
                    color: isSelected ? colors.primary : colors.foreground,
                    flex: 1,
                  }}
                >
                  {tr(reason)}
                </Text>
                {isSelected && <Check size={15} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            onPress={handleSubmitReport}
            disabled={isSubmittingReport}
            activeOpacity={0.85}
            style={[
              styles.reportSubmitBtn,
              {
                backgroundColor: colors.destructive,
                opacity: isSubmittingReport ? 0.65 : 1,
              },
            ]}
          >
            {isSubmittingReport ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={{ color: '#fff', fontSize: 13.5, fontWeight: '800' }}>
                {tr('Enviar denúncia')}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </SmoothModal>

      {/* Modal de escolha de foto (Avatar ou Capa) */}
      <SmoothModal
        visible={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        variant="sheet"
      >
        <View
          style={[
            styles.mediaModalSheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 14 : 22,
            },
          ]}
        >
            <View style={styles.mediaModalHandle} />
            <View style={styles.mediaModalHeader}>
              <Text style={[styles.mediaModalTitle, { color: colors.foreground }]}>
                {mediaPickerTarget === 'avatar'
                  ? tr('Alterar foto de avatar')
                  : tr('Alterar foto de capa')}
              </Text>
              <TouchableOpacity
                onPress={() => setMediaPickerTarget(null)}
                style={[styles.mediaModalCloseBtn, { backgroundColor: colors.secondary }]}
              >
                <X size={16} color={colors.foreground} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() =>
                mediaPickerTarget &&
                handleSelectProfileMedia(mediaPickerTarget, 'library')
              }
              style={[
                styles.mediaOptionRow,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.mediaOptionIcon,
                  { backgroundColor: `${colors.primary}22` },
                ]}
              >
                <ImageIcon size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.mediaOptionTitle, { color: colors.foreground }]}>
                  {tr('Escolher da Galeria')}
                </Text>
                <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                  {tr('Selecione uma imagem salva no seu dispositivo')}
                </Text>
              </View>
            </TouchableOpacity>

            {Platform.OS !== 'web' && (
              <TouchableOpacity
                onPress={() =>
                  mediaPickerTarget &&
                  handleSelectProfileMedia(mediaPickerTarget, 'camera')
                }
                style={[
                  styles.mediaOptionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.mediaOptionIcon,
                    { backgroundColor: `${colors.emerald}22` },
                  ]}
                >
                  <Camera size={18} color={colors.emerald} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.mediaOptionTitle, { color: colors.foreground }]}>
                    {tr('Tirar Foto com a Câmera')}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                    {tr('Capture uma nova foto agora')}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
      </SmoothModal>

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

export default function ProfileScreen() {
  return <ProfileView />;
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 110,
  },
  bannerBox: {
    width: '100%',
    height: 165,
    overflow: 'hidden',
    position: 'relative',
  },
  bannerImg: {
    width: '100%',
    height: '100%',
  },
  bannerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  topHeaderBar: {
    position: 'absolute',
    top: 12,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 25,
  },
  topRightActionsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(9,9,11,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainCard: {
    marginTop: -22,
    marginHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  avatarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: -32,
  },
  avatarWrapper: {
    position: 'relative',
    borderWidth: 3,
    borderRadius: 999,
  },
  avatarImg: {
    width: 64,
    height: 64,
    borderRadius: 999,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityRightCol: {
    flex: 1,
    paddingBottom: 2,
  },
  userName: {
    fontSize: 18,
    fontWeight: '900',
  },
  handleText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 0,
  },
  bioText: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.9,
  },
  socialsRow: {
    gap: 8,
    paddingTop: 0,
  },
  socialCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unifiedStatsCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 4,
  },
  unifiedStatsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  unifiedStatItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    minWidth: 70,
    gap: 3,
  },
  unifiedStatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  unifiedStatValue: {
    fontSize: 14,
    fontWeight: '900',
  },
  unifiedStatLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  pipeDivider: {
    width: 1,
    height: 22,
    marginHorizontal: 2,
    opacity: 0.7,
  },
  historyTabsRow: {
    gap: 8,
    marginTop: 14,
    marginBottom: 12,
    paddingHorizontal: 14,
  },
  historyTabChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  historyModeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  feedHistoryContainer: {
    gap: 16,
    paddingHorizontal: 14,
  },
  feedHistoryContainerSocial: {
    gap: 0,
    paddingHorizontal: 0,
  },
  feedDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  activityItemCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 11,
  },
  activityRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  activityThumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
  },
  listIconBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityHeaderLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  typeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  activityTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  activityComment: {
    fontSize: 11.5,
    fontStyle: 'italic',
    marginTop: 2,
    opacity: 0.9,
  },
  deleteIconBtn: {
    padding: 6,
  },
  bannerEditBtn: {
    position: 'absolute',
    right: 14,
    bottom: 30,
    zIndex: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(9,9,11,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  bannerEditBtnText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  mediaLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    zIndex: 30,
  },
  mediaLoadingText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  avatarLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  mediaModalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    padding: 18,
    gap: 12,
  },
  mediaModalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(150,150,150,0.4)',
    alignSelf: 'center',
    marginBottom: 2,
  },
  mediaModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  mediaModalTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  mediaModalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  mediaOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaOptionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  socialActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  socialPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  socialPrimaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  socialIconOnlyBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedNoticeCard: {
    marginHorizontal: 14,
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  reportReasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  reportSubmitBtn: {
    marginTop: 6,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
