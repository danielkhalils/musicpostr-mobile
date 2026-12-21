import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Clock,
  Headphones,
  History,
  Play,
  SlidersHorizontal,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { PremiumBadge } from '@/components/PremiumBadge';
import { SmoothModal } from '@/components/SmoothModal';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import {
  clearListeningStory,
  deleteListeningStoryTrack,
  enrichStoryTracksWithApis,
  fetchHomeListeningStories,
  fetchUserStoryTracks,
  formatStorySummaryDuration,
  formatTrackDuration,
  isStoryCurrentlyPlaying,
  LISTENING_STORIES_UPDATED_EVENT,
  type ListeningStoryItem,
  type ListeningStoryTrack,
} from '@/services/listeningStory.service';
import { AppEvents } from '@/services/storage';

/**
 * Barras musicais animadas simulando música tocando ao vivo.
 */
function MusicEqualizerBars({ color, compact = false }: { color: string; compact?: boolean }) {
  const [bar1] = useState(() => new Animated.Value(0.35));
  const [bar2] = useState(() => new Animated.Value(0.85));
  const [bar3] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    const makeLoop = (val: Animated.Value, min: number, max: number, duration: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, {
            toValue: max,
            duration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: min,
            duration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );

    const a1 = makeLoop(bar1, 0.3, 1, 420);
    const a2 = makeLoop(bar2, 0.25, 1, 310);
    const a3 = makeLoop(bar3, 0.35, 0.95, 370);
    a1.start();
    a2.start();
    a3.start();
    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [bar1, bar2, bar3]);

  return (
    <View style={[styles.eqWrap, compact && { height: 13, gap: 2 }]}>
      {[bar1, bar2, bar3].map((anim, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.eqBar,
            compact && { width: 2.4, height: 12 },
            {
              backgroundColor: color,
              transform: [{ scaleY: anim }],
            },
          ]}
        />
      ))}
    </View>
  );
}

export function ListeningStoriesBar() {
  const { colors, isDark } = useAppTheme();
  const { user, profile } = useAuth();
  const { settings, updateSetting, tr, triggerHaptic } = useSettings();

  const [stories, setStories] = useState<ListeningStoryItem[]>([]);
  const [viewerStory, setViewerStory] = useState<ListeningStoryItem | null>(null);
  const [viewerTracks, setViewerTracks] = useState<ListeningStoryTrack[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [deletingTrackId, setDeletingTrackId] = useState<string | null>(null);
  const [confirmClearAllVisible, setConfirmClearAllVisible] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const loadStories = useCallback(async () => {
    if (!user?.id) {
      setStories([]);
      return;
    }
    const list = await fetchHomeListeningStories(user.id);
    setStories(list);
  }, [user?.id]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  // Atualiza automaticamente a barra quando uma nova música for detectada, pausada ou excluída
  useEffect(() => {
    return AppEvents.on(LISTENING_STORIES_UPDATED_EVENT, () => {
      void loadStories();
    });
  }, [loadStories]);

  // Reavalia o timer de 3 minutos a cada 30s para parar a animação automaticamente ao vencer
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  // Carrega o histórico completo de 24h e enriquece capas/durações via APIs ao abrir a modal
  useEffect(() => {
    let cancelled = false;
    if (!viewerStory) {
      setViewerTracks([]);
      return;
    }

    const loadHistory = async () => {
      setLoadingTracks(true);
      try {
        const rawTracks = await fetchUserStoryTracks(viewerStory.userId, viewerStory);
        if (cancelled) return;
        setViewerTracks(rawTracks);
        setLoadingTracks(false);

        // Enriquecimento assíncrono nas APIs (Deezer / iTunes) para garantir capas e durações
        const needsEnrich = rawTracks.some(
          (t) => !t.albumCover || !t.durationSec || t.durationSec <= 0
        );
        if (needsEnrich) {
          const enriched = await enrichStoryTracksWithApis(rawTracks);
          if (!cancelled) {
            setViewerTracks(enriched);
          }
        }
      } catch {
        if (!cancelled) setLoadingTracks(false);
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [viewerStory]);

  const ownStoryFromDb = stories.find((s) => s.isOwn) || null;
  const ownStory: ListeningStoryItem | null =
    ownStoryFromDb ||
    (settings.isPro && settings.showNowPlaying && settings.nowPlayingTrack?.trim()
      ? {
          id: `local_own_${user?.id || 'me'}`,
          userId: user?.id || '',
          username: profile?.username || 'user',
          displayName: profile?.full_name || profile?.username || tr('Você'),
          avatarUrl: profile?.avatar_url || undefined,
          isPro: true,
          trackTitle: settings.nowPlayingTrack.trim(),
          artistName: settings.nowPlayingArtist?.trim() || tr('Artista'),
          sourceApp: 'Streaming',
          isPlaying: true,
          updatedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          tracksCount: 1,
          isOwn: true,
        }
      : null);

  const friendStories = stories.filter((s) => !s.isOwn);

  const ownIsPlaying = useMemo(
    () => isStoryCurrentlyPlaying(ownStory, nowTick),
    [ownStory, nowTick]
  );

  const viewerIsPlaying = useMemo(
    () => isStoryCurrentlyPlaying(viewerStory, nowTick),
    [viewerStory, nowTick]
  );

  const mainTrack = viewerTracks[0] || (viewerStory
    ? {
        id: viewerStory.id,
        userId: viewerStory.userId,
        trackTitle: viewerStory.trackTitle,
        artistName: viewerStory.artistName,
        albumTitle: viewerStory.albumTitle,
        albumCover: viewerStory.albumCover,
        durationSec: viewerStory.durationSec,
        sourceApp: viewerStory.sourceApp,
        playedAt: viewerStory.updatedAt,
        expiresAt: viewerStory.expiresAt,
      }
    : null);

  const handleDeleteSingleTrack = async (trackId: string) => {
    if (!user?.id || deletingTrackId) return;
    triggerHaptic(10);
    setDeletingTrackId(trackId);
    try {
      const res = await deleteListeningStoryTrack(user.id, trackId);
      if (!res.success) {
        showDynamicToast({
          title: tr('Não foi possível remover'),
          subtitle: tr('Tente novamente em instantes.'),
          type: 'error',
        });
        return;
      }
      const nextTracks = viewerTracks.filter((t) => t.id !== trackId);
      setViewerTracks(nextTracks);

      if (res.remainingCount === 0 || nextTracks.length === 0) {
        await updateSetting('nowPlayingTrack', '');
        await updateSetting('nowPlayingArtist', '');
        setViewerStory(null);
        showDynamicToast({
          title: tr('Music Story removido'),
          subtitle: tr('Todas as faixas foram excluídas.'),
          type: 'info',
        });
      } else {
        // Atualiza cabeçalho da modal caso a faixa principal tenha sido removida
        const newest = nextTracks[0];
        setViewerStory((prev) =>
          prev
            ? {
                ...prev,
                trackTitle: newest.trackTitle,
                artistName: newest.artistName,
                albumTitle: newest.albumTitle,
                albumCover: newest.albumCover,
                durationSec: newest.durationSec,
                tracksCount: nextTracks.length,
              }
            : null
        );
        showDynamicToast({
          title: tr('Faixa removida do Music Story'),
          type: 'info',
        });
      }
      void loadStories();
    } finally {
      setDeletingTrackId(null);
    }
  };

  const handleConfirmClearAll = async () => {
    if (!user?.id || clearingAll) return;
    triggerHaptic(15);
    setClearingAll(true);
    try {
      await clearListeningStory(user.id);
      await updateSetting('nowPlayingTrack', '');
      await updateSetting('nowPlayingArtist', '');
      setConfirmClearAllVisible(false);
      setViewerStory(null);
      setViewerTracks([]);
      await loadStories();
      showDynamicToast({
        title: tr('Music Story excluído'),
        subtitle: tr('Seu histórico de 24h foi limpo completamente.'),
        type: 'info',
      });
    } finally {
      setClearingAll(false);
    }
  };

  if (!user) return null;

  const headerGradientColors: [string, string, string] = isDark
    ? viewerIsPlaying
      ? ['#065f46', '#064e3b', '#121216']
      : ['#3b0764', '#2e1065', '#121216']
    : viewerIsPlaying
      ? ['#059669', '#047857', '#ecfdf5']
      : ['#6d28d9', '#5b21b6', '#f5f3ff'];

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Meu Music Story em cápsula */}
        <TouchableOpacity
          onPress={() => {
            triggerHaptic(8);
            if (ownStory) {
              setViewerStory(ownStory);
            } else {
              router.push('/musicpro' as any);
            }
          }}
          activeOpacity={0.84}
          style={[
            styles.storyCapsule,
            {
              backgroundColor: colors.card,
              borderColor: ownStory
                ? ownIsPlaying
                  ? '#10b98166'
                  : `${colors.primary}45`
                : colors.border,
            },
          ]}
        >
          <View style={styles.capsuleAvatarWrap}>
            {ownStory ? (
              <LinearGradient
                colors={
                  ownIsPlaying
                    ? ['#10b981', '#06b6d4', '#8b5cf6']
                    : ['#8b5cf6', '#ec4899', '#f59e0b']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.capsuleGradientRing}
              >
                <View style={[styles.capsuleAvatarInner, { backgroundColor: colors.card }]}>
                  <CoverImage
                    uri={profile?.avatar_url}
                    style={styles.capsuleAvatarImg}
                    fallbackType="artist"
                    quality="thumb"
                  />
                </View>
              </LinearGradient>
            ) : (
              <View
                style={[
                  styles.capsuleEmptyRing,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.secondary,
                  },
                ]}
              >
                <CoverImage
                  uri={profile?.avatar_url}
                  style={styles.capsuleAvatarImg}
                  fallbackType="artist"
                  quality="thumb"
                />
              </View>
            )}
          </View>

          <View style={styles.capsuleInfo}>
            <Text
              style={[styles.capsuleUserName, { color: colors.foreground }]}
              numberOfLines={1}
            >
              {ownStory ? profile?.full_name || tr('Você') : tr('Music Story')}
            </Text>
            <Text
              style={[styles.capsuleTrackLine, { color: colors.mutedForeground }]}
              numberOfLines={1}
            >
              {ownStory
                ? `${ownStory.trackTitle} • ${ownStory.artistName}`
                : tr('Compartilhe com a galera')}
            </Text>
          </View>

          {ownStory ? (
            ownIsPlaying ? (
              <MusicEqualizerBars color="#10b981" />
            ) : (
              <History size={14} color={colors.mutedForeground} />
            )
          ) : null}
        </TouchableOpacity>

        {/* Stories dos Amigos em cápsula */}
        {friendStories.map((story) => {
          const playingNow = isStoryCurrentlyPlaying(story, nowTick);
          return (
            <TouchableOpacity
              key={story.id}
              onPress={() => {
                triggerHaptic(8);
                setViewerStory(story);
              }}
              activeOpacity={0.84}
              style={[
                styles.storyCapsule,
                {
                  backgroundColor: colors.card,
                  borderColor: playingNow ? '#10b98160' : `${colors.primary}40`,
                },
              ]}
            >
              <View style={styles.capsuleAvatarWrap}>
                <LinearGradient
                  colors={
                    playingNow
                      ? ['#10b981', '#06b6d4', '#8b5cf6']
                      : ['#8b5cf6', '#ec4899', '#f59e0b']
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.capsuleGradientRing}
                >
                  <View style={[styles.capsuleAvatarInner, { backgroundColor: colors.card }]}>
                    <CoverImage
                      uri={story.avatarUrl}
                      style={styles.capsuleAvatarImg}
                      fallbackType="artist"
                      quality="thumb"
                    />
                  </View>
                </LinearGradient>
              </View>

              <View style={styles.capsuleInfo}>
                <Text
                  style={[styles.capsuleUserName, { color: colors.foreground }]}
                  numberOfLines={1}
                >
                  {story.displayName}
                </Text>
                <Text
                  style={[styles.capsuleTrackLine, { color: colors.mutedForeground }]}
                  numberOfLines={1}
                >
                  {story.trackTitle} • {story.artistName}
                </Text>
              </View>

              {playingNow ? (
                <MusicEqualizerBars color="#10b981" />
              ) : (
                <History size={14} color={colors.mutedForeground} />
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Modal estilo Playlist (24h Music Story) */}
      <SmoothModal
        visible={Boolean(viewerStory)}
        onClose={() => setViewerStory(null)}
        variant="dialog"
        backdropColor="rgba(0, 0, 0, 0.78)"
      >
        {viewerStory && (
          <View
            style={[
              styles.playlistCard,
              {
                backgroundColor: isDark ? '#121216' : colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            {/* Cabeçalho gradiente estilo playlist do Spotify */}
            <LinearGradient
              colors={headerGradientColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.playlistHeaderGradient}
            >
              <View style={styles.headerTopActions}>
                <View style={styles.liveTagPill}>
                  <View
                    style={[
                      styles.liveDot,
                      { backgroundColor: viewerIsPlaying ? '#22c55e' : '#a1a1aa' },
                    ]}
                  />
                  <Text style={styles.liveTagText}>
                    {viewerIsPlaying
                      ? tr('Tocando agora')
                      : tr('Music Story • 24h')}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {viewerStory.isOwn && (
                    <TouchableOpacity
                      onPress={() => {
                        triggerHaptic(10);
                        setConfirmClearAllVisible(true);
                      }}
                      activeOpacity={0.8}
                      style={styles.headerIconBtn}
                      accessibilityLabel={tr('Excluir Music Story completo')}
                    >
                      <Trash2 size={15} color="#fca5a5" />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => setViewerStory(null)}
                    activeOpacity={0.8}
                    style={styles.headerIconBtn}
                  >
                    <X size={16} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Hero: Capa principal à esquerda + info à direita */}
              <View style={styles.heroRow}>
                <View style={styles.heroCoverWrap}>
                  <CoverImage
                    uri={mainTrack?.albumCover || viewerStory.albumCover}
                    albumTitle={mainTrack?.albumTitle || mainTrack?.trackTitle || viewerStory.trackTitle}
                    albumArtist={mainTrack?.artistName || viewerStory.artistName}
                    style={styles.heroCoverImg}
                    fallbackType="album"
                    quality="medium"
                  />
                </View>

                <View style={styles.heroInfoCol}>
                  <Text style={styles.heroEyebrow} numberOfLines={1}>
                    {viewerIsPlaying
                      ? `${tr('Ouvindo no')} ${viewerStory.sourceApp}`
                      : tr('Últimas 24 horas')}
                  </Text>
                  <Text style={styles.heroTitle} numberOfLines={2}>
                    {mainTrack?.trackTitle || viewerStory.trackTitle}
                  </Text>
                  <Text style={styles.heroArtist} numberOfLines={1}>
                    {mainTrack?.artistName || viewerStory.artistName}
                  </Text>

                  <View style={styles.heroUserRow}>
                    <CoverImage
                      uri={viewerStory.avatarUrl}
                      style={styles.heroMiniAvatar}
                      fallbackType="artist"
                      quality="thumb"
                    />
                    <Text style={styles.heroUserMeta} numberOfLines={1}>
                      {viewerStory.displayName}
                    </Text>
                    {viewerStory.isPro && <PremiumBadge size="xs" label="PRO" />}
                  </View>
                  <Text style={styles.heroSummaryMeta} numberOfLines={1}>
                    {formatStorySummaryDuration(
                      viewerTracks.length > 0
                        ? viewerTracks
                        : [{ durationSec: viewerStory.durationSec }]
                    )}
                  </Text>
                </View>
              </View>

              {/* Barra de controles / status abaixo do hero */}
              <View style={styles.controlsBar}>
                <View style={styles.controlsLeft}>
                  <View
                    style={[
                      styles.playCircleBadge,
                      {
                        backgroundColor: viewerIsPlaying ? '#22c55e' : 'rgba(255,255,255,0.16)',
                      },
                    ]}
                  >
                    {viewerIsPlaying ? (
                      <MusicEqualizerBars color="#052e16" compact />
                    ) : (
                      <Play size={14} color="#ffffff" fill="#ffffff" />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[
                        styles.controlsStatusTitle,
                        { color: isDark ? '#ffffff' : '#0f172a' },
                      ]}
                      numberOfLines={1}
                    >
                      {viewerIsPlaying
                        ? tr('Ao vivo agora')
                        : tr('Reprodução pausada')}
                    </Text>
                    <Text
                      style={[
                        styles.controlsStatusSub,
                        { color: isDark ? 'rgba(255,255,255,0.68)' : '#475569' },
                      ]}
                      numberOfLines={1}
                    >
                      {viewerIsPlaying
                        ? tr('Atualiza automaticamente ao trocar de faixa')
                        : tr('Faixas somem automaticamente após 24h')}
                    </Text>
                  </View>
                </View>

                {viewerStory.isOwn ? (
                  <TouchableOpacity
                    onPress={() => {
                      setViewerStory(null);
                      router.push('/musicpro' as any);
                    }}
                    activeOpacity={0.8}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: isDark
                          ? 'rgba(255,255,255,0.12)'
                          : 'rgba(15,23,42,0.08)',
                      },
                    ]}
                  >
                    <SlidersHorizontal
                      size={13}
                      color={isDark ? '#ffffff' : '#0f172a'}
                    />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => {
                      const targetUsername = viewerStory.username;
                      setViewerStory(null);
                      router.push(`/user/${targetUsername}` as any);
                    }}
                    activeOpacity={0.8}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: isDark
                          ? 'rgba(255,255,255,0.12)'
                          : 'rgba(15,23,42,0.08)',
                      },
                    ]}
                  >
                    <UserIcon size={13} color={isDark ? '#ffffff' : '#0f172a'} />
                    <Text
                      style={[
                        styles.actionChipText,
                        { color: isDark ? '#ffffff' : '#0f172a' },
                      ]}
                    >
                      {tr('Perfil')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </LinearGradient>

            {/* Cabeçalho da tabela (# | Título | Duração) */}
            <View
              style={[
                styles.tableHeader,
                { borderBottomColor: colors.border },
              ]}
            >
              <Text style={[styles.tableColIdx, { color: colors.mutedForeground }]}>
                #
              </Text>
              <Text style={[styles.tableColTitle, { color: colors.mutedForeground }]}>
                {tr('Título')}
              </Text>
              <View style={styles.tableColDur}>
                <Clock size={13} color={colors.mutedForeground} />
              </View>
              {viewerStory.isOwn && <View style={{ width: 28 }} />}
            </View>

            {/* Lista de músicas ouvidas nas últimas 24h */}
            {loadingTracks ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
                  {tr('Carregando histórico de 24h...')}
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.trackListScroll}
                contentContainerStyle={styles.trackListContent}
                showsVerticalScrollIndicator={false}
              >
                {viewerTracks.map((track, index) => {
                  const isCurrentLive = index === 0 && viewerIsPlaying;
                  const isDeleting = deletingTrackId === track.id;
                  return (
                    <View
                      key={track.id}
                      style={[
                        styles.trackRow,
                        isCurrentLive && {
                          backgroundColor: isDark
                            ? 'rgba(34, 197, 94, 0.08)'
                            : 'rgba(16, 185, 129, 0.08)',
                        },
                      ]}
                    >
                      <View style={styles.trackIdxBox}>
                        {isCurrentLive ? (
                          <MusicEqualizerBars color="#22c55e" compact />
                        ) : (
                          <Text
                            style={[
                              styles.trackIdxText,
                              { color: colors.mutedForeground },
                            ]}
                          >
                            {index + 1}
                          </Text>
                        )}
                      </View>

                      <View
                        style={[
                          styles.trackThumbWrap,
                          { backgroundColor: colors.secondary },
                        ]}
                      >
                        <CoverImage
                          uri={track.albumCover}
                          albumTitle={track.albumTitle || track.trackTitle}
                          albumArtist={track.artistName}
                          style={styles.trackThumbImg}
                          fallbackType="album"
                          quality="thumb"
                        />
                      </View>

                      <View style={styles.trackTextCol}>
                        <Text
                          style={[
                            styles.trackTitleText,
                            {
                              color: isCurrentLive ? '#22c55e' : colors.foreground,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {track.trackTitle}
                        </Text>
                        <Text
                          style={[
                            styles.trackArtistText,
                            { color: colors.mutedForeground },
                          ]}
                          numberOfLines={1}
                        >
                          {track.artistName}
                          {track.albumTitle ? ` • ${track.albumTitle}` : ''}
                        </Text>
                      </View>

                      <Text
                        style={[
                          styles.trackDurText,
                          { color: colors.mutedForeground },
                        ]}
                      >
                        {formatTrackDuration(track.durationSec)}
                      </Text>

                      {viewerStory.isOwn && (
                        <TouchableOpacity
                          onPress={() => void handleDeleteSingleTrack(track.id)}
                          disabled={Boolean(deletingTrackId)}
                          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                          style={styles.deleteTrackBtn}
                        >
                          {isDeleting ? (
                            <ActivityIndicator size="small" color={colors.mutedForeground} />
                          ) : (
                            <Trash2 size={14} color={colors.mutedForeground} />
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        )}
      </SmoothModal>

      {/* Modal padronizada de confirmação para excluir o Music Story completo */}
      <SmoothModal
        visible={confirmClearAllVisible}
        onClose={() => !clearingAll && setConfirmClearAllVisible(false)}
        variant="dialog"
      >
        <View
          style={[
            styles.confirmCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.confirmIconCircle,
              { backgroundColor: 'rgba(239, 68, 68, 0.14)' },
            ]}
          >
            <Trash2 size={22} color="#ef4444" />
          </View>
          <Text style={[styles.confirmTitle, { color: colors.foreground }]}>
            {tr('Excluir Music Story completo?')}
          </Text>
          <Text style={[styles.confirmDesc, { color: colors.mutedForeground }]}>
            {tr(
              'Todas as músicas registradas nas últimas 24 horas serão removidas permanentemente da sua lista.'
            )}
          </Text>

          <View style={styles.confirmActions}>
            <TouchableOpacity
              onPress={() => setConfirmClearAllVisible(false)}
              disabled={clearingAll}
              activeOpacity={0.8}
              style={[
                styles.confirmBtn,
                { backgroundColor: colors.secondary, borderColor: colors.border, borderWidth: 1 },
              ]}
            >
              <Text style={[styles.confirmBtnText, { color: colors.foreground }]}>
                {tr('Cancelar')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleConfirmClearAll()}
              disabled={clearingAll}
              activeOpacity={0.82}
              style={[styles.confirmBtn, { backgroundColor: '#ef4444' }]}
            >
              {clearingAll ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={[styles.confirmBtnText, { color: '#ffffff' }]}>
                  {tr('Excluir tudo')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </SmoothModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 10,
  },
  scrollContent: {
    paddingHorizontal: 0,
    paddingVertical: 6,
    gap: 10,
  },
  storyCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 8,
    paddingRight: 13,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 255,
    minWidth: 180,
  },
  capsuleAvatarWrap: {
    width: 38,
    height: 38,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleGradientRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleAvatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
    padding: 1.5,
    overflow: 'hidden',
  },
  capsuleEmptyRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.2,
    overflow: 'hidden',
  },
  capsuleAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
  },
  capsuleInfo: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  capsuleUserName: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  capsuleTrackLine: {
    fontSize: 11,
    fontWeight: '500',
  },
  eqWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2.5,
    height: 16,
    paddingHorizontal: 2,
    flexShrink: 0,
  },
  eqBar: {
    width: 3,
    height: 15,
    borderRadius: 2,
  },
  // Modal Playlist Spotify-inspired
  playlistCard: {
    width: '92%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  playlistHeaderGradient: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 12,
  },
  headerTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.28)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  liveTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ffffff',
  },
  headerIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroCoverWrap: {
    width: 92,
    height: 92,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.25)',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  heroCoverImg: {
    width: '100%',
    height: '100%',
  },
  heroInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.82)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.3,
    lineHeight: 21,
  },
  heroArtist: {
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.88)',
  },
  heroUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  heroMiniAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  heroUserMeta: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ffffff',
    flexShrink: 1,
  },
  heroSummaryMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.78)',
    marginTop: 1,
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  controlsLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  playCircleBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  controlsStatusTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  controlsStatusSub: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  actionChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableColIdx: {
    width: 24,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  tableColTitle: {
    flex: 1,
    marginLeft: 10,
    fontSize: 11,
    fontWeight: '700',
  },
  tableColDur: {
    width: 44,
    alignItems: 'flex-end',
  },
  loadingWrap: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  trackListScroll: {
    maxHeight: 300,
  },
  trackListContent: {
    paddingVertical: 6,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  trackIdxBox: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackIdxText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  trackThumbWrap: {
    width: 40,
    height: 40,
    borderRadius: 6,
    overflow: 'hidden',
    flexShrink: 0,
  },
  trackThumbImg: {
    width: '100%',
    height: '100%',
  },
  trackTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  trackTitleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  trackArtistText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  trackDurText: {
    width: 40,
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  deleteTrackBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Modal padronizada de confirmação
  confirmCard: {
    width: '86%',
    maxWidth: 340,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  confirmIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  confirmDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 8,
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
