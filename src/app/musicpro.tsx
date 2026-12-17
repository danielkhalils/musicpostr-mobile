import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Check,
  Crown,
  Headphones,
  Layers,
  Lock,
  Palette,
  Radio,
  Smartphone,
  Sparkles,
  Trophy,
} from 'lucide-react-native';
import { PageHeader } from '@/components/PageHeader';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import { isProfileProActive, updateUserProStatus } from '@/services/profile.service';
import {
  clearListeningStory,
  detectLocalNowPlaying,
  openNotificationAccessSettings,
  publishListeningStory,
} from '@/services/listeningStory.service';
import {
  APP_ACCENT_COLORS,
  type ActivityStatusOption,
  type AppAccentColorOption,
  type AppIconVariantOption,
} from '@/services/settings.service';
import { safeGoBack } from '@/utils/navigation';

const ACTIVITY_OPTIONS: { key: ActivityStatusOption; label: string; color: string }[] = [
  { key: 'online', label: 'Online', color: '#10b981' },
  { key: 'away', label: 'Ausente', color: '#f59e0b' },
  { key: 'offline', label: 'Offline', color: '#71717a' },
];

const APP_ICON_OPTIONS: {
  key: AppIconVariantOption;
  label: string;
  bg: [string, string];
  iconColor: string;
}[] = [
  { key: 'classic', label: 'Clássico', bg: ['#7c3aed', '#4f46e5'], iconColor: '#ffffff' },
  { key: 'gold', label: 'Dourado', bg: ['#f59e0b', '#b45309'], iconColor: '#18181b' },
  { key: 'neon', label: 'Neon', bg: ['#06b6d4', '#ec4899'], iconColor: '#ffffff' },
  { key: 'minimal', label: 'Minimal', bg: ['#18181b', '#27272a'], iconColor: '#fafafa' },
];

export default function MusicproScreen() {
  const { colors, isDark, accentColor, setAccentColor } = useAppTheme();
  const { user, profile, refreshProfile } = useAuth();
  const { settings, updateSetting, tr, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();

  const isPro = Boolean(settings.isPro || isProfileProActive(profile));
  const [detectingTrack, setDetectingTrack] = useState(false);

  const handleTogglePro = async () => {
    triggerHaptic(20);
    const next = !isPro;
    await updateSetting('isPro', next);
    if (user?.id) {
      await updateUserProStatus(user.id, next);
      await refreshProfile();
    }
    if (!next) {
      setAccentColor('purple');
      await updateSetting('appAccentColor', 'purple');
    }
    showDynamicToast({
      title: next ? tr('Bem-vindo ao Musicpro!') : tr('Assinatura Musicpro pausada'),
      subtitle: next
        ? tr('Todos os recursos exclusivos foram desbloqueados.')
        : tr('Você voltou ao plano gratuito.'),
      type: next ? 'premium' : 'info',
    });
  };

  const requireProGuard = () => {
    if (isPro) return true;
    triggerHaptic(10);
    showDynamicToast({
      title: tr('Recurso exclusivo Musicpro'),
      subtitle: tr('Ative o Musicpro acima para personalizar.'),
      type: 'premium',
    });
    return false;
  };

  const handleSelectAccent = async (key: AppAccentColorOption) => {
    if (!requireProGuard()) return;
    triggerHaptic(10);
    setAccentColor(key);
    await updateSetting('appAccentColor', key);
    showDynamicToast({
      title: tr('Cor do app atualizada'),
      subtitle: APP_ACCENT_COLORS[key].label,
      type: 'premium',
    });
  };

  const handleSelectActivity = async (key: ActivityStatusOption) => {
    if (!requireProGuard()) return;
    triggerHaptic(10);
    await updateSetting('activityStatus', key);
  };

  const handleSelectIcon = async (key: AppIconVariantOption) => {
    if (!requireProGuard()) return;
    triggerHaptic(10);
    await updateSetting('appIconVariant', key);
    showDynamicToast({
      title: tr('Ícone do app selecionado'),
      subtitle: APP_ICON_OPTIONS.find((i) => i.key === key)?.label,
      type: 'premium',
    });
  };

  const handleDetectNowPlaying = async (silentIfEmpty = false) => {
    if (!requireProGuard()) return;
    triggerHaptic(10);
    setDetectingTrack(true);
    try {
      const res = await detectLocalNowPlaying();
      if (res.needsPermission) {
        showDynamicToast({
          title: tr('Permissão necessária'),
          subtitle: tr('Ative o Acesso às Notificações para detectar músicas dos streamings.'),
          type: 'info',
          durationMs: 3600,
        });
        await openNotificationAccessSettings();
        return;
      }

      if (res.trackTitle) {
        await updateSetting('nowPlayingTrack', res.trackTitle);
        await updateSetting('nowPlayingArtist', res.artistName || '');
        await updateSetting('showNowPlaying', true);
        if (user?.id) {
          await publishListeningStory({
            userId: user.id,
            trackTitle: res.trackTitle,
            artistName: res.artistName || 'Artista',
            albumTitle: res.albumTitle,
            sourceApp: res.sourceApp || 'Streaming',
          });
        }
        showDynamicToast({
          title: tr('Música detectada!'),
          subtitle: `${res.trackTitle}${res.artistName ? ` • ${res.artistName}` : ''}`,
          type: 'premium',
        });
      } else if (!silentIfEmpty) {
        showDynamicToast({
          title: tr('Nenhuma música de streaming tocando'),
          subtitle: res.reason || tr('Abra Spotify, YouTube Music, Apple Music ou Deezer e tente novamente.'),
          type: 'info',
          durationMs: 3400,
        });
      }
    } finally {
      setDetectingTrack(false);
    }
  };

  const handleToggleNowPlaying = async (val: boolean) => {
    if (!requireProGuard()) return;
    triggerHaptic(8);
    await updateSetting('showNowPlaying', val);
    if (val) {
      await handleDetectNowPlaying(true);
    } else if (user?.id) {
      await clearListeningStory(user.id);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 24) + 28,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <PageHeader
          title="Musicpro"
          onBack={() => safeGoBack('/settings')}
          backLabel={tr('Voltar')}
        />

        {/* Hero Card Premium */}
        <LinearGradient
          colors={isDark ? ['#291d06', '#1c1508', '#141418'] : ['#fef3c7', '#fde68a', '#fffbeb']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.heroCard,
            { borderColor: 'rgba(251, 191, 36, 0.55)' },
          ]}
        >
          <View style={styles.heroTopRow}>
            <View style={styles.proPill}>
              <Crown size={13} color="#18181b" fill="#18181b" />
              <Text style={styles.proPillText}>MUSICPRO</Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: isPro
                    ? 'rgba(16, 185, 129, 0.18)'
                    : 'rgba(251, 191, 36, 0.18)',
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '800',
                  color: isPro ? '#10b981' : '#f59e0b',
                }}
              >
                {isPro ? tr('ATIVO') : tr('PLANO PRO')}
              </Text>
            </View>
          </View>

          <Text style={[styles.heroTitle, { color: isDark ? '#fef3c7' : '#78350f' }]}>
            {isPro
              ? tr('Você faz parte do Musicpro')
              : tr('Eleve sua experiência musical')}
          </Text>
          <Text style={[styles.heroSub, { color: isDark ? '#d4d4d8' : '#92400e' }]}>
            {tr(
              'Personalize cores, ícone, atividade em tempo real e desbloqueie limites ilimitados de superfãs e listas.'
            )}
          </Text>

          <TouchableOpacity
            onPress={handleTogglePro}
            activeOpacity={0.85}
            style={[
              styles.ctaBtn,
              {
                backgroundColor: isPro ? 'rgba(251, 191, 36, 0.18)' : '#fbbf24',
                borderColor: 'rgba(251, 191, 36, 0.6)',
              },
            ]}
          >
            <Crown
              size={16}
              color={isPro ? '#fbbf24' : '#18181b'}
              fill={isPro ? '#fbbf24' : '#18181b'}
            />
            <Text
              style={[
                styles.ctaBtnText,
                { color: isPro ? '#fde68a' : '#18181b' },
              ]}
            >
              {isPro ? tr('Gerenciar / Desativar Musicpro') : tr('Ativar Musicpro')}
            </Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* Benefícios de Limite Ilimitado */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.perkRow}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(251, 191, 36, 0.14)' }]}>
              <Sparkles size={17} color="#f59e0b" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                {tr('Superfã ilimitado')}
              </Text>
              <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                {tr('Torne-se superfã de mais de 3 artistas sem limites')}
              </Text>
            </View>
            {isPro ? (
              <Check size={17} color="#10b981" />
            ) : (
              <Lock size={15} color={colors.mutedForeground} />
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.perkRow}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <Layers size={17} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                {tr('Listas ilimitadas')}
              </Text>
              <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                {tr('Crie mais de 3 listas personalizadas de álbuns')}
              </Text>
            </View>
            {isPro ? (
              <Check size={17} color="#10b981" />
            ) : (
              <Lock size={15} color={colors.mutedForeground} />
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.perkRow}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(234, 179, 8, 0.16)' }]}>
              <Trophy size={17} color="#eab308" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.foreground }]}>
                {tr('Alertas de prêmios dos Superfãs')}
              </Text>
              <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                {tr('Receba todas as indicações e prêmios dos artistas que você é superfã')}
              </Text>
            </View>
            <Switch
              value={Boolean(settings.superfanAwardsNotif) && isPro}
              onValueChange={(val) => {
                if (!requireProGuard()) return;
                triggerHaptic(8);
                void updateSetting('superfanAwardsNotif', val);
              }}
              trackColor={{ false: colors.border, true: `${colors.primary}90` }}
              thumbColor={settings.superfanAwardsNotif && isPro ? colors.primary : '#f4f4f5'}
            />
          </View>
        </View>

        {/* 1. Escolher cor do app */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: isPro ? 1 : 0.72 },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(168, 85, 247, 0.14)' }]}>
              <Palette size={17} color="#a855f7" />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {tr('Cor do aplicativo')}
            </Text>
            {!isPro && <Lock size={14} color={colors.mutedForeground} />}
          </View>

          <View style={styles.colorGrid}>
            {(Object.keys(APP_ACCENT_COLORS) as AppAccentColorOption[]).map((key) => {
              const item = APP_ACCENT_COLORS[key];
              const swatch = isDark ? item.dark : item.light;
              const selected = accentColor === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => void handleSelectAccent(key)}
                  activeOpacity={0.8}
                  style={[
                    styles.colorChip,
                    {
                      backgroundColor: colors.secondary,
                      borderColor: selected ? swatch : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.colorDot, { backgroundColor: swatch }]}>
                    {selected && <Check size={12} color="#fff" strokeWidth={3} />}
                  </View>
                  <Text
                    style={[styles.colorLabel, { color: colors.foreground }]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 2. Controle de atividade */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: isPro ? 1 : 0.72 },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
              <Radio size={17} color="#10b981" />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {tr('Controle de atividade')}
            </Text>
            {!isPro && <Lock size={14} color={colors.mutedForeground} />}
          </View>

          <View style={styles.activityRow}>
            {ACTIVITY_OPTIONS.map((opt) => {
              const active = (settings.activityStatus || 'online') === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => void handleSelectActivity(opt.key)}
                  activeOpacity={0.8}
                  style={[
                    styles.activityPill,
                    {
                      backgroundColor: active ? `${opt.color}1F` : colors.secondary,
                      borderColor: active ? opt.color : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.statusDot, { backgroundColor: opt.color }]} />
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: active ? '800' : '600',
                      color: active ? opt.color : colors.foreground,
                    }}
                  >
                    {tr(opt.label)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 3. Mostrar música que está ouvindo */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: isPro ? 1 : 0.72 },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(14, 165, 233, 0.14)' }]}>
              <Headphones size={17} color="#0ea5e9" />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground, flex: 1 }]}>
              {tr('Ouvindo agora')}
            </Text>
            <Switch
              value={Boolean(settings.showNowPlaying) && isPro}
              onValueChange={(val) => void handleToggleNowPlaying(val)}
              trackColor={{ false: colors.border, true: `${colors.primary}90` }}
              thumbColor={settings.showNowPlaying && isPro ? colors.primary : '#f4f4f5'}
            />
          </View>

          <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
            {tr(
              'Detecta automaticamente apenas músicas tocando em apps de streaming (Spotify, YouTube Music, Apple Music, Deezer, etc.) — nunca áudios ou gravações locais.'
            )}
          </Text>

          {Boolean(settings.showNowPlaying && settings.nowPlayingTrack && isPro) && (
            <View
              style={[
                styles.nowPlayingPreview,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
            >
              <Headphones size={14} color={colors.primary} />
              <Text
                style={{ fontSize: 12.5, fontWeight: '700', color: colors.foreground, flex: 1 }}
                numberOfLines={1}
              >
                {settings.nowPlayingTrack}
                {settings.nowPlayingArtist ? ` • ${settings.nowPlayingArtist}` : ''}
              </Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => void handleDetectNowPlaying(false)}
            disabled={detectingTrack}
            activeOpacity={0.82}
            style={[
              styles.saveSmallBtn,
              {
                backgroundColor: colors.primary,
                opacity: detectingTrack ? 0.7 : 1,
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 8,
              },
            ]}
          >
            {detectingTrack ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Radio size={15} color="#ffffff" />
            )}
            <Text style={styles.saveSmallBtnText}>
              {tr('Detectar música agora')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 4. Escolher ícone do app */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: isPro ? 1 : 0.72 },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View style={[styles.iconBadge, { backgroundColor: 'rgba(244, 63, 94, 0.14)' }]}>
              <Smartphone size={17} color="#f43f5e" />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {tr('Ícone do aplicativo')}
            </Text>
            {!isPro && <Lock size={14} color={colors.mutedForeground} />}
          </View>

          <View style={styles.iconsRow}>
            {APP_ICON_OPTIONS.map((opt) => {
              const selected = (settings.appIconVariant || 'classic') === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => void handleSelectIcon(opt.key)}
                  activeOpacity={0.82}
                  style={[
                    styles.appIconOption,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? `${colors.primary}14` : colors.secondary,
                    },
                  ]}
                >
                  <LinearGradient
                    colors={opt.bg}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.appIconPreview}
                  >
                    <Crown size={20} color={opt.iconColor} fill={opt.iconColor} />
                  </LinearGradient>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: selected ? '800' : '600',
                      color: selected ? colors.primary : colors.foreground,
                    }}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
    gap: 14,
  },
  heroCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 18,
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fbbf24',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  proPillText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#18181b',
    letterSpacing: 0.8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  ctaBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  ctaBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  divider: {
    height: 1,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorChip: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  colorDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorLabel: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  activityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  activityPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  nowPlayingPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  saveSmallBtn: {
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveSmallBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  iconsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  appIconOption: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  appIconPreview: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
