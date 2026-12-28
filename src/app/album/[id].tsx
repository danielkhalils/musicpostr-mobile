import { AwardLogo } from '@/components/AwardLogo';
import Svg, {
  Defs,
  Image as SvgImage,
  LinearGradient as SvgLinearGradient,
  Mask,
  Rect,
  Stop,
} from 'react-native-svg';
import { CoverImage } from '@/components/CoverImage';
import { CreditPersonAvatar } from '@/components/CreditPersonAvatar';
import { FavoriteTrackBadge } from '@/components/FavoriteTrackBadge';
import { FavoriteCelebration } from '@/components/FavoriteCelebration';
import { KeyboardAwareSheetModal } from '@/components/KeyboardAwareSheetModal';
import { MobileHeader } from '@/components/MobileHeader';
import { ShareableReviewCard } from '@/components/ShareableReviewCard';
import { SmoothModal } from '@/components/SmoothModal';
import { StreamingIcon } from '@/components/StreamingIcon';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { showConfirmDialog } from '@/context/ConfirmModalContext';
import { useAppTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useActivityCardMode } from '@/hooks/use-activity-card-mode';
import { useTranslatedText } from '@/hooks/use-translated-text';
import {
  getCachedArtistImage,
  resolveArtistImage,
} from '@/services/artistImage.service';
import {
  addAlbumToUserListInSupabase,
  createUserListInSupabase,
  getAlbumAwardsFromSupabase,
  getAlbumFromSupabase,
  getFollowedArtistIdsFromSupabase,
  isAlbumFavoritedInSupabase,
  submitAlbumReviewToSupabase,
  toggleFavoriteAlbumInSupabase,
  toggleFollowArtistInSupabase,
  toggleListenedAlbumInSupabase,
  toggleReviewLikeInSupabase,
} from '@/services/catalog.service';
import {
  findAlbumCoverArt,
  optimizeCoverUrl,
  type CoverArtResult,
} from '@/services/coverArt.service';
import {
  fetchAlbumCreditsFromApi,
  fetchTrackCreditsOnDemand,
  normalizeCreditTrackKey,
  type AlbumCreditsResult,
  type TrackCreditsData,
} from '@/services/credits.service';
import {
  fetchAlbumDetailsFromMusicBrainz,
  getFallbackImageUrl,
  notifyCatalogUpdated,
  type AlbumAward,
  type AlbumUserReview,
  type CatalogAlbum,
  type UserListRecord,
} from '@/services/musicBrainz.service';
import {
  deleteReviewFromSupabase,
  getUserFriends,
  getUserListsFromSupabase,
} from '@/services/profile.service';
import { safeGoBack } from '@/utils/navigation';
import { formatRating } from '@/utils/rating';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as ExpoImage } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Award,
  Check,
  Clock,
  Headphones,
  Heart,
  Info,
  ListPlus,
  Mic,
  ChevronRight,
  MoreVertical,
  Music,
  Plus,
  Quote,
  Share2,
  Star,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { Fragment, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const getScoreColor = (score: number) => {
  if (score >= 8.5) return '#10b981';
  if (score >= 7.0) return '#84cc16';
  if (score >= 5.0) return '#eab308';
  if (score >= 3.0) return '#f97316';
  return '#ef4444';
};

const GEN_Z_PHRASES: Record<number, { text: string; color: string }> = {
  0: { text: 'Dê sua nota para o álbum...', color: '#a1a1aa' },
  1: { text: '💀 Intakável, horrível de ouvir', color: '#ef4444' },
  2: { text: '🗑️ Muito fraco, total decepção', color: '#ef4444' },
  3: { text: '😬 Bem ruinzinho, não curti', color: '#f97316' },
  4: { text: '🥱 Meio sem graça, passa batido', color: '#f97316' },
  5: { text: '😐 Mediano, nada demais', color: '#eab308' },
  6: { text: '🎧 Bonzinho, dá para curtir', color: '#eab308' },
  7: { text: '🔥 Muito bom, curti bastante!', color: '#84cc16' },
  8: { text: '✨ Incrível, viciante demais', color: '#84cc16' },
  9: { text: '🛐 Obra-prima, perfeito do início ao fim', color: '#10b981' },
  10: { text: '🤯 Lendário! Simplesmente impecável!', color: '#10b981' },
};

export default function AlbumDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, isDark } = useAppTheme();
  const { settings, t, tr } = useSettings();
  const { showToast } = useToast();
  const { user, profile: authProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const { mode: cardMode } = useActivityCardMode();

  const [album, setAlbum] = useState<CatalogAlbum | null>(null);
  const [awards, setAwards] = useState<AlbumAward[]>([]);
  const [visibleAwardsCount, setVisibleAwardsCount] = useState<number>(5);
  const [awardsFilter, setAwardsFilter] = useState<'all' | 'wins' | 'nominations'>('all');
  const [isLoadingAwards, setIsLoadingAwards] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingTracks, setIsLoadingTracks] = useState<boolean>(false);

  const [rating, setRating] = useState<number>(0);
  const [reviewText, setReviewText] = useState<string>('');
  const [favoriteTrack, setFavoriteTrack] = useState<string>('');
  const [postSuccess, setPostSuccess] = useState<boolean>(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [isDeletingReview, setIsDeletingReview] = useState<boolean>(false);

  const [isCoverViewerOpen, setIsCoverViewerOpen] = useState<boolean>(false);
  const [coverSide, setCoverSide] = useState<'front' | 'back'>('front');
  const [coverArt, setCoverArt] = useState<CoverArtResult | null>(null);
  const [isLoadingCoverArt, setIsLoadingCoverArt] = useState<boolean>(false);

  const [isReviewModalOpen, setIsReviewModalOpen] = useState<boolean>(false);
  const [isListModalOpen, setIsListModalOpen] = useState<boolean>(false);
  const [isOptionsMenuOpen, setIsOptionsMenuOpen] = useState<boolean>(false);
  const [showFavoriteCelebration, setShowFavoriteCelebration] = useState<boolean>(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [followedArtistIds, setFollowedArtistIds] = useState<string[]>([]);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [friendUsernames, setFriendUsernames] = useState<Set<string>>(new Set());
  const [userLists, setUserLists] = useState<UserListRecord[]>([]);
  const [listSuccessMessage, setListSuccessMessage] = useState<string | null>(null);
  const [newCustomListTitle, setNewCustomListTitle] = useState<string>('');
  const [isLoadingLists, setIsLoadingLists] = useState<boolean>(false);
  const [savingListId, setSavingListId] = useState<string | null>(null);
  const [isCreatingList, setIsCreatingList] = useState<boolean>(false);

  const [scoreSlideIndex, setScoreSlideIndex] = useState<number>(0);
  const scoreSliderRef = useRef<any>(null);
  const reviewScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const screenWidth = Dimensions.get('window').width;
  const scorePagerWidth = screenWidth - 40;

  const [submittedReviews, setSubmittedReviews] = useState<AlbumUserReview[]>([]);

  // Créditos do álbum e modal de créditos por faixa (estilo streaming)
  const [albumCredits, setAlbumCredits] = useState<AlbumCreditsResult | null>(null);
  const [isLoadingCredits, setIsLoadingCredits] = useState<boolean>(false);
  const [showAllCredits, setShowAllCredits] = useState<boolean>(false);
  const [selectedTrackForCredits, setSelectedTrackForCredits] = useState<{
    id: string;
    title: string;
    duration: number;
  } | null>(null);
  const [isTrackCreditsModalOpen, setIsTrackCreditsModalOpen] = useState<boolean>(false);
  const [activeTrackCredits, setActiveTrackCredits] = useState<TrackCreditsData | null>(null);
  const [isLoadingTrackCredits, setIsLoadingTrackCredits] = useState<boolean>(false);
  const translatedTrackDescription = useTranslatedText(activeTrackCredits?.description, {
    waitForTranslation: true,
  });
  const isTrackInfoLoading =
    isLoadingTrackCredits ||
    (Boolean(activeTrackCredits?.description) && !translatedTrackDescription);

  // Animação estilo Plavio da barra inferior flutuante (contrai altura + laterais ao rolar para baixo e expande ao parar)
  const [bottomBarAnim] = useState(() => new Animated.Value(1));
  const lastAlbumScrollYRef = useRef(0);
  const isAlbumBarCompactRef = useRef(false);
  const albumScrollIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAlbumScrollIdleTimer = () => {
    if (albumScrollIdleTimerRef.current) {
      clearTimeout(albumScrollIdleTimerRef.current);
      albumScrollIdleTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearAlbumScrollIdleTimer();
    };
  }, []);

  const animateAlbumBottomBar = (expanded: boolean) => {
    Animated.timing(bottomBarAnim, {
      toValue: expanded ? 1 : 0,
      duration: settings.reduceMotion ? 0 : expanded ? 320 : 240,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  };

  const handleAlbumScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const currentY = Math.max(0, e.nativeEvent.contentOffset.y);
    const dy = currentY - lastAlbumScrollYRef.current;

    if (currentY <= 16) {
      clearAlbumScrollIdleTimer();
      if (isAlbumBarCompactRef.current) {
        isAlbumBarCompactRef.current = false;
        animateAlbumBottomBar(true);
      }
      lastAlbumScrollYRef.current = currentY;
      return;
    }

    if (dy > 10 && currentY > 28) {
      if (!isAlbumBarCompactRef.current) {
        isAlbumBarCompactRef.current = true;
        animateAlbumBottomBar(false);
      }
      lastAlbumScrollYRef.current = currentY;
    } else if (dy < -10) {
      clearAlbumScrollIdleTimer();
      if (isAlbumBarCompactRef.current) {
        isAlbumBarCompactRef.current = false;
        animateAlbumBottomBar(true);
      }
      lastAlbumScrollYRef.current = currentY;
    }

    if (isAlbumBarCompactRef.current) {
      clearAlbumScrollIdleTimer();
      albumScrollIdleTimerRef.current = setTimeout(() => {
        albumScrollIdleTimerRef.current = null;
        if (isAlbumBarCompactRef.current) {
          isAlbumBarCompactRef.current = false;
          animateAlbumBottomBar(true);
        }
      }, 450);
    }
  };

  const albumBarHeight = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [46, 68],
  });
  const albumBarHorizontalInset = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [46, 14],
  });
  const albumBarPaddingHorizontal = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [6, 10],
  });
  const albumBarLabelOpacity = bottomBarAnim.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0, 1],
  });
  const albumBarLabelHeight = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 14],
  });
  const albumBarLabelMarginTop = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 2],
  });
  const albumBarIconWidth = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [34, 40],
  });
  const albumBarIconHeight = bottomBarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [32, 30],
  });

  useEffect(() => {
    let active = true;
    if (!user) {
      setFollowedArtistIds([]);
      setUserLists([]);
      setFriendIds(new Set());
      setFriendUsernames(new Set());
      return;
    }
    Promise.all([
      getFollowedArtistIdsFromSupabase(user.id),
      getUserListsFromSupabase({ userId: user.id }),
      getUserFriends({ userId: user.id }),
    ]).then(([fIds, listsData, friendsData]) => {
      if (!active) return;
      setFollowedArtistIds(fIds);
      setUserLists(listsData);
      setFriendIds(
        new Set(friendsData.map((f) => String(f.id)).filter(Boolean))
      );
      setFriendUsernames(
        new Set(
          friendsData
            .map((f) => String(f.username || '').replace(/^@/, '').toLowerCase().trim())
            .filter(Boolean)
        )
      );
    });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    let isMounted = true;
    if (!id) return;

    setAlbum(null);
    setSubmittedReviews([]);
    setCoverArt(null);
    setIsLoading(true);
    setIsLoadingTracks(false);

    const loadAlbum = async () => {
      const [dbAlbum, isFav] = await Promise.all([
        getAlbumFromSupabase(id, user?.id),
        user ? isAlbumFavoritedInSupabase(user.id, id) : Promise.resolve(false),
      ]);

      if (!isMounted) return;
      setVisibleAwardsCount(5);
      setAwardsFilter('all');

      // Se o álbum já veio completo do Supabase (com faixas), exibe imediatamente
      if (dbAlbum && dbAlbum.tracks && dbAlbum.tracks.data.length > 0) {
        const completeAlbum: CatalogAlbum = { ...dbAlbum, isFavorite: isFav };
        setAlbum(completeAlbum);
        setSubmittedReviews(completeAlbum.reviews || []);
        setIsLoading(false);
        setIsLoadingTracks(false);
        return;
      }

      // Caso contrário, aguarda o carregamento completo das informações e faixas antes de exibir a tela
      const mbAlbum = await fetchAlbumDetailsFromMusicBrainz(id).catch(() => null);
      if (!isMounted) return;

      if (dbAlbum) {
        const mergedAlbum: CatalogAlbum = {
          ...dbAlbum,
          isFavorite: isFav,
          tracks: mbAlbum?.tracks?.data?.length ? mbAlbum.tracks : dbAlbum.tracks,
          releaseId: dbAlbum.releaseId || mbAlbum?.releaseId,
        };
        setAlbum(mergedAlbum);
        setSubmittedReviews(mergedAlbum.reviews || []);
      } else if (mbAlbum) {
        const completeMb: CatalogAlbum = { ...mbAlbum, isFavorite: isFav };
        setAlbum(completeMb);
        setSubmittedReviews(completeMb.reviews || []);
      }

      setIsLoading(false);
      setIsLoadingTracks(false);
    };

    loadAlbum();

    return () => {
      isMounted = false;
    };
  }, [id, user]);

  // Busca premiações e indicações oficiais do álbum (Supabase + Wikidata + Wikipedia)
  // assim que o título e o artista do álbum estiverem carregados
  useEffect(() => {
    let active = true;
    if (!id || !album?.title) return;

    setIsLoadingAwards(true);
    getAlbumAwardsFromSupabase(
      id,
      album.title,
      album.artist?.name,
      album.release_date
    )
      .then((resolvedAwards) => {
        if (active) setAwards(resolvedAwards);
      })
      .finally(() => {
        if (active) setIsLoadingAwards(false);
      });

    return () => {
      active = false;
    };
  }, [id, album?.title, album?.artist?.name, album?.release_date]);

  const handlePostReview = async () => {
    if (!album || isSubmittingReview) return;
    if (!user) {
      setIsReviewModalOpen(false);
      router.push('/login' as any);
      return;
    }
    if (!reviewText.trim() && rating === 0) return;

    const chosenRating = rating || 8;
    const defaultPhrase =
      GEN_Z_PHRASES[Math.floor(chosenRating)]?.text ||
      'Avaliação sem comentário escrito.';
    const chosenReview = reviewText.trim() || defaultPhrase;

    const fallbackUsername =
      authProfile?.username ||
      user.email?.split('@')[0] ||
      'user';
    const fallbackDisplayName =
      authProfile?.full_name ||
      fallbackUsername;

    setIsSubmittingReview(true);
    try {
      const { review: created, isEdited, error } = await submitAlbumReviewToSupabase({
        album,
        userId: user.id,
        displayName: fallbackDisplayName,
        username: fallbackUsername,
        avatarUrl: authProfile?.avatar_url || '',
        rating: chosenRating,
        comment: chosenReview,
        favoriteTrack: favoriteTrack.trim() || undefined,
      });

      if (error || !created) {
        showToast({
          title: tr('Erro ao publicar avaliação'),
          subtitle: error || tr('Tente novamente em instantes.'),
          type: 'error',
        });
        return;
      }

      const nextReviews = isEdited
        ? submittedReviews.map((r) =>
            String(r.id) === String(created.id) || (r.userId && r.userId === user.id)
              ? created
              : r
          )
        : [created, ...submittedReviews];

      const nextTotal = nextReviews.length;
      const nextAvg = Number(
        (
          nextReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) / nextTotal
        ).toFixed(1)
      );

      const wasAlreadyListener = Boolean(
        album.listenedByMe || album.isFavorite || currentUserReview
      );
      const shouldMarkListened = !album.listenedByMe;
      if (shouldMarkListened) {
        await toggleListenedAlbumInSupabase(user.id, album, false);
      }

      setSubmittedReviews(nextReviews);
      setAlbum({
        ...album,
        reviews: nextReviews,
        totalReviews: nextTotal,
        communityRating: nextAvg,
        listenedByMe: true,
        listenersCount: wasAlreadyListener
          ? album.listenersCount
          : album.listenersCount + 1,
      });
      notifyCatalogUpdated();

      setRating(chosenRating);
      setReviewText(chosenReview);
      setFavoriteTrack(created.favoriteTrack || '');
      setPostSuccess(true);
      setIsReviewModalOpen(false);
      const albumCoverUri =
        coverArt?.frontUrl ||
        album.cover_big ||
        album.cover_medium ||
        album.cover_xl ||
        undefined;
      showToast({
        title: isEdited ? tr('Avaliação atualizada') : tr('Avaliação publicada'),
        subtitle: `${album.title} • ${formatRating(chosenRating)}`,
        type: 'rating',
        accentColor: getScoreColor(chosenRating),
        imageUri: albumCoverUri,
      });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const executeDeleteCurrentReview = async () => {
    if (!album || !user || !currentUserReview || isDeletingReview) return;
    setIsDeletingReview(true);
    try {
      const ok = await deleteReviewFromSupabase(currentUserReview.id, user.id);
      if (!ok) {
        showToast({
          title: tr('Erro ao excluir avaliação'),
          subtitle: tr('Tente novamente em instantes.'),
          type: 'error',
        });
        return;
      }

      const nextReviews = submittedReviews.filter(
        (r) => String(r.id) !== String(currentUserReview.id)
      );
      const nextTotal = nextReviews.length;
      const nextAvg =
        nextTotal > 0
          ? Number(
              (
                nextReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0) /
                nextTotal
              ).toFixed(1)
            )
          : 0;

      setSubmittedReviews(nextReviews);
      setAlbum({
        ...album,
        reviews: nextReviews,
        totalReviews: nextTotal,
        communityRating: nextAvg,
      });
      setRating(0);
      setReviewText('');
      setPostSuccess(false);
      setIsReviewModalOpen(false);
      showToast({
        title: tr('Avaliação excluída'),
        subtitle: album.title,
        type: 'info',
        imageUri:
          coverArt?.frontUrl ||
          album.cover_big ||
          album.cover_medium ||
          album.cover_xl ||
          undefined,
      });
    } finally {
      setIsDeletingReview(false);
    }
  };

  const handleDeleteCurrentReview = () => {
    if (!currentUserReview || isDeletingReview || isSubmittingReview) return;
    showConfirmDialog({
      title: 'Excluir avaliação',
      message:
        'Tem certeza que deseja excluir sua avaliação? Ela também será removida da timeline.',
      confirmLabel: 'Excluir',
      cancelLabel: 'Cancelar',
      destructive: true,
      onConfirm: () => executeDeleteCurrentReview(),
    });
  };

  const isFollowingArtist = useMemo(() => {
    const aId = album?.artist?.id;
    if (!aId) return false;
    return followedArtistIds.includes(String(aId));
  }, [album?.artist?.id, followedArtistIds]);

  const handleToggleFollowArtist = async () => {
    if (!album?.artist) return;
    if (!user) {
      router.push('/login' as any);
      return;
    }
    const artistId = String(album.artist.id);
    const currentlyFollowing = followedArtistIds.includes(artistId);
    setFollowedArtistIds((prev) =>
      currentlyFollowing ? prev.filter((item) => item !== artistId) : [...prev, artistId]
    );

    const cachedPhoto = getCachedArtistImage(album.artist.name);
    const [resolvedPhoto] = await Promise.all([
      cachedPhoto !== undefined
        ? Promise.resolve(cachedPhoto)
        : resolveArtistImage(album.artist.name).catch(() => null),
      toggleFollowArtistInSupabase(
        user.id,
        {
          id: artistId,
          name: album.artist.name,
          genre: album.genreName || '',
          imageUrl: cachedPhoto || '',
          nbFans: 0,
        },
        currentlyFollowing
      ),
    ]);

    notifyCatalogUpdated();
    showToast({
      title: currentlyFollowing ? tr('Deixou de seguir') : tr('Seguindo artista'),
      subtitle: album.artist.name,
      type: currentlyFollowing ? 'info' : 'success',
      imageUri: resolvedPhoto || undefined,
    });
  };

  const handleShareAlbum = async () => {
    if (!album) return;
    setIsOptionsMenuOpen(false);
    try {
      await Share.share({
        title: `${album.title} - ${album.artist?.name || 'Artista'}`,
        message: `Confira o álbum "${album.title}" de ${album.artist?.name || 'Artista'} no Musicpostr! Avaliação da comunidade: ${formatRating(album.communityRating)}/10 ⭐`,
      });
    } catch {}
  };

  const handleOpenListModal = async () => {
    if (!user) {
      router.push('/login' as any);
      return;
    }
    setListSuccessMessage(null);
    setIsListModalOpen(true);
    setIsLoadingLists(true);
    try {
      const freshLists = await getUserListsFromSupabase({ userId: user.id });
      setUserLists(freshLists);
    } finally {
      setIsLoadingLists(false);
    }
  };

  const handleAddToList = async (listId: string, listTitle: string) => {
    if (!album || !user || savingListId || isCreatingList) return;
    setSavingListId(listId);
    try {
      const ok = await addAlbumToUserListInSupabase(listId, album);
      if (ok) {
        const freshLists = await getUserListsFromSupabase({ userId: user.id });
        setUserLists(freshLists);
        notifyCatalogUpdated();
        setIsListModalOpen(false);
        showToast({
          title: tr('Adicionado à lista'),
          subtitle: `${album.title} • ${listTitle}`,
          type: 'success',
          imageUri:
            coverArt?.frontUrl ||
            album.cover_big ||
            album.cover_medium ||
            album.cover_xl ||
            undefined,
        });
      } else {
        showToast({
          title: tr('Erro ao salvar na lista'),
          subtitle: tr('Tente novamente em instantes.'),
          type: 'error',
        });
      }
    } finally {
      setSavingListId(null);
    }
  };

  const handleCreateAndAddList = async () => {
    if (!newCustomListTitle.trim() || !album || !user || isCreatingList || savingListId) return;
    if (!settings.isPro && userLists.length >= 3) {
      setIsListModalOpen(false);
      showToast({
        title: tr('Limite de 3 listas atingido'),
        subtitle: tr('Assine o Musicpro para criar listas ilimitadas.'),
        type: 'premium',
      });
      router.push('/musicpro' as any);
      return;
    }
    setIsCreatingList(true);
    try {
      const created = await createUserListInSupabase(
        user.id,
        newCustomListTitle.trim(),
        `Lista criada a partir de ${album.title}`
      );
      if (created) {
        const createdTitle = newCustomListTitle.trim();
        await addAlbumToUserListInSupabase(created.id, album);
        const freshLists = await getUserListsFromSupabase({ userId: user.id });
        setUserLists(freshLists);
        notifyCatalogUpdated();
        setNewCustomListTitle('');
        setIsListModalOpen(false);
        showToast({
          title: tr('Lista criada'),
          subtitle: `${album.title} • ${createdTitle}`,
          type: 'success',
          imageUri:
            coverArt?.frontUrl ||
            album.cover_big ||
            album.cover_medium ||
            album.cover_xl ||
            undefined,
        });
      } else {
        showToast({
          title: tr('Erro ao criar lista'),
          subtitle: tr('Tente novamente em instantes.'),
          type: 'error',
        });
      }
    } finally {
      setIsCreatingList(false);
    }
  };

  const handleToggleListened = async () => {
    if (!album) return;
    if (!user) {
      router.push('/login' as any);
      return;
    }
    const prev = Boolean(album.listenedByMe);
    const hasOtherListenerSignal = Boolean(album.isFavorite || currentUserReview);
    const nextListenersCount = hasOtherListenerSignal
      ? album.listenersCount
      : Math.max(0, prev ? album.listenersCount - 1 : album.listenersCount + 1);
    setAlbum({
      ...album,
      listenedByMe: !prev,
      listenersCount: nextListenersCount,
    });
    await toggleListenedAlbumInSupabase(user.id, album, prev);
    notifyCatalogUpdated();
    showToast({
      title: prev ? tr('Removido dos ouvidos') : tr('Marcado como ouvido'),
      subtitle: album.title,
      type: prev ? 'info' : 'success',
      imageUri:
        coverArt?.frontUrl ||
        album.cover_big ||
        album.cover_medium ||
        album.cover_xl ||
        undefined,
    });
  };

  const handleToggleFavorite = async () => {
    if (!album) return;
    if (!user) {
      router.push('/login' as any);
      return;
    }
    const prevFav = Boolean(album.isFavorite);
    if (!prevFav) {
      setShowFavoriteCelebration(true);
    }
    const hasOtherListenerSignal = Boolean(album.listenedByMe || currentUserReview);
    const nextListenersCount = hasOtherListenerSignal
      ? album.listenersCount
      : Math.max(0, prevFav ? album.listenersCount - 1 : album.listenersCount + 1);
    setAlbum({
      ...album,
      isFavorite: !prevFav,
      listenersCount: nextListenersCount,
    });
    const isFav = await toggleFavoriteAlbumInSupabase(user.id, album);
    setAlbum((curr) => {
      if (!curr) return curr;
      const resolvedListenersCount = hasOtherListenerSignal
        ? curr.listenersCount
        : isFav === !prevFav
          ? curr.listenersCount
          : Math.max(0, isFav ? album.listenersCount + 1 : album.listenersCount - 1);
      return { ...curr, isFavorite: isFav, listenersCount: resolvedListenersCount };
    });
    notifyCatalogUpdated();
    showToast({
      title: isFav ? tr('Adicionado aos favoritos') : tr('Removido dos favoritos'),
      subtitle: album.title,
      type: isFav ? 'favorite' : 'info',
      imageUri:
        coverArt?.frontUrl ||
        album.cover_big ||
        album.cover_medium ||
        album.cover_xl ||
        undefined,
    });
  };

  const formatDuration = (seconds: number) => {
    if (!seconds) return '—:—';
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds < 10 ? '0' : ''}${remainingSeconds}`;
  };

  const currentUserReview = useMemo(() => {
    if (!album || !user) return null;
    const myUsername = (authProfile?.username || '').toLowerCase();
    const myName = (authProfile?.full_name || '').toLowerCase();

    const foundInSubmitted = submittedReviews.find(
      (r) =>
        (r.userId && r.userId === user.id) ||
        (r.username && myUsername && r.username.toLowerCase() === myUsername) ||
        (r.user && myName && r.user.toLowerCase() === myName)
    );
    if (foundInSubmitted) {
      return {
        id: String(foundInSubmitted.id),
        albumId: album.id,
        albumTitle: album.title,
        artistName: album.artist?.name || 'Artista',
        coverUrl: album.cover_medium || album.cover_big,
        rating: foundInSubmitted.rating,
        comment: foundInSubmitted.comment,
        favoriteTrack: foundInSubmitted.favoriteTrack,
        date: foundInSubmitted.date || 'Recente',
      };
    }
    return null;
  }, [album, submittedReviews, authProfile, user]);

  useEffect(() => {
    if (currentUserReview) {
      setRating(Number(currentUserReview.rating) || 0);
      setReviewText(currentUserReview.comment || '');
      if (currentUserReview.favoriteTrack) {
        setFavoriteTrack(currentUserReview.favoriteTrack);
      }
    }
  }, [currentUserReview?.id, album?.id]);

  const handleStepRating = (delta: number) => {
    const base = rating > 0 ? rating : 5;
    const next = Math.min(10, Math.max(1, Number((base + delta).toFixed(1))));
    setRating(next);
  };

  const handleStarPress = (starIndex: number) => {
    if (starIndex === 10) {
      setRating(10);
      return;
    }
    const currentBase = Math.floor(rating);
    if (currentBase === starIndex) {
      const currentDec = Math.round((rating - currentBase) * 10);
      const nextDec = (currentDec + 1) % 10;
      const nextVal = Number((starIndex + nextDec * 0.1).toFixed(1));
      setRating(nextVal);
    } else {
      setRating(starIndex);
    }
  };

  const handleToggleReviewLike = async (reviewId: string) => {
    const target = submittedReviews.find((r) => String(r.id) === reviewId);
    if (!target) return;
    const prevLiked = Boolean(target.likedByMe);

    setSubmittedReviews((prev) =>
      prev.map((r) =>
        String(r.id) === reviewId
          ? {
              ...r,
              likedByMe: !prevLiked,
              likes: Math.max(0, prevLiked ? (r.likes || 0) - 1 : (r.likes || 0) + 1),
            }
          : r
      )
    );

    if (user) {
      await toggleReviewLikeInSupabase(reviewId, user.id, prevLiked);
    }
  };

  // Avaliações exclusivamente de amigos (correspondência por userId ou username normalizado)
  const friendReviews = useMemo(() => {
    const friendsOnly: (AlbumUserReview & { isFriend: boolean })[] = submittedReviews
      .filter((rev) => {
        const byId = Boolean(rev.userId) && friendIds.has(String(rev.userId));
        const normalizedUsername = String(rev.username || '')
          .replace(/^@/, '')
          .toLowerCase()
          .trim();
        const byUsername =
          Boolean(normalizedUsername) && friendUsernames.has(normalizedUsername);
        return byId || byUsername;
      })
      .map((rev) => ({
        ...rev,
        isFriend: true,
      }));

    return friendsOnly.sort((a, b) => {
      const scoreA = (a.likes || 0) + (a.commentsCount || 0) * 2;
      const scoreB = (b.likes || 0) + (b.commentsCount || 0) * 2;
      return scoreB - scoreA;
    });
  }, [submittedReviews, friendIds, friendUsernames]);

  const trackTitlesList = useMemo(
    () => (album?.tracks?.data || []).map((t) => t.title).filter(Boolean),
    [album?.tracks?.data]
  );

  // Carrega créditos oficiais (produtores, escritores, engenheiros, músicos) via Genius + MusicBrainz
  useEffect(() => {
    let alive = true;
    if (!album?.id || !album?.title) {
      setAlbumCredits(null);
      setIsLoadingCredits(false);
      return;
    }

    setShowAllCredits(false);
    setIsLoadingCredits(true);
    fetchAlbumCreditsFromApi({
      albumId: album.id,
      releaseId: album.releaseId,
      albumTitle: album.title,
      artistName: album.artist?.name || '',
      trackTitles: trackTitlesList,
    })
      .then((res) => {
        if (alive) setAlbumCredits(res);
      })
      .catch(() => {
        if (alive) setAlbumCredits(null);
      })
      .finally(() => {
        if (alive) setIsLoadingCredits(false);
      });

    return () => {
      alive = false;
    };
  }, [album?.id, album?.releaseId, album?.title, album?.artist?.name, trackTitlesList]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <MobileHeader />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  if (!album) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <MobileHeader />
        <View style={styles.centerBox}>
          <Text style={{ color: colors.mutedForeground, fontSize: 14 }}>
            {tr('Álbum não encontrado.')}
          </Text>
          <TouchableOpacity
            onPress={() => safeGoBack('/(tabs)/index')}
            style={[
              styles.backPillBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.foreground, fontWeight: '700' }}>
              Voltar
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const coverImage = album.cover_medium || album.cover_big || album.cover_xl;
  const hdCoverImage = album.cover_xl || album.cover_big || album.cover_medium;
  const artistId = album.artist?.id || '';
  const artistName = album.artist?.name || 'Artista';
  const userHasReviewed = Boolean(
    postSuccess ||
      (user &&
        (album.reviews || []).some(
          (r: any) =>
            (r.userId && r.userId === user.id) ||
            (authProfile?.username &&
              String(r.username || '').toLowerCase() ===
                authProfile.username.toLowerCase())
        ))
  );
  const hideCommunityAvg =
    !settings.showCommunityRatingBeforeReview && !userHasReviewed;
  const averageRating = hideCommunityAvg ? '?' : formatRating(album.communityRating);
  const currentGenZ = GEN_Z_PHRASES[Math.floor(rating)] || GEN_Z_PHRASES[0];

  const handleOpenTrackCredits = async (track: {
    id: string;
    title: string;
    duration: number;
  }) => {
    setSelectedTrackForCredits(track);
    setIsTrackCreditsModalOpen(true);
    const trackKey = normalizeCreditTrackKey(track.title);
    const preloaded = albumCredits?.trackCreditsByKey.get(trackKey);
    if (preloaded && preloaded.people.length > 0 && preloaded.description) {
      setActiveTrackCredits(preloaded);
      setIsLoadingTrackCredits(false);
      return;
    }

    setActiveTrackCredits(preloaded || null);
    setIsLoadingTrackCredits(true);
    try {
      const fetched = await fetchTrackCreditsOnDemand({
        trackTitle: track.title,
        artistName: album?.artist?.name || '',
        recordingId: preloaded?.recordingId || track.id,
      });
      setActiveTrackCredits(fetched);
    } finally {
      setIsLoadingTrackCredits(false);
    }
  };

  const formatAlbumTotalDuration = (
    tracksList?: { duration: number }[]
  ): string => {
    if (!Array.isArray(tracksList) || tracksList.length === 0) return '—';
    const totalSec = tracksList.reduce(
      (acc, trItem) => acc + (Number(trItem.duration) || 0),
      0
    );
    if (totalSec <= 0) return '—';
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.round((totalSec % 3600) / 60);
    if (hours > 0) {
      return mins > 0 ? `${hours}h ${mins} min` : `${hours}h`;
    }
    return `${Math.max(1, mins)} min`;
  };

  const totalAlbumDuration = formatAlbumTotalDuration(album?.tracks?.data);

  const friendsRated = friendReviews.filter((r) => r.isFriend && r.rating > 0);
  const friendsAverage =
    friendsRated.length > 0
      ? friendsRated.reduce((acc, r) => acc + Number(r.rating), 0) / friendsRated.length
      : null;

  // Exibir as 5 mais relevantes dos amigos
  const displayedReviews = friendReviews.slice(0, 5);

  const recordTypeLabel =
    album.record_type === 'ep'
      ? t('album.officialEp')
      : album.record_type === 'single'
        ? t('album.officialSingle')
        : t('album.officialAlbum');

  const handleOpenCoverModal = () => {
    setIsCoverViewerOpen(true);
    setCoverSide('front');
    if (!coverArt && !isLoadingCoverArt) {
      setIsLoadingCoverArt(true);
      findAlbumCoverArt(album.title, artistName, album.id, album.releaseId)
        .then((result) => setCoverArt(result))
        .catch(() => setCoverArt(null))
        .finally(() => setIsLoadingCoverArt(false));
    }
  };

  const activeCoverUrl = coverArt
    ? coverSide === 'front'
      ? coverArt.frontUrl
      : coverArt.backUrl ?? hdCoverImage
    : hdCoverImage;

  const streamingLinks = [
    {
      label: 'Spotify',
      color: '#1DB954',
      url: `https://open.spotify.com/search/${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
    {
      label: 'Apple Music',
      color: '#FA2D48',
      url: `https://music.apple.com/us/search?term=${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
    {
      label: 'YouTube Music',
      color: '#FF0000',
      url: `https://music.youtube.com/search?q=${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
    {
      label: 'Deezer',
      color: '#A238FF',
      url: `https://www.deezer.com/search/${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
    {
      label: 'Amazon Music',
      color: '#00A8E1',
      url: `https://music.amazon.com/search/${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
    {
      label: 'Tidal',
      color: '#9CA3AF',
      url: `https://tidal.com/search?q=${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
    {
      label: 'SoundCloud',
      color: '#FF5500',
      url: `https://soundcloud.com/search?q=${encodeURIComponent(`${album.title} ${artistName}`)}`,
    },
  ];

  const ambientCoverUri = coverImage
    ? optimizeCoverUrl(coverImage, 'thumb') || coverImage
    : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Fundo ambiente leve com a cor dominante da capa em toda a tela */}
      {Boolean(ambientCoverUri) && (
        <View
          pointerEvents="none"
          renderToHardwareTextureAndroid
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
              opacity: isDark ? 0.68 : 0.78,
              transform: [{ scale: 1.35 }],
            }}
            contentFit="cover"
            blurRadius={Platform.OS === 'android' ? 18 : 65}
            cachePolicy="memory-disk"
            allowDownscaling
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(9,9,11,0.28)', 'rgba(9,9,11,0.48)', 'rgba(9,9,11,0.62)']
                : ['rgba(255,255,255,0.52)', 'rgba(255,255,255,0.78)', 'rgba(255,255,255,0.92)']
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
      {/* Botões Voltar e 3 Pontinhos Fixos no Topo Flutuando */}
      <View
        style={[
          styles.floatingHeaderBar,
          { top: Math.max(insets.top, 10) },
        ]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={styles.backCircleBtn}
          onPress={() => safeGoBack('/(tabs)/index')}
          activeOpacity={0.85}
          accessibilityLabel="Voltar"
        >
          <ArrowLeft size={18} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.backCircleBtn}
          onPress={() => setIsOptionsMenuOpen(true)}
          activeOpacity={0.85}
          accessibilityLabel="Mais opções"
        >
          <MoreVertical size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.container, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        onScroll={handleAlbumScroll}
        scrollEventThrottle={32}
      >
        {/* Banner Hero Expandido Full-Bleed com Blur Progressivo Contínuo (sem linhas de corte) */}
        <View style={styles.blurHeroWrapper}>
          {(() => {
            const heroHeight = Math.min(Math.max(screenWidth * 1.12, 400), 490);
            const heroCoverUri = optimizeCoverUrl(coverImage, '500') || coverImage;
            return (
              <TouchableOpacity
                onPress={handleOpenCoverModal}
                activeOpacity={0.95}
                style={[styles.heroExpandedCoverWrap, { height: heroHeight }]}
              >
                {/* Capa nítida com máscara alpha progressiva que dissolve 100% no fundo borrado da tela */}
                {heroCoverUri ? (
                  <Svg
                    width={screenWidth}
                    height={heroHeight}
                    style={styles.heroExpandedCoverImg}
                  >
                    <Defs>
                      <SvgLinearGradient
                        id="albumHeroFadeMask"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <Stop offset="0" stopColor="#ffffff" stopOpacity="1" />
                        <Stop offset="0.46" stopColor="#ffffff" stopOpacity="1" />
                        <Stop offset="0.68" stopColor="#ffffff" stopOpacity="0.6" />
                        <Stop offset="0.86" stopColor="#ffffff" stopOpacity="0.16" />
                        <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                      </SvgLinearGradient>
                      <Mask id="albumHeroMask">
                        <Rect
                          x="0"
                          y="0"
                          width={screenWidth}
                          height={heroHeight}
                          fill="url(#albumHeroFadeMask)"
                        />
                      </Mask>
                    </Defs>
                    <SvgImage
                      x="0"
                      y="0"
                      width={screenWidth}
                      height={heroHeight}
                      href={{ uri: heroCoverUri }}
                      preserveAspectRatio="xMidYMid slice"
                      mask="url(#albumHeroMask)"
                    />
                  </Svg>
                ) : (
                  <CoverImage
                    uri={coverImage}
                    style={styles.heroExpandedCoverImg}
                    quality="high"
                    contentFit="cover"
                  />
                )}

                {/* Apenas leve sombra no topo para leitura da status bar e botões flutuantes */}
                <LinearGradient
                  colors={['rgba(0,0,0,0.34)', 'rgba(0,0,0,0.0)']}
                  locations={[0, 1]}
                  style={styles.heroTopReadabilityScrim}
                  pointerEvents="none"
                />

                {/* Informações minimalistas centralizadas sobre a área dissolvida */}
                <View style={styles.heroExpandedTextOverlay}>
                  <Text
                    style={[
                      styles.heroExpandedTitle,
                      {
                        color: isDark ? '#ffffff' : colors.foreground,
                        textShadowColor: isDark
                          ? 'rgba(0,0,0,0.55)'
                          : 'rgba(255,255,255,0.75)',
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {album.title}
                  </Text>
                  <TouchableOpacity
                    disabled={!artistId}
                    onPress={() =>
                      artistId && router.push(`/artist/${artistId}` as any)
                    }
                    activeOpacity={0.75}
                    style={{ alignSelf: 'center' }}
                  >
                    <Text
                      style={[
                        styles.heroExpandedArtist,
                        {
                          color: isDark
                            ? 'rgba(255,255,255,0.92)'
                            : colors.foreground,
                          textShadowColor: isDark
                            ? 'rgba(0,0,0,0.45)'
                            : 'rgba(255,255,255,0.7)',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {artistName}
                    </Text>
                  </TouchableOpacity>
                  <Text
                    style={[
                      styles.heroExpandedMetaLine,
                      {
                        color: isDark
                          ? 'rgba(255,255,255,0.76)'
                          : colors.mutedForeground,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {[
                      tr(album.genreName || 'Música'),
                      album.release_date?.substring(0, 4),
                      recordTypeLabel,
                      totalAlbumDuration !== '—' ? totalAlbumDuration : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })()}

          {/* Notas em swipe logo abaixo da capa expandida */}
          <View style={styles.heroForegroundContent}>

            {/* Notas em swipe: 1) Comunidade  2) Amigos */}
            <View style={{ width: scorePagerWidth, alignSelf: 'center' }}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  setScoreSlideIndex(
                    Math.round(e.nativeEvent.contentOffset.x / scorePagerWidth)
                  );
                }}
                ref={scoreSliderRef}
              >
                {[
                  {
                    key: 'community',
                    numericScore:
                      !hideCommunityAvg && album.totalReviews > 0
                        ? album.communityRating
                        : null,
                    score: averageRating,
                    label: t('album.communityScore'),
                    sub: hideCommunityAvg
                      ? t('album.communityAvgHidden')
                      : t('album.basedOnReviews', { count: album.totalReviews }),
                  },
                  {
                    key: 'friends',
                    numericScore: friendsAverage,
                    score: friendsAverage !== null ? formatRating(friendsAverage) : '—',
                    label: t('album.friendsScore'),
                    sub:
                      friendsAverage !== null
                        ? t('album.basedOnReviews', { count: friendsRated.length })
                        : t('album.noFriendsRated'),
                  },
                ].map((slide) => {
                  const circleColor =
                    slide.numericScore !== null && slide.numericScore > 0
                      ? getScoreColor(slide.numericScore)
                      : colors.primary;
                  return (
                  <TouchableOpacity
                    key={slide.key}
                    activeOpacity={0.8}
                    onPress={() => {
                      if (slide.key === 'community') {
                        router.push({
                          pathname: '/community/[albumId]' as any,
                          params: {
                            albumId: album.id,
                            title: album.title,
                            artist: artistName,
                            cover: coverImage || '',
                          },
                        });
                      } else {
                        router.push({
                          pathname: '/album-reviews/[id]' as any,
                          params: {
                            id: album.id,
                            title: album.title,
                            artist: artistName,
                            cover: coverImage || '',
                          },
                        });
                      }
                    }}
                    style={[
                      styles.musicpostrScoreSection,
                      {
                        width: scorePagerWidth,
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.04)'
                          : 'rgba(255, 255, 255, 0.72)',
                        borderColor: isDark
                          ? 'rgba(255, 255, 255, 0.12)'
                          : 'rgba(15, 23, 42, 0.10)',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.musicpostrCircle,
                        {
                          backgroundColor: colors.card,
                          borderColor: circleColor,
                          shadowColor: circleColor,
                        },
                      ]}
                    >
                      <Text style={[styles.musicpostrScoreText, { color: colors.foreground }]}>
                        {slide.score}
                      </Text>
                    </View>
                    <View style={styles.musicpostrMetaCol}>
                      <Text style={[styles.musicpostrLabel, { color: colors.foreground }]}>
                        {slide.label}
                      </Text>
                      <Text style={[styles.musicpostrSubLabel, { color: colors.mutedForeground }]}>
                        {slide.sub}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <View style={styles.heroPaginationDots}>
                {[0, 1].map((i) => (
                  <TouchableOpacity
                    key={i}
                    onPress={() => {
                      scoreSliderRef.current?.scrollTo({ x: i * scorePagerWidth, animated: true });
                      setScoreSlideIndex(i);
                    }}
                    style={[
                      styles.heroDot,
                      scoreSlideIndex === i ? styles.heroDotActive : styles.heroDotInactive,
                      { backgroundColor: scoreSlideIndex === i ? colors.primary : colors.border },
                    ]}
                  />
                ))}
              </View>
            </View>

            {/* Avaliação do Usuário Logado (ou CTA de Não Avaliado) */}
            {currentUserReview ? (
              <View
                style={[
                  styles.userReviewQuoteCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: `${colors.primary}45`,
                  },
                ]}
              >
                <View style={styles.userReviewQuoteHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <CoverImage
                      uri={
                        authProfile?.avatar_url ||
                        getFallbackImageUrl(authProfile?.full_name || 'Usuário')
                      }
                      style={styles.userReviewAvatar}
                      quality="low"
                    />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text
                          style={[styles.userReviewAuthorName, { color: colors.foreground }]}
                          numberOfLines={1}
                        >
                          {authProfile?.full_name || 'Você'}
                        </Text>
                        <View style={[styles.myReviewBadge, { backgroundColor: `${colors.primary}22` }]}>
                          <Text style={[styles.myReviewBadgeText, { color: colors.primary }]}>
                            {t('album.yourReview')}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.userReviewHandle, { color: colors.mutedForeground }]}>
                        @{authProfile?.username || 'user'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.userReviewScoreBadge, { backgroundColor: `${colors.amber}22` }]}>
                    <Star size={13} color={colors.amber} fill={colors.amber} />
                    <Text style={[styles.userReviewScoreText, { color: colors.amber }]}>
                      {formatRating(currentUserReview.rating)}/10
                    </Text>
                  </View>
                </View>

                {/* Comentário estilo citação */}
                <View style={styles.quoteBodyRow}>
                  <Quote size={18} color={colors.primary} style={{ opacity: 0.8, marginRight: 8, marginTop: 2 }} />
                  <Text
                    style={[
                      styles.quoteBodyText,
                      { color: colors.foreground },
                    ]}
                  >
                    {currentUserReview.comment}
                  </Text>
                </View>

                {Boolean(currentUserReview.favoriteTrack) && (
                  <FavoriteTrackBadge
                    trackName={currentUserReview.favoriteTrack!}
                    style={{ alignSelf: 'flex-start' }}
                  />
                )}

                <View style={styles.userReviewFooter}>
                  <Text style={[styles.userReviewDateText, { color: colors.mutedForeground }]}>
                    {currentUserReview.date || 'Recente'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TouchableOpacity
                      onPress={() => setIsShareModalOpen(true)}
                      style={[
                        styles.shareReviewNoteBtn,
                        { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}35` },
                      ]}
                      activeOpacity={0.75}
                      accessibilityLabel="Compartilhar nota"
                    >
                      <Share2 size={12} color={colors.primary} />
                      <Text style={[styles.shareReviewNoteBtnText, { color: colors.primary }]}>
                        {tr('Compartilhar nota')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => {
                        setRating(Number(currentUserReview.rating) || 8);
                        setReviewText(currentUserReview.comment || '');
                        setFavoriteTrack(currentUserReview.favoriteTrack || '');
                        setIsReviewModalOpen(true);
                      }}
                      style={styles.editReviewLink}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.editReviewLinkText, { color: colors.mutedForeground }]}>
                        {tr('Editar')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.unratedCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.unratedTitle, { color: colors.foreground }]}>
                    {tr('Ainda não avaliado')}
                  </Text>
                  <Text style={[styles.unratedSub, { color: colors.mutedForeground }]}>
                    {tr('Dê sua nota e compartilhe suas impressões com os amigos.')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setIsReviewModalOpen(true)}
                  style={[styles.rateNowBtn, { backgroundColor: colors.primary }]}
                  activeOpacity={0.8}
                >
                  <Star size={13} color="#fff" fill="#fff" />
                  <Text style={styles.rateNowBtnText}>{tr('Avaliar')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* Links de Streaming Melhorados */}
        <View style={styles.albumActionsSection}>
          <View
            style={[
              styles.streamingBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.streamingHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Headphones size={14} color={colors.primary} />
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '800',
                    color: colors.foreground,
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                  }}
                >
                  {tr('Ouvir no Streaming')}
                </Text>
              </View>
              <Text style={{ fontSize: 10.5, fontWeight: '600', color: colors.mutedForeground }}>
                {streamingLinks.length} {tr('plataformas')}
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.streamingCarouselContent}
            >
              {streamingLinks.map((st) => (
                <TouchableOpacity
                  key={st.label}
                  onPress={() => Linking.openURL(st.url).catch(() => {})}
                  style={[
                    styles.streamingPlatformTile,
                    {
                      backgroundColor: colors.secondary,
                      borderColor: `${st.color}38`,
                    },
                  ]}
                  activeOpacity={0.78}
                  accessibilityLabel={st.label}
                  accessibilityRole="button"
                >
                  <View
                    style={[
                      styles.streamingTileIconWrap,
                      {
                        backgroundColor: `${st.color}18`,
                        borderColor: `${st.color}35`,
                      },
                    ]}
                  >
                    <StreamingIcon name={st.label} size={34} />
                  </View>
                  <Text
                    style={[
                      styles.streamingTileLabel,
                      { color: colors.foreground },
                    ]}
                  >
                    {st.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* Sessão: Músicas do Álbum (uma única coluna e card) */}
        {album.tracks &&
        album.tracks.data &&
        album.tracks.data.length > 0 ? (() => {
          const allTracks = album.tracks.data;

          return (
          <View style={styles.tracksSection}>
            <View style={styles.sectionHeadingLine}>
              <Clock size={18} color={colors.primary} />
              <Text style={[styles.sectionHeadingTitle, { color: colors.foreground }]}>
                {tr(`Músicas do Álbum (${allTracks.length})`)}
              </Text>
            </View>

            <View
              style={[
                styles.tracklistContainer,
                {
                  width: '100%',
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              {allTracks.map((track, idx) => (
                <View
                  key={track.id}
                  style={[
                    styles.trackRow,
                    idx < allTracks.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.trackNum,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {idx + 1}
                  </Text>
                  <Text
                    style={[styles.trackName, { color: colors.foreground }]}
                    numberOfLines={1}
                  >
                    {track.title}
                  </Text>
                  <Text
                    style={[
                      styles.trackDuration,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {formatDuration(track.duration)}
                  </Text>
                  <TouchableOpacity
                    onPress={() => handleOpenTrackCredits(track)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityLabel={`Ver créditos de ${track.title}`}
                    accessibilityRole="button"
                    style={{ padding: 2 }}
                  >
                    <Info
                      size={16}
                      color={colors.mutedForeground}
                      style={{ opacity: 0.8 }}
                    />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
            <Text
              style={{
                fontSize: 11,
                color: colors.mutedForeground,
                marginTop: 6,
                paddingHorizontal: 2,
              }}
            >
              {tr('Toque no ícone de informação para ver os produtores e créditos da faixa.')}
            </Text>
          </View>
          );
        })() : isLoadingTracks ? (
          <View
            style={[
              styles.tracksLoadingBox,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
              {tr('Carregando lista de faixas...')}
            </Text>
          </View>
        ) : null}

        {/* Sessão: Produção e Créditos do Álbum (Produtores, Compositores, Engenheiros e Participantes) */}
        {(isLoadingCredits || (albumCredits && albumCredits.albumPeople.length > 0)) && (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.sectionHeadingLine}>
              <Mic size={18} color={colors.primary} />
              <Text
                style={[
                  styles.sectionTitle,
                  { color: colors.foreground, marginBottom: 0 },
                ]}
              >
                {tr(
                  albumCredits && albumCredits.albumPeople.length > 0
                    ? `Produção e Créditos (${albumCredits.albumPeople.length})`
                    : 'Produção e Créditos'
                )}
              </Text>
            </View>
            <Text
              style={{
                fontSize: 12,
                color: colors.mutedForeground,
                marginTop: 4,
                marginBottom: 12,
              }}
            >
              {tr('Produtores, escritores, engenheiros e demais pessoas que participaram da criação deste álbum.')}
              {albumCredits?.source ? ` (${albumCredits.source})` : ''}
            </Text>

            {isLoadingCredits ? (
              <View style={{ paddingVertical: 18, alignItems: 'center', gap: 6 }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                  {tr('Buscando ficha técnica oficial...')}
                </Text>
              </View>
            ) : albumCredits && albumCredits.albumPeople.length > 0 ? (
              <>
                <View style={styles.creditsGrid}>
                  {(showAllCredits
                    ? albumCredits.albumPeople
                    : albumCredits.albumPeople.slice(0, 8)
                  ).map((person) => (
                    <TouchableOpacity
                      key={person.id}
                      activeOpacity={0.8}
                      onPress={() =>
                        router.push({
                          pathname: '/artist/[id]',
                          params: {
                            id: person.mbid
                              ? person.mbid
                              : `dz-name-${encodeURIComponent(person.name)}`,
                            name: person.name,
                            photo: person.photoUrl || '',
                            role: person.roles[0] || 'Produtor',
                            isProducer: '1',
                            geniusId: person.id.startsWith('genius-')
                              ? person.id.replace('genius-', '')
                              : '',
                          },
                        } as any)
                      }
                      style={[
                        styles.creditPersonCard,
                        {
                          backgroundColor: colors.secondary,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <CreditPersonAvatar
                        name={person.name}
                        initialPhotoUrl={person.photoUrl}
                        size={42}
                      />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text
                          style={[
                            styles.creditPersonName,
                            { color: colors.foreground },
                          ]}
                          numberOfLines={1}
                        >
                          {person.name}
                        </Text>
                        <Text
                          style={[
                            styles.creditPersonRoles,
                            { color: colors.mutedForeground },
                          ]}
                          numberOfLines={2}
                        >
                          {person.roles.join(' • ')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>

                {albumCredits.albumPeople.length > 8 && (
                  <TouchableOpacity
                    onPress={() => setShowAllCredits((prev) => !prev)}
                    activeOpacity={0.8}
                    style={[
                      styles.moreReviewsBtn,
                      {
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                        marginTop: 12,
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
                      {showAllCredits
                        ? tr('Ver menos créditos')
                        : tr(`Ver todos os ${albumCredits.albumPeople.length} créditos`)}
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            ) : null}
          </View>
        )}

        {/* Sessão: Indicações e Premiações */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeadingLine}>
            <Trophy size={18} color="#eab308" />
            <Text
              style={[
                styles.sectionTitle,
                { color: colors.foreground, marginBottom: 0 },
              ]}
            >
              {tr(`Indicações e Premiações (${awards.length})`)}
            </Text>
          </View>
          <Text
            style={{
              fontSize: 12,
              color: colors.mutedForeground,
              marginTop: 4,
              marginBottom: awards.length > 0 ? 8 : 12,
            }}
          >
            {tr('Reconhecimento oficial e cerimônias de premiação da indústria da música.')}
          </Text>

          {awards.length > 0 && (() => {
            const winsCount = awards.filter((a) => a.result === 'winner' || a.isWinner).length;
            const nomsCount = awards.length - winsCount;
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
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
                          : colors.secondary,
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
            );
          })()}

          {isLoadingAwards && awards.length === 0 ? (
            <View style={styles.emptyAwardsBox}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={{ fontSize: 12.5, color: colors.mutedForeground, textAlign: 'center' }}>
                {tr('Consultando premiações e indicações oficiais...')}
              </Text>
            </View>
          ) : awards.length === 0 ? (
            <View style={styles.emptyAwardsBox}>
              <Award size={26} color={colors.mutedForeground} style={{ opacity: 0.5 }} />
              <Text style={{ fontSize: 13, color: colors.mutedForeground, textAlign: 'center' }}>
                {tr('Nenhuma premiação oficial registrada para este álbum até o momento.')}
              </Text>
            </View>
          ) : (() => {
            const filteredAwards =
              awardsFilter === 'wins'
                ? awards.filter((a) => a.result === 'winner' || a.isWinner)
                : awardsFilter === 'nominations'
                  ? awards.filter((a) => !(a.result === 'winner' || a.isWinner))
                  : awards;

            return (
            <View style={{ gap: 10 }}>
              {filteredAwards.slice(0, visibleAwardsCount).map((aw) => {
                const isWinner = aw.result === 'winner';
                return (
                  <View
                    key={aw.id}
                    style={[
                      styles.awardCardItem,
                      {
                        backgroundColor: colors.secondary,
                        borderColor: isWinner ? 'rgba(234, 179, 8, 0.35)' : colors.border,
                      },
                    ]}
                  >
                    <AwardLogo
                      ceremonyName={aw.ceremonyName || aw.awardName || aw.category}
                      logoUrl={aw.logoUrl}
                      size={44}
                      isWinner={isWinner}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <Text
                          style={[styles.awardNameText, { color: colors.foreground }]}
                          numberOfLines={1}
                        >
                          {aw.awardName}
                        </Text>
                        <View
                          style={[
                            styles.awardResultBadge,
                            {
                              backgroundColor: isWinner
                                ? 'rgba(234, 179, 8, 0.2)'
                                : `${colors.mutedForeground}22`,
                              borderColor: isWinner
                                ? 'rgba(234, 179, 8, 0.45)'
                                : 'transparent',
                            },
                          ]}
                        >
                          {isWinner && <Trophy size={10} color="#eab308" />}
                          <Text
                            style={[
                              styles.awardResultBadgeText,
                              { color: isWinner ? '#eab308' : colors.mutedForeground },
                            ]}
                          >
                            {isWinner ? tr('Vencedor') : tr('Indicado')}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.awardCategoryText, { color: colors.primary }]}>
                        {aw.category}
                      </Text>
                      {aw.description ? (
                        <Text
                          style={[styles.awardDescText, { color: colors.mutedForeground }]}
                          numberOfLines={2}
                        >
                          {aw.description}
                        </Text>
                      ) : null}
                      <Text style={{ fontSize: 10.5, color: colors.mutedForeground, marginTop: 2 }}>
                        {tr('Ano:')} {aw.year}
                      </Text>
                    </View>
                  </View>
                );
              })}

              {filteredAwards.length > 5 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                  {visibleAwardsCount < filteredAwards.length && (
                    <TouchableOpacity
                      onPress={() =>
                        setVisibleAwardsCount((prev) => Math.min(filteredAwards.length, prev + 5))
                      }
                      activeOpacity={0.8}
                      style={{
                        flexGrow: 1,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        backgroundColor: `${colors.primary}14`,
                        borderColor: `${colors.primary}38`,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '800',
                          color: colors.primary,
                        }}
                      >
                        {tr(`Ver mais (+${Math.min(5, filteredAwards.length - visibleAwardsCount)})`)}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {visibleAwardsCount < filteredAwards.length && (
                    <TouchableOpacity
                      onPress={() => setVisibleAwardsCount(filteredAwards.length)}
                      activeOpacity={0.8}
                      style={{
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '800',
                          color: colors.foreground,
                        }}
                      >
                        {tr('Ver todos')}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {visibleAwardsCount > 5 && (
                    <TouchableOpacity
                      onPress={() => setVisibleAwardsCount(5)}
                      activeOpacity={0.8}
                      style={{
                        flexGrow: visibleAwardsCount < filteredAwards.length ? 0 : 1,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        backgroundColor: colors.secondary,
                        borderColor: colors.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: colors.mutedForeground,
                        }}
                      >
                        {tr('Ocultar todos')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
            );
          })()}
        </View>
      </ScrollView>

      {/* Modal Visualizador de Capa em HD */}
      <SmoothModal
        visible={isCoverViewerOpen}
        onClose={() => setIsCoverViewerOpen(false)}
        variant="dialog"
      >
        <View
          style={[
            styles.modalCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '800',
                    color: colors.foreground,
                  }}
                  numberOfLines={1}
                >
                  {album.title}
                </Text>
                <Text
                  style={{ fontSize: 11, color: colors.mutedForeground }}
                >
                  {artistName} • Cover Art Archive HD
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsCoverViewerOpen(false)}>
                <X size={20} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.modalImageFrame,
                { backgroundColor: colors.secondary },
              ]}
            >
              {isLoadingCoverArt ? (
                <ActivityIndicator size="large" color={colors.primary} />
              ) : activeCoverUrl ? (
                <CoverImage
                  uri={activeCoverUrl}
                  style={{ width: '100%', height: 290 }}
                  contentFit="contain"
                  quality="medium"
                />
              ) : (
                <Music size={42} color={colors.mutedForeground} />
              )}
            </View>

            <View style={styles.sideSwitchRow}>
              <TouchableOpacity
                onPress={() => setCoverSide('front')}
                style={[
                  styles.sideSwitchBtn,
                  {
                    backgroundColor:
                      coverSide === 'front'
                        ? colors.primary
                        : colors.secondary,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: coverSide === 'front' ? '#fff' : colors.foreground,
                  }}
                >
                  {tr('Frente')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={!coverArt?.backUrl}
                onPress={() => setCoverSide('back')}
                style={[
                  styles.sideSwitchBtn,
                  {
                    backgroundColor:
                      coverSide === 'back' ? colors.primary : colors.secondary,
                    opacity: !coverArt?.backUrl ? 0.45 : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: coverSide === 'back' ? '#fff' : colors.foreground,
                  }}
                >
                  {tr('Verso')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
      </SmoothModal>

      {/* Menu Inferior Flutuante Estilo Navbar adaptado */}
      <Animated.View
        style={[
          styles.floatingBottomBar,
          {
            height: albumBarHeight,
            left: albumBarHorizontalInset,
            right: albumBarHorizontalInset,
            paddingHorizontal: albumBarPaddingHorizontal,
            bottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10),
            backgroundColor: isDark
              ? 'rgba(24, 24, 27, 0.94)'
              : 'rgba(255, 255, 255, 0.94)',
            borderColor: colors.border,
            shadowColor: '#000',
            shadowOpacity: isDark ? 0.4 : 0.12,
          },
        ]}
      >
        {/* Opção Avaliar */}
        <TouchableOpacity
          onPress={() => {
            if (currentUserReview) {
              setRating(Number(currentUserReview.rating) || 8);
              setReviewText(currentUserReview.comment || '');
              setFavoriteTrack(currentUserReview.favoriteTrack || '');
            } else {
              setFavoriteTrack('');
            }
            setIsReviewModalOpen(true);
          }}
          style={styles.floatingBarItem}
          activeOpacity={0.7}
          accessibilityLabel={currentUserReview ? 'Álbum Avaliado' : 'Avaliar Álbum'}
        >
          <Animated.View
            style={[
              styles.floatingBarIconWrap,
              { width: albumBarIconWidth, height: albumBarIconHeight },
              Boolean(currentUserReview) && {
                backgroundColor: `${colors.amber}25`,
                borderRadius: 999,
              },
            ]}
          >
            <Star
              size={18}
              color={currentUserReview ? colors.amber : colors.primary}
              fill={currentUserReview ? colors.amber : 'transparent'}
            />
          </Animated.View>
          <Animated.View
            style={{
              height: albumBarLabelHeight,
              marginTop: albumBarLabelMarginTop,
              opacity: albumBarLabelOpacity,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={[
                styles.floatingBarLabel,
                { color: currentUserReview ? colors.amber : colors.mutedForeground },
              ]}
              numberOfLines={1}
            >
              {currentUserReview ? tr('Avaliado') : tr('Avaliar')}
            </Text>
          </Animated.View>
        </TouchableOpacity>

        {/* Opção Favoritar */}
        <TouchableOpacity
          onPress={handleToggleFavorite}
          style={styles.floatingBarItem}
          activeOpacity={0.7}
        >
          <Animated.View
            style={[
              styles.floatingBarIconWrap,
              { width: albumBarIconWidth, height: albumBarIconHeight },
              album.isFavorite && {
                backgroundColor: `${colors.rose}22`,
                borderRadius: 999,
              },
            ]}
          >
            <Heart
              size={18}
              color={album.isFavorite ? colors.rose : colors.mutedForeground}
              fill={album.isFavorite ? colors.rose : 'transparent'}
            />
          </Animated.View>
          <Animated.View
            style={{
              height: albumBarLabelHeight,
              marginTop: albumBarLabelMarginTop,
              opacity: albumBarLabelOpacity,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={[
                styles.floatingBarLabel,
                { color: album.isFavorite ? colors.rose : colors.mutedForeground },
              ]}
              numberOfLines={1}
            >
              {album.isFavorite ? tr('Favoritado') : tr('Favoritar')}
            </Text>
          </Animated.View>
        </TouchableOpacity>

        {/* Opção Marcar como Ouvido */}
        <TouchableOpacity
          onPress={handleToggleListened}
          style={styles.floatingBarItem}
          activeOpacity={0.7}
        >
          <Animated.View
            style={[
              styles.floatingBarIconWrap,
              { width: albumBarIconWidth, height: albumBarIconHeight },
              album.listenedByMe && {
                backgroundColor: `${colors.primary}22`,
                borderRadius: 999,
              },
            ]}
          >
            <Headphones
              size={18}
              color={album.listenedByMe ? colors.primary : colors.mutedForeground}
            />
          </Animated.View>
          <Animated.View
            style={{
              height: albumBarLabelHeight,
              marginTop: albumBarLabelMarginTop,
              opacity: albumBarLabelOpacity,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={[
                styles.floatingBarLabel,
                { color: album.listenedByMe ? colors.primary : colors.mutedForeground },
              ]}
              numberOfLines={1}
            >
              {album.listenedByMe ? tr('Ouvido ✓') : tr('Já ouvi')}
            </Text>
          </Animated.View>
        </TouchableOpacity>

        {/* Opção Adicionar a uma Lista */}
        <TouchableOpacity
          onPress={handleOpenListModal}
          style={styles.floatingBarItem}
          activeOpacity={0.7}
        >
          <Animated.View
            style={[
              styles.floatingBarIconWrap,
              { width: albumBarIconWidth, height: albumBarIconHeight },
            ]}
          >
            <ListPlus size={18} color={colors.mutedForeground} />
          </Animated.View>
          <Animated.View
            style={{
              height: albumBarLabelHeight,
              marginTop: albumBarLabelMarginTop,
              opacity: albumBarLabelOpacity,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={[styles.floatingBarLabel, { color: colors.mutedForeground }]}
              numberOfLines={1}
            >
              {tr('Lista')}
            </Text>
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>

      {/* MODAL 1: Avaliar / Favoritar Álbum (com compositor acima do teclado estilo rede social) */}
      <KeyboardAwareSheetModal
        visible={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        backgroundColor={colors.card}
        borderColor={colors.border}
        maxHeightRatio={0.9}
      >
        {({ isKeyboardVisible }) => (
          <View style={{ gap: 10, flexShrink: 1 }}>
            <View style={styles.sheetModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetModalTitle, { color: colors.foreground }]}>
                  {tr('Avaliar Álbum')}
                </Text>
                <Text
                  style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 2 }}
                  numberOfLines={1}
                >
                  {album.title} • {artistName}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsReviewModalOpen(false)}
                style={styles.sheetCloseBtn}
                accessibilityLabel="Fechar"
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={reviewScrollRef}
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ gap: 10, paddingBottom: 6 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
            >
              {/* Destaque da Nota Selecionada com ajuste fino -0.1 / +0.1 */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 14,
                  marginVertical: 2,
                }}
              >
                <TouchableOpacity
                  onPress={() => handleStepRating(-0.1)}
                  disabled={rating <= 1}
                  activeOpacity={0.75}
                  accessibilityLabel="-0.1"
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.secondary,
                    opacity: rating <= 1 ? 0.45 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: colors.foreground,
                    }}
                  >
                    -0.1
                  </Text>
                </TouchableOpacity>

                <Text
                  style={{
                    fontSize: isKeyboardVisible ? 28 : 36,
                    fontWeight: '900',
                    color: rating > 0 ? colors.amber : colors.mutedForeground,
                    letterSpacing: -1,
                    minWidth: 110,
                    textAlign: 'center',
                  }}
                >
                  {rating > 0 ? formatRating(rating) : '—'}
                  <Text style={{ fontSize: 16, fontWeight: '700', color: colors.mutedForeground }}>
                    {' '}/ 10
                  </Text>
                </Text>

                <TouchableOpacity
                  onPress={() => handleStepRating(0.1)}
                  disabled={rating >= 10}
                  activeOpacity={0.75}
                  accessibilityLabel="+0.1"
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.secondary,
                    opacity: rating >= 10 ? 0.45 : 1,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: colors.foreground,
                    }}
                  >
                    +0.1
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Frase de Feedback de Acordo com a Nota */}
              <View
                style={[
                  styles.genZBadge,
                  {
                    borderColor: `${currentGenZ.color}50`,
                    backgroundColor: `${currentGenZ.color}15`,
                    alignSelf: 'center',
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: currentGenZ.color,
                  }}
                >
                  {tr(currentGenZ.text)}
                </Text>
              </View>

              {/* 10 Estrelas Interativas com Incremento Decimal */}
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => {
                  const active = rating >= star;
                  const isSelectedBase = Math.floor(rating) === star;
                  return (
                    <TouchableOpacity
                      key={star}
                      onPress={() => handleStarPress(star)}
                      style={[
                        styles.starBtn,
                        isSelectedBase && {
                          backgroundColor: `${colors.amber}18`,
                          borderRadius: 8,
                        },
                      ]}
                      activeOpacity={0.65}
                      accessibilityLabel={`Nota ${star}`}
                    >
                      <Star
                        size={24}
                        color={active ? colors.amber : colors.mutedForeground}
                        fill={active ? colors.amber : 'transparent'}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Seletor de Música Favorita do Álbum */}
              {(isLoadingTracks || (album.tracks?.data && album.tracks.data.length > 0)) && (
                <View style={{ gap: 6, marginBottom: 2 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Music size={13} color={colors.primary} />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: colors.foreground,
                        }}
                      >
                        {tr('Música favorita (opcional)')}
                      </Text>
                    </View>
                    {Boolean(favoriteTrack) && (
                      <TouchableOpacity
                        onPress={() => setFavoriteTrack('')}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: colors.mutedForeground,
                          }}
                        >
                          {tr('Limpar')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {isLoadingTracks && (!album.tracks?.data || album.tracks.data.length === 0) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                      <ActivityIndicator size="small" color={colors.primary} />
                      <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
                        {tr('Carregando faixas do álbum...')}
                      </Text>
                    </View>
                  ) : (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
                      keyboardShouldPersistTaps="handled"
                    >
                      {album.tracks!.data.map((track, idx) => {
                        const isSelected = favoriteTrack === track.title;
                        return (
                          <TouchableOpacity
                            key={`${track.id}-${idx}`}
                            onPress={() =>
                              setFavoriteTrack((prev) =>
                                prev === track.title ? '' : track.title
                              )
                            }
                            activeOpacity={0.75}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 999,
                              borderWidth: 1,
                              backgroundColor: isSelected
                                ? colors.primary
                                : colors.secondary,
                              borderColor: isSelected
                                ? colors.primary
                                : colors.border,
                              maxWidth: 210,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '700',
                                color: isSelected
                                  ? 'rgba(255,255,255,0.8)'
                                  : colors.mutedForeground,
                              }}
                            >
                              {idx + 1}.
                            </Text>
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: isSelected ? '#ffffff' : colors.foreground,
                                flexShrink: 1,
                              }}
                              numberOfLines={1}
                            >
                              {track.title}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>
              )}

              {/* {postSuccess && (
                <View
                  style={[
                    styles.successBanner,
                    {
                      backgroundColor: `${colors.emerald}20`,
                      borderColor: `${colors.emerald}45`,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: colors.emerald,
                    }}
                  >
                    {tr('✓ Sua avaliação foi publicada com sucesso!')}
                  </Text>
                </View>
              )} */}

              <TextInput
                multiline
                placeholder={tr('Compartilhe seus pensamentos sobre este álbum...')}
                placeholderTextColor={colors.mutedForeground}
                value={reviewText}
                onChangeText={setReviewText}
                onFocus={() => {
                  setTimeout(() => {
                    reviewScrollRef.current?.scrollToEnd({ animated: true });
                  }, 120);
                }}
                style={[
                  styles.reviewTextarea,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
              />
            </ScrollView>

            {/* Rodapé fixo logo acima do teclado */}
            <View
              style={[
                styles.sheetStickyFooter,
                { borderTopColor: colors.border },
              ]}
            >
              <TouchableOpacity
                onPress={handlePostReview}
                disabled={isSubmittingReview || isDeletingReview}
                style={[
                  styles.submitReviewBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: isSubmittingReview || isDeletingReview ? 0.7 : 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  },
                ]}
                activeOpacity={0.85}
              >
                {isSubmittingReview && <ActivityIndicator size="small" color="#fff" />}
                <Text style={styles.submitReviewBtnText}>
                  {isSubmittingReview
                    ? tr('Salvando avaliação...')
                    : currentUserReview
                      ? tr('Salvar Alterações')
                      : tr('Publicar Avaliação')}
                </Text>
              </TouchableOpacity>

              {!isKeyboardVisible && Boolean(currentUserReview) && (
                <TouchableOpacity
                  onPress={handleDeleteCurrentReview}
                  disabled={isDeletingReview || isSubmittingReview}
                  style={{
                    paddingVertical: 11,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: `${colors.destructive}55`,
                    backgroundColor: `${colors.destructive}14`,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    opacity: isDeletingReview || isSubmittingReview ? 0.65 : 1,
                  }}
                  activeOpacity={0.8}
                >
                  {isDeletingReview ? (
                    <ActivityIndicator size="small" color={colors.destructive} />
                  ) : (
                    <Trash2 size={15} color={colors.destructive} />
                  )}
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '800',
                      color: colors.destructive,
                    }}
                  >
                    {isDeletingReview ? '...' : tr('Excluir Avaliação')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </KeyboardAwareSheetModal>

      {/* MODAL 2: Adicionar a uma Lista */}
      <KeyboardAwareSheetModal
        visible={isListModalOpen}
        onClose={() => setIsListModalOpen(false)}
        backgroundColor={colors.card}
        borderColor={colors.border}
        maxHeightRatio={0.85}
      >
        {() => (
          <View style={{ gap: 12, flexShrink: 1 }}>
            <View style={styles.sheetModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetModalTitle, { color: colors.foreground }]}>
                  {tr('Adicionar a uma Lista')}
                </Text>
                <Text
                  style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 2 }}
                  numberOfLines={1}
                >
                  {tr('Escolha uma lista para salvar')} {album.title}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsListModalOpen(false)}
                style={styles.sheetCloseBtn}
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            {listSuccessMessage && (
              <View
                style={[
                  styles.successBanner,
                  {
                    backgroundColor: `${colors.emerald}20`,
                    borderColor: `${colors.emerald}45`,
                  },
                ]}
              >
                <Check size={14} color={colors.emerald} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: colors.emerald,
                  }}
                >
                  {listSuccessMessage}
                </Text>
              </View>
            )}

            {/* Criar nova lista diretamente */}
            <View style={styles.createListInlineRow}>
              <TextInput
                placeholder={tr('Criar nova lista...')}
                placeholderTextColor={colors.mutedForeground}
                value={newCustomListTitle}
                onChangeText={setNewCustomListTitle}
                returnKeyType="done"
                onSubmitEditing={handleCreateAndAddList}
                style={[
                  styles.createListInput,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={handleCreateAndAddList}
                disabled={!newCustomListTitle.trim() || isCreatingList || Boolean(savingListId)}
                style={[
                  styles.createListAddBtn,
                  {
                    backgroundColor: newCustomListTitle.trim()
                      ? colors.primary
                      : colors.secondary,
                    opacity: isCreatingList || Boolean(savingListId) ? 0.7 : 1,
                  },
                ]}
              >
                {isCreatingList ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Plus
                    size={16}
                    color={newCustomListTitle.trim() ? '#fff' : colors.mutedForeground}
                  />
                )}
              </TouchableOpacity>
            </View>

            {/* Listagem das listas do usuário */}
            <ScrollView
              style={{ maxHeight: 250 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {isLoadingLists && userLists.length === 0 ? (
                <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                </View>
              ) : (
                userLists.map((item) => {
                  const isDefaultList =
                    item.id === 'want-to-listen' || item.isDefault;
                  const isSavingThisList = savingListId === item.id;
                  const isBusy = Boolean(savingListId) || isCreatingList;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => handleAddToList(item.id, item.title)}
                      disabled={isBusy}
                      style={[
                        styles.userListItemBtn,
                        {
                          backgroundColor: isDefaultList
                            ? `${colors.primary}12`
                            : colors.secondary,
                          borderColor: isDefaultList
                            ? `${colors.primary}45`
                            : colors.border,
                          opacity: isBusy && !isSavingThisList ? 0.6 : 1,
                        },
                      ]}
                      activeOpacity={0.7}
                    >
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
                              styles.userListItemTitle,
                              { color: colors.foreground },
                            ]}
                          >
                            {item.title}
                          </Text>
                          {isDefaultList && (
                            <View
                              style={{
                                backgroundColor: `${colors.primary}22`,
                                paddingHorizontal: 6,
                                paddingVertical: 1,
                                borderRadius: 6,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 9.5,
                                  fontWeight: '900',
                                  color: colors.primary,
                                }}
                              >
                                {tr('Padrão')}
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text
                          style={[
                            styles.userListItemSub,
                            { color: colors.mutedForeground },
                          ]}
                        >
                          {item.count} {item.count === 1 ? tr('álbum') : tr('álbuns')} • {tr(item.description)}
                        </Text>
                      </View>
                      {isSavingThisList ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Plus
                          size={16}
                          color={
                            isDefaultList
                              ? colors.primary
                              : colors.mutedForeground
                          }
                        />
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        )}
      </KeyboardAwareSheetModal>

      {/* MODAL 3: Opções do Álbum (3 pontinhos) */}
      <FavoriteCelebration
        visible={showFavoriteCelebration}
        onComplete={() => setShowFavoriteCelebration(false)}
      />
      <SmoothModal
        visible={isOptionsMenuOpen}
        onClose={() => setIsOptionsMenuOpen(false)}
        variant="sheet"
      >
        <View
          style={[
            styles.sheetModalContent,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 12 : 20,
            },
          ]}
        >
            <View style={styles.sheetModalDragIndicator} />

            <View style={styles.sheetModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
                <CoverImage
                  uri={coverImage}
                  albumTitle={album.title}
                  albumArtist={artistName}
                  style={{ width: 42, height: 42, borderRadius: 10 }}
                  fallbackType="album"
                  quality="thumb"
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.sheetModalTitle, { color: colors.foreground }]}>
                    {tr('Opções do Álbum')}
                  </Text>
                  <Text
                    style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 1 }}
                    numberOfLines={1}
                  >
                    {album.title} • {artistName}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setIsOptionsMenuOpen(false)}
                style={styles.sheetCloseBtn}
                accessibilityLabel="Fechar"
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <View
              style={{
                marginTop: 8,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.background,
                overflow: 'hidden',
              }}
            >
              {/* Comunidade do Álbum */}
              <TouchableOpacity
                style={[
                  styles.menuOptionRow,
                  {
                    backgroundColor: 'transparent',
                    borderRadius: 0,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                    paddingVertical: 13,
                    paddingHorizontal: 14,
                  },
                ]}
                onPress={() => {
                  setIsOptionsMenuOpen(false);
                  router.push({
                    pathname: '/community/[albumId]' as any,
                    params: {
                      albumId: album.id,
                      title: album.title,
                      artist: artistName,
                      cover: coverImage || '',
                    },
                  });
                }}
                activeOpacity={0.72}
              >
                <LinearGradient
                  colors={['#a855f7', '#7c3aed']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Users size={18} color="#ffffff" strokeWidth={2.2} />
                </LinearGradient>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.menuOptionTitle, { fontSize: 14, fontWeight: '700', color: colors.foreground }]}>
                    {tr('Comunidade do álbum')}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground, marginTop: 1 }} numberOfLines={1}>
                    {tr('Discussões e membros')}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.mutedForeground} style={{ opacity: 0.65 }} />
              </TouchableOpacity>

              {/* Compartilhar Álbum */}
              <TouchableOpacity
                style={[
                  styles.menuOptionRow,
                  {
                    backgroundColor: 'transparent',
                    borderRadius: 0,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                    paddingVertical: 13,
                    paddingHorizontal: 14,
                  },
                ]}
                onPress={handleShareAlbum}
                activeOpacity={0.72}
              >
                <LinearGradient
                  colors={['#38bdf8', '#0284c7']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Share2 size={18} color="#ffffff" strokeWidth={2.2} />
                </LinearGradient>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.menuOptionTitle, { fontSize: 14, fontWeight: '700', color: colors.foreground }]}>
                    {tr('Compartilhar álbum')}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground, marginTop: 1 }} numberOfLines={1}>
                    {tr('Enviar recomendação para amigos')}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.mutedForeground} style={{ opacity: 0.65 }} />
              </TouchableOpacity>

              {/* Seguir / Deixar de Seguir Artista */}
              <TouchableOpacity
                style={[
                  styles.menuOptionRow,
                  {
                    backgroundColor: 'transparent',
                    borderRadius: 0,
                    borderBottomWidth: Boolean(artistId) ? StyleSheet.hairlineWidth : 0,
                    borderBottomColor: colors.border,
                    paddingVertical: 13,
                    paddingHorizontal: 14,
                  },
                ]}
                onPress={handleToggleFollowArtist}
                activeOpacity={0.72}
              >
                <LinearGradient
                  colors={isFollowingArtist ? ['#34d399', '#059669'] : ['#818cf8', '#4f46e5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isFollowingArtist ? (
                    <UserCheck size={18} color="#ffffff" strokeWidth={2.2} />
                  ) : (
                    <UserPlus size={18} color="#ffffff" strokeWidth={2.2} />
                  )}
                </LinearGradient>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.menuOptionTitle, { fontSize: 14, fontWeight: '700', color: colors.foreground }]} numberOfLines={1}>
                    {isFollowingArtist ? tr(`Seguindo ${artistName}`) : tr(`Seguir ${artistName}`)}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedForeground, marginTop: 1 }} numberOfLines={1}>
                    {isFollowingArtist ? tr('Toque para deixar de seguir') : tr('Acompanhar novidades do artista')}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.mutedForeground} style={{ opacity: 0.65 }} />
              </TouchableOpacity>

              {/* Ir para o Artista com miniatura da foto de perfil do artista */}
              {Boolean(artistId) && (
                <TouchableOpacity
                  style={[
                    styles.menuOptionRow,
                    {
                      backgroundColor: 'transparent',
                      borderRadius: 0,
                      paddingVertical: 13,
                      paddingHorizontal: 14,
                    },
                  ]}
                  onPress={() => {
                    setIsOptionsMenuOpen(false);
                    router.push(`/artist/${artistId}` as any);
                  }}
                  activeOpacity={0.72}
                >
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      borderWidth: 1.5,
                      borderColor: `${colors.primary}65`,
                      overflow: 'hidden',
                      backgroundColor: colors.secondary,
                    }}
                  >
                    <CoverImage
                      artistName={artistName}
                      style={{ width: '100%', height: '100%', borderRadius: 19 }}
                      fallbackType="artist"
                      quality="thumb"
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.menuOptionTitle, { fontSize: 14, fontWeight: '700', color: colors.foreground }]} numberOfLines={1}>
                      {tr('Ir para o artista')}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: colors.mutedForeground, marginTop: 1 }} numberOfLines={1}>
                      {artistName}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.mutedForeground} style={{ opacity: 0.65 }} />
                </TouchableOpacity>
              )}
            </View>
          </View>
      </SmoothModal>

      {/* MODAL 4: Compartilhar Nota / Stories do Instagram */}
      <SmoothModal
        visible={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        variant="sheet"
      >
        <View
          style={[
            styles.sheetModalContent,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom + 12 : 20,
            },
          ]}
        >
            <View style={styles.sheetModalDragIndicator} />

            <View style={styles.sheetModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sheetModalTitle, { color: colors.foreground }]}>
                  {tr('Compartilhar Nota')}
                </Text>
                <Text
                  style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 2 }}
                  numberOfLines={1}
                >
                  {album.title} • {artistName}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsShareModalOpen(false)}
                style={styles.sheetCloseBtn}
                accessibilityLabel="Fechar"
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            {/* Card Compartilhável (PNG via react-native-view-shot + expo-sharing) */}
            {Boolean(currentUserReview) && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: 540 }}
                contentContainerStyle={{ paddingVertical: 4 }}
              >
                <ShareableReviewCard
                  albumTitle={album.title}
                  artistName={artistName}
                  albumCover={activeCoverUrl}
                  rating={Number(currentUserReview?.rating || 0)}
                  comment={currentUserReview?.comment}
                  favoriteTrack={currentUserReview?.favoriteTrack}
                  username={
                    authProfile?.username ||
                    user?.email?.split('@')[0] ||
                    'musicpostr'
                  }
                  userName={
                    authProfile?.full_name ||
                    authProfile?.username ||
                    user?.email?.split('@')[0] ||
                    'Você'
                  }
                  userAvatar={authProfile?.avatar_url}
                />
              </ScrollView>
            )}
          </View>
      </SmoothModal>

      {/* MODAL 5: Créditos da Música (estilo streaming ao clicar na faixa) */}
      <SmoothModal
        visible={isTrackCreditsModalOpen}
        onClose={() => setIsTrackCreditsModalOpen(false)}
        variant="sheet"
      >
        <View
          style={[
            styles.sheetModalContent,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom + 14, 22),
              marginBottom: 0,
            },
          ]}
        >
          <View style={styles.sheetModalDragIndicator} />

          <View style={styles.sheetModalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <CoverImage
                uri={coverImage}
                style={{ width: 42, height: 42, borderRadius: 8 }}
                quality="low"
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={[styles.sheetModalTitle, { color: colors.foreground }]}
                >
                  {selectedTrackForCredits?.title || 'Créditos'}
                </Text>
                <Text
                  style={{ fontSize: 12, color: colors.mutedForeground, marginTop: 1 }}
                >
                  {artistName}
                  {selectedTrackForCredits?.duration
                    ? ` • ${formatDuration(selectedTrackForCredits.duration)}`
                    : ''}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setIsTrackCreditsModalOpen(false)}
              style={styles.sheetCloseBtn}
              accessibilityLabel="Fechar créditos"
            >
              <X size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{
              maxHeight: Math.round(Dimensions.get('window').height * 0.56),
            }}
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingTop: 4, paddingBottom: 6 }}
          >
            {isTrackInfoLoading ? (
              <View style={{ paddingVertical: 32, alignItems: 'center', gap: 10 }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={{ fontSize: 12.5, color: colors.mutedForeground }}>
                  {tr('Carregando informações da faixa...')}
                </Text>
              </View>
            ) : (
              <>
                {/* Intérprete */}
                <View
                  style={[
                    styles.trackCreditGroupCard,
                    { backgroundColor: colors.secondary, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.trackCreditGroupTitle, { color: colors.mutedForeground }]}>
                    {tr('INTERPRETADA POR')}
                  </Text>
                  <Text style={[styles.trackCreditMainValue, { color: colors.foreground }]}>
                    {activeTrackCredits?.performers?.length
                      ? activeTrackCredits.performers.join(', ')
                      : artistName}
                  </Text>
                </View>

                {/* Sobre a música (descrição do Genius traduzida para o idioma do usuário) */}
                {Boolean(translatedTrackDescription) && (
                  <View
                    style={[
                      styles.trackCreditGroupCard,
                      { backgroundColor: colors.secondary, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.trackCreditGroupTitle, { color: colors.mutedForeground }]}>
                      {tr('SOBRE A MÚSICA')}
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        lineHeight: 20,
                        color: colors.foreground,
                        textAlign: 'justify',
                        marginTop: 4,
                      }}
                    >
                      {translatedTrackDescription.trim()}
                    </Text>
                  </View>
                )}

                {activeTrackCredits && activeTrackCredits.people.length > 0 ? (
              (
                [
                  {
                    key: 'production',
                    title: tr('PRODUZIDA POR'),
                    items: activeTrackCredits.people.filter(
                      (p) => p.primaryCategory === 'production'
                    ),
                  },
                  {
                    key: 'writing',
                    title: tr('COMPOSIÇÃO E LETRA'),
                    items: activeTrackCredits.people.filter(
                      (p) => p.primaryCategory === 'writing'
                    ),
                  },
                  {
                    key: 'engineering',
                    title: tr('ENGENHARIA E MIXAGEM'),
                    items: activeTrackCredits.people.filter(
                      (p) => p.primaryCategory === 'engineering'
                    ),
                  },
                  {
                    key: 'performance',
                    title: tr('MÚSICOS E OUTROS CRÉDITOS'),
                    items: activeTrackCredits.people.filter(
                      (p) =>
                        p.primaryCategory === 'performance' ||
                        p.primaryCategory === 'other'
                    ),
                  },
                ] as const
              )
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <View
                    key={group.key}
                    style={[
                      styles.trackCreditGroupCard,
                      { backgroundColor: colors.secondary, borderColor: colors.border },
                    ]}
                  >
                    <Text
                      style={[
                        styles.trackCreditGroupTitle,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {group.title}
                    </Text>
                    <View style={{ gap: 10, marginTop: 4 }}>
                      {group.items.map((person) => (
                        <TouchableOpacity
                          key={person.id}
                          activeOpacity={0.8}
                          onPress={() => {
                            setSelectedTrackForCredits(null);
                            router.push({
                              pathname: '/artist/[id]',
                              params: {
                                id: person.mbid
                                  ? person.mbid
                                  : `dz-name-${encodeURIComponent(person.name)}`,
                                name: person.name,
                                photo: person.photoUrl || '',
                                role: person.roles[0] || 'Produtor',
                                isProducer: '1',
                                geniusId: person.id.startsWith('genius-')
                                  ? person.id.replace('genius-', '')
                                  : '',
                              },
                            } as any);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <CreditPersonAvatar
                            name={person.name}
                            initialPhotoUrl={person.photoUrl}
                            size={36}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              style={{
                                fontSize: 13.5,
                                fontWeight: '800',
                                color: colors.foreground,
                              }}
                              numberOfLines={1}
                            >
                              {person.name}
                            </Text>
                            <Text
                              style={{
                                fontSize: 11.5,
                                color: colors.mutedForeground,
                              }}
                              numberOfLines={1}
                            >
                              {person.roles.join(' • ')}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ))
            ) : (
              <View
                style={[
                  styles.trackCreditGroupCard,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
              >
                <Text style={{ fontSize: 12.5, color: colors.mutedForeground, lineHeight: 18 }}>
                  {tr(
                    'Créditos detalhados de produção para esta faixa ainda não foram catalogados no Genius ou MusicBrainz.'
                  )}
                </Text>
              </View>
            )}
              </>
            )}

            {/* Fonte / Gravadora (igual aos streamings) */}
            <View style={{ paddingHorizontal: 4, gap: 2 }}>
              <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                {tr('Fonte')}: {album.label || 'Oficial'} •{' '}
                {activeTrackCredits?.source || albumCredits?.source || 'Genius • MusicBrainz'}
              </Text>
            </View>
          </ScrollView>
        </View>
      </SmoothModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
    gap: 16,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  backPillBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  floatingHeaderBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  blurHeroWrapper: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  heroExpandedCoverWrap: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  heroExpandedCoverImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroTopReadabilityScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 110,
  },
  heroExpandedTextOverlay: {
    paddingHorizontal: 24,
    paddingBottom: 14,
    paddingTop: 24,
    alignItems: 'center',
    gap: 5,
    zIndex: 4,
  },
  heroExpandedTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.5,
    lineHeight: 32,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  heroExpandedArtist: {
    fontSize: 17,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.92)',
    letterSpacing: -0.2,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  heroExpandedMetaLine: {
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
    marginTop: 2,
  },
  heroForegroundContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 22,
    alignItems: 'center',
    gap: 16,
  },
  heroSlidePage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    minHeight: 255,
  },
  heroMetaBadgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
    marginTop: -4,
  },
  heroMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroMetaPillLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  heroMetaPillValue: {
    fontSize: 11.5,
    fontWeight: '800',
    maxWidth: 130,
  },
  creditsGrid: {
    gap: 8,
  },
  creditPersonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  creditPersonName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  creditPersonRoles: {
    fontSize: 11.5,
    lineHeight: 15.5,
  },
  trackCreditGroupCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  trackCreditGroupTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  trackCreditMainValue: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  heroCoverTouch: {
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 14,
  },
  swipeHintBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  swipeHintText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  swipeBackBadge: {
    alignSelf: 'center',
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  heroInfoSlideCard: {
    width: 250,
    borderRadius: 20,
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  heroInfoSlideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.18)',
    paddingBottom: 10,
  },
  heroInfoSlideIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfoSlideTitle: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  heroInfoSlideSubtitle: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 10,
    fontWeight: '600',
  },
  heroInfoGrid: {
    gap: 8,
  },
  albumInfoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
  },
  albumInfoChip: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  albumInfoLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  albumInfoValue: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  heroInfoItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroInfoItemLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 11,
    fontWeight: '600',
  },
  heroInfoItemValue: {
    color: '#fff',
    fontSize: 11.5,
    fontWeight: '800',
    maxWidth: 120,
    textAlign: 'right',
  },
  heroPaginationDots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  heroDot: {
    height: 6,
    borderRadius: 3,
  },
  heroDotActive: {
    width: 18,
  },
  heroDotInactive: {
    width: 6,
  },
  albumActionsSection: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
  },
  sectionHeadingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeadingTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroCoverImage: {
    width: 210,
    height: 210,
    borderRadius: 18,
  },
  hdBadgeOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hdBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  heroTitlesBlock: {
    alignItems: 'center',
    gap: 4,
    maxWidth: '90%',
  },
  heroAlbumTitle: {
    fontSize: 24,
    fontWeight: '900',
    lineHeight: 28,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  heroArtistName: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  musicpostrScoreSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  musicpostrCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
  musicpostrScoreText: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -1,
  },
  musicpostrMetaCol: {
    justifyContent: 'center',
  },
  musicpostrLabel: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  musicpostrSubLabel: {
    fontSize: 11,
    marginTop: 2,
    maxWidth: 190,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
  },
  userReviewQuoteCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
    marginTop: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  userReviewQuoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  userReviewAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  userReviewAuthorName: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  myReviewBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  myReviewBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  userReviewHandle: {
    fontSize: 11.5,
  },
  userReviewScoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  userReviewScoreText: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  quoteBodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 4,
  },
  quoteBodyText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '400',
    fontStyle: 'italic',
    lineHeight: 19,
  },
  userReviewFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  userReviewDateText: {
    fontSize: 11,
  },
  editReviewLink: {
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  editReviewLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  unratedCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 6,
  },
  unratedTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  unratedSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  rateNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  rateNowBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  streamingBox: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
  },
  streamingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  streamingCarouselContent: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 9,
    paddingRight: 4,
  },
  streamingPlatformTile: {
    width: 82,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    gap: 7,
  },
  streamingTileIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streamingTileLabel: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
    textAlign: 'center',
  },
  emptyAwardsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  awardCardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  awardLogoWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  awardLogoImage: {
    width: '100%',
    height: '100%',
  },
  awardNameText: {
    fontSize: 13.5,
    fontWeight: '800',
    flex: 1,
  },
  awardResultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  awardResultBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  awardCategoryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  awardDescText: {
    fontSize: 11,
    lineHeight: 15,
  },
  revUserAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  streamingBtnsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  streamingLogoBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  rateCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  rateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rateTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  rateScoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  genZBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  starBtn: {
    padding: 2,
  },
  successBanner: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  reviewTextarea: {
    minHeight: 92,
    maxHeight: 160,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  sheetStickyFooter: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 8,
  },
  submitReviewBtn: {
    height: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitReviewBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  sectionCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  tracksSection: {
    paddingHorizontal: 16,
    gap: 12,
  },
  tracklistContainer: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  tracksLoadingBox: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  trackNum: {
    width: 24,
    fontSize: 12,
    fontWeight: '700',
  },
  trackName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  trackDuration: {
    fontSize: 12,
  },
  communityReviewItem: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  revHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  revScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  revFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 10,
  },
  revActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  moreReviewsBtn: {
    marginTop: 12,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalImageFrame: {
    height: 300,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sideSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  sideSwitchBtn: {
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderRadius: 999,
  },
  floatingBottomBar: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 12,
    zIndex: 25,
  },
  floatingBarItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  floatingBarIconWrap: {
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  floatingBarLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sheetModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetModalContent: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    marginBottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 14,
  },
  sheetModalDragIndicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    alignSelf: 'center',
    marginBottom: 6,
  },
  sheetModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalFavoriteQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  createListInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  createListInput: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  createListAddBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userListItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
    gap: 12,
  },
  userListItemTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  userListItemSub: {
    fontSize: 11,
    marginTop: 2,
  },
  shareReviewNoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  shareReviewNoteBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  menuOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
  },
  menuOptionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuOptionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  menuOptionSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  sharePreviewCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  instagramStoryBtn: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  instagramStoryGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  instagramStoryTitle: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
  instagramStorySubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    marginTop: 1,
  },
  generalShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  generalShareBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
