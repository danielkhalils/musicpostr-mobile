import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Headphones,
  Plus,
  Radio,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { PremiumBadge } from '@/components/PremiumBadge';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import {
  clearListeningStory,
  detectLocalNowPlaying,
  fetchHomeListeningStories,
  openNotificationAccessSettings,
  publishListeningStory,
  type ListeningStoryItem,
} from '@/services/listeningStory.service';

const SOURCE_APPS = [
  'Player Local',
  'Spotify',
  'YouTube Music',
  'Apple Music',
  'Deezer',
];

function formatStoryAge(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Agora';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (mins < 1) return 'Agora';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return '1d';
}

/**
 * Barras musicais animadas simulando música tocando ao vivo.
 */
function MusicEqualizerBars({ color }: { color: string }) {
  const bar1 = useRef(new Animated.Value(0.35)).current;
  const bar2 = useRef(new Animated.Value(0.85)).current;
  const bar3 = useRef(new Animated.Value(0.5)).current;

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
    <View style={styles.eqWrap}>
      {[bar1, bar2, bar3].map((anim, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.eqBar,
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
  const [composerOpen, setComposerOpen] = useState(false);

  const [trackInput, setTrackInput] = useState(settings.nowPlayingTrack || '');
  const [artistInput, setArtistInput] = useState(settings.nowPlayingArtist || '');
  const [sourceApp, setSourceApp] = useState('Player Local');
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);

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

  // Detecção automática em segundo plano quando "Ouvindo agora" (Musicpro) está ativo
  const syncAutoDetectedTrack = useCallback(async () => {
    if (!user?.id || !settings.isPro || !settings.showNowPlaying) return;
    const res = await detectLocalNowPlaying();
    if (res.trackTitle && res.artistName) {
      const changed =
        res.trackTitle !== settings.nowPlayingTrack ||
        res.artistName !== settings.nowPlayingArtist;
      if (changed) {
        await updateSetting('nowPlayingTrack', res.trackTitle);
        await updateSetting('nowPlayingArtist', res.artistName);
        await publishListeningStory({
          userId: user.id,
          trackTitle: res.trackTitle,
          artistName: res.artistName,
          albumTitle: res.albumTitle,
          sourceApp: res.sourceApp || 'Streaming',
        });
        await loadStories();
      }
    }
  }, [
    user?.id,
    settings.isPro,
    settings.showNowPlaying,
    settings.nowPlayingTrack,
    settings.nowPlayingArtist,
    updateSetting,
    loadStories,
  ]);

  useEffect(() => {
    if (!settings.isPro || !settings.showNowPlaying) return;
    void syncAutoDetectedTrack();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncAutoDetectedTrack();
      }
    });
    return () => sub.remove();
  }, [settings.isPro, settings.showNowPlaying, syncAutoDetectedTrack]);

  const ownStory = stories.find((s) => s.isOwn) || null;
  const friendStories = stories.filter((s) => !s.isOwn);

  const openComposer = () => {
    triggerHaptic(10);
    setTrackInput(ownStory?.trackTitle || settings.nowPlayingTrack || '');
    setArtistInput(ownStory?.artistName || settings.nowPlayingArtist || '');
    setSourceApp(ownStory?.sourceApp || 'Player Local');
    setComposerOpen(true);
  };

  const handleDetectLocal = async () => {
    triggerHaptic(10);
    setDetecting(true);
    try {
      const res = await detectLocalNowPlaying();
      if (res.needsPermission) {
        showDynamicToast({
          title: tr('Permissão necessária'),
          subtitle: tr('Ative o Acesso às Notificações para o Musicpostr.'),
          type: 'info',
          durationMs: 3600,
        });
        await openNotificationAccessSettings();
        return;
      }
      if (res.trackTitle) {
        setTrackInput(res.trackTitle);
        if (res.artistName) setArtistInput(res.artistName);
        if (res.sourceApp) setSourceApp(res.sourceApp);
        showDynamicToast({
          title: tr('Música detectada'),
          subtitle: `${res.trackTitle}${res.artistName ? ` • ${res.artistName}` : ''}`,
          type: 'success',
        });
      } else {
        showDynamicToast({
          title: tr('Detecção automática'),
          subtitle: res.reason || tr('Nenhuma música detectada no momento.'),
          type: 'info',
          durationMs: 3600,
        });
      }
    } finally {
      setDetecting(false);
    }
  };

  const handlePublish = async () => {
    if (!user?.id) return;
    if (!trackInput.trim() || !artistInput.trim()) {
      showDynamicToast({
        title: tr('Preencha música e artista'),
        type: 'warning',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await publishListeningStory({
        userId: user.id,
        trackTitle: trackInput.trim(),
        artistName: artistInput.trim(),
        sourceApp,
      });
      if (!res.success) {
        showDynamicToast({
          title: tr('Erro ao publicar Story'),
          subtitle: res.error,
          type: 'error',
        });
        return;
      }

      await updateSetting('nowPlayingTrack', trackInput.trim());
      await updateSetting('nowPlayingArtist', artistInput.trim());
      setComposerOpen(false);
      await loadStories();
      showDynamicToast({
        title: tr('Story publicado!'),
        subtitle: `${trackInput.trim()} • ${artistInput.trim()}`,
        type: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearOwnStory = async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      await clearListeningStory(user.id);
      setComposerOpen(false);
      await loadStories();
      showDynamicToast({
        title: tr('Story removido'),
        type: 'info',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Meu Story em cápsula */}
        <TouchableOpacity
          onPress={() => {
            if (ownStory) {
              triggerHaptic(8);
              setViewerStory(ownStory);
            } else {
              openComposer();
            }
          }}
          onLongPress={openComposer}
          activeOpacity={0.84}
          style={[
            styles.storyCapsule,
            {
              backgroundColor: colors.card,
              borderColor: ownStory ? `${colors.primary}55` : colors.border,
            },
          ]}
        >
          <View style={styles.capsuleAvatarWrap}>
            {ownStory ? (
              <LinearGradient
                colors={['#8b5cf6', '#ec4899', '#f59e0b']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.capsuleGradientRing}
              >
                <View
                  style={[
                    styles.capsuleAvatarInner,
                    { backgroundColor: colors.card },
                  ]}
                >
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
              {ownStory ? profile?.full_name || tr('Você') : tr('Seu Story')}
            </Text>
            <Text
              style={[styles.capsuleTrackLine, { color: colors.mutedForeground }]}
              numberOfLines={1}
            >
              {ownStory
                ? `${ownStory.trackTitle} • ${ownStory.artistName}`
                : tr('Compartilhar o que está ouvindo')}
            </Text>
          </View>

          {ownStory ? (
            <MusicEqualizerBars color={colors.primary} />
          ) : (
            <View
              style={[
                styles.capsulePlusBtn,
                { backgroundColor: `${colors.primary}1F` },
              ]}
            >
              <Plus size={14} color={colors.primary} strokeWidth={2.6} />
            </View>
          )}
        </TouchableOpacity>

        {/* Stories dos Amigos em cápsula */}
        {friendStories.map((story) => (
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
                borderColor: `${colors.primary}45`,
              },
            ]}
          >
            <View style={styles.capsuleAvatarWrap}>
              <LinearGradient
                colors={['#8b5cf6', '#ec4899', '#f59e0b']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.capsuleGradientRing}
              >
                <View
                  style={[
                    styles.capsuleAvatarInner,
                    { backgroundColor: colors.card },
                  ]}
                >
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

            <MusicEqualizerBars color="#10b981" />
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Modal Visualizador de Story */}
      <Modal
        visible={Boolean(viewerStory)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerStory(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setViewerStory(null)}
        >
          <Pressable
            style={[
              styles.viewerCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
            onPress={() => {}}
          >
            {viewerStory && (
              <>
                <View style={styles.viewerHeader}>
                  <View style={styles.viewerUserRow}>
                    <CoverImage
                      uri={viewerStory.avatarUrl}
                      style={styles.viewerAvatar}
                      fallbackType="artist"
                      quality="thumb"
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Text
                          style={[styles.viewerName, { color: colors.foreground }]}
                          numberOfLines={1}
                        >
                          {viewerStory.displayName}
                        </Text>
                        {viewerStory.isPro && <PremiumBadge size="xs" label="PRO" />}
                      </View>
                      <Text
                        style={[styles.viewerMeta, { color: colors.mutedForeground }]}
                        numberOfLines={1}
                      >
                        @{viewerStory.username} • {formatStoryAge(viewerStory.updatedAt)}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => setViewerStory(null)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <X size={18} color={colors.mutedForeground} />
                  </TouchableOpacity>
                </View>

                <View
                  style={[
                    styles.sourcePill,
                    {
                      backgroundColor: `${colors.primary}18`,
                      borderColor: `${colors.primary}38`,
                    },
                  ]}
                >
                  <Headphones size={12} color={colors.primary} />
                  <Text style={[styles.sourcePillText, { color: colors.primary }]}>
                    {tr('Ouvindo agora no')} {viewerStory.sourceApp}
                  </Text>
                </View>

                <View
                  style={[
                    styles.viewerCoverWrap,
                    { backgroundColor: colors.secondary, borderColor: colors.border },
                  ]}
                >
                  <CoverImage
                    uri={viewerStory.albumCover}
                    albumTitle={viewerStory.albumTitle || viewerStory.trackTitle}
                    albumArtist={viewerStory.artistName}
                    style={styles.viewerCover}
                    fallbackType="album"
                    quality="medium"
                  />
                </View>

                <Text
                  style={[styles.viewerTrackTitle, { color: colors.foreground }]}
                  numberOfLines={2}
                >
                  {viewerStory.trackTitle}
                </Text>
                <Text
                  style={[styles.viewerArtistName, { color: colors.mutedForeground }]}
                  numberOfLines={1}
                >
                  {viewerStory.artistName}
                </Text>

                <View style={styles.viewerFooter}>
                  {viewerStory.isOwn ? (
                    <TouchableOpacity
                      onPress={() => {
                        setViewerStory(null);
                        openComposer();
                      }}
                      activeOpacity={0.82}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: colors.primary },
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>
                        {tr('Atualizar o que estou ouvindo')}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => {
                        const targetUsername = viewerStory.username;
                        setViewerStory(null);
                        router.push(`/user/${targetUsername}` as any);
                      }}
                      activeOpacity={0.82}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: colors.primary },
                      ]}
                    >
                      <UserIcon size={15} color="#ffffff" />
                      <Text style={styles.primaryBtnText}>
                        {tr('Ver perfil')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal Publicar / Atualizar Story */}
      <Modal
        visible={composerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setComposerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setComposerOpen(false)}
        >
          <Pressable
            style={[
              styles.composerCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
            onPress={() => {}}
          >
            <View style={styles.composerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Headphones size={18} color={colors.primary} />
                <Text style={[styles.composerTitle, { color: colors.foreground }]}>
                  {tr('O que você está ouvindo?')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setComposerOpen(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => void handleDetectLocal()}
              disabled={detecting}
              activeOpacity={0.8}
              style={[
                styles.detectBtn,
                {
                  backgroundColor: isDark
                    ? 'rgba(139, 92, 246, 0.16)'
                    : 'rgba(124, 58, 237, 0.10)',
                  borderColor: `${colors.primary}45`,
                },
              ]}
            >
              {detecting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Radio size={15} color={colors.primary} />
              )}
              <Text style={[styles.detectBtnText, { color: colors.primary }]}>
                {tr('Detectar música tocando no aparelho')}
              </Text>
            </TouchableOpacity>

            <TextInput
              value={trackInput}
              onChangeText={setTrackInput}
              placeholder={tr('Nome da música')}
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                {
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                  color: colors.foreground,
                },
              ]}
            />

            <TextInput
              value={artistInput}
              onChangeText={setArtistInput}
              placeholder={tr('Artista')}
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                {
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                  color: colors.foreground,
                },
              ]}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.sourcesRow}
            >
              {SOURCE_APPS.map((app) => {
                const active = sourceApp === app;
                return (
                  <TouchableOpacity
                    key={app}
                    onPress={() => setSourceApp(app)}
                    style={[
                      styles.sourceChip,
                      {
                        backgroundColor: active
                          ? `${colors.primary}20`
                          : colors.secondary,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: active ? '800' : '600',
                        color: active ? colors.primary : colors.mutedForeground,
                      }}
                    >
                      {app}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              onPress={() => void handlePublish()}
              disabled={saving}
              activeOpacity={0.85}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 },
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {tr('Publicar no Story')}
                </Text>
              )}
            </TouchableOpacity>

            {ownStory && (
              <TouchableOpacity
                onPress={() => void handleClearOwnStory()}
                disabled={saving}
                activeOpacity={0.8}
                style={[
                  styles.deleteBtn,
                  {
                    backgroundColor: `${colors.destructive}14`,
                    borderColor: `${colors.destructive}40`,
                  },
                ]}
              >
                <Trash2 size={14} color={colors.destructive} />
                <Text
                  style={[styles.deleteBtnText, { color: colors.destructive }]}
                >
                  {tr('Remover Story atual')}
                </Text>
              </TouchableOpacity>
            )}
          </Pressable>
        </Pressable>
      </Modal>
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
    maxWidth: 250,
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
  capsulePlusBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  viewerCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  viewerHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  viewerUserRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  viewerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  viewerName: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  viewerMeta: {
    fontSize: 11.5,
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  sourcePillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  viewerCoverWrap: {
    width: 196,
    height: 196,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    marginVertical: 4,
  },
  viewerCover: {
    width: '100%',
    height: '100%',
  },
  viewerTrackTitle: {
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
  },
  viewerArtistName: {
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: -6,
  },
  viewerFooter: {
    width: '100%',
    marginTop: 6,
  },
  composerCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  composerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  composerTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  detectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  detectBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13.5,
  },
  sourcesRow: {
    gap: 8,
    paddingVertical: 2,
  },
  sourceChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 15,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  deleteBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  deleteBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
