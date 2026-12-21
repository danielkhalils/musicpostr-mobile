import React, { useEffect, useState } from 'react';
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
import { Image } from 'expo-image';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  ExternalLink,
  Headphones,
  Layers,
  Lock,
  Music,
  Palette,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
} from 'lucide-react-native';
import { PageHeader } from '@/components/PageHeader';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import { isProfileProActive } from '@/services/profile.service';
import { applyNativeAppIcon } from '@/services/appIcon.service';
import {
  fetchMusicproSubscriptionOffer,
  MUSICPRO_FALLBACK_PRICE,
  openPlayStoreSubscriptionManagement,
  restoreMusicproSubscription,
  subscribeMusicproMonthly,
} from '@/services/billing.service';
import {
  clearListeningStory,
  detectLocalNowPlaying,
  openNotificationAccessSettings,
  publishListeningStory,
} from '@/services/listeningStory.service';
import {
  APP_ACCENT_COLORS,
  type AppAccentColorOption,
  type AppIconVariantOption,
} from '@/services/settings.service';
import { safeGoBack } from '@/utils/navigation';

const APP_ICON_OPTIONS: {
  key: AppIconVariantOption;
  label: string;
  source: number;
}[] = [
  { key: 'classic', label: 'Clássico', source: require('../../assets/icon.png') },
  { key: 'gold', label: 'Dourado', source: require('../../assets/app-icons/icon-gold.png') },
  { key: 'neon', label: 'Neon', source: require('../../assets/app-icons/icon-neon.png') },
  { key: 'minimal', label: 'Minimal', source: require('../../assets/app-icons/icon-minimal.png') },
  { key: 'retro', label: 'Retrô', source: require('../../assets/app-icons/icon-retro.png') },
  { key: 'urban', label: 'Urbano', source: require('../../assets/app-icons/icon-urban.png') },
  { key: 'space', label: 'Espacial', source: require('../../assets/app-icons/icon-space.png') },
  { key: 'jukebox', label: 'Jukebox', source: require('../../assets/app-icons/icon-jukebox.png') },
  { key: 'cd', label: 'CD', source: require('../../assets/app-icons/icon-cd.png') },
  { key: 'vinyl', label: 'Vinil', source: require('../../assets/app-icons/icon-vinyl.png') },
  { key: 'pride', label: 'LGBT+', source: require('../../assets/app-icons/icon-pride.png') },
  { key: 'christmas', label: 'Natal', source: require('../../assets/app-icons/icon-christmas.png') },
  { key: 'halloween', label: 'Halloween', source: require('../../assets/app-icons/icon-halloween.png') },
  { key: 'grammy', label: 'Grammy', source: require('../../assets/app-icons/icon-grammy.png') },
  { key: 'vma', label: 'VMA', source: require('../../assets/app-icons/icon-vma.png') },
  { key: 'billboard', label: 'Billboard', source: require('../../assets/app-icons/icon-billboard.png') },
  { key: 'ama', label: 'AMAs', source: require('../../assets/app-icons/icon-ama.png') },
  { key: 'bet', label: 'BET', source: require('../../assets/app-icons/icon-bet.png') },
  { key: 'mama', label: 'MAMA', source: require('../../assets/app-icons/icon-mama.png') },
  { key: 'melon', label: 'Melon', source: require('../../assets/app-icons/icon-melon.png') },
];

export default function MusicproScreen() {
  const { colors, isDark, accentColor, setAccentColor } = useAppTheme();
  const { user, profile, refreshProfile } = useAuth();
  const { settings, updateSetting, tr, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();

  const isPro = Boolean(settings.isPro || isProfileProActive(profile));
  const [detectingTrack, setDetectingTrack] = useState(false);
  const [applyingIconKey, setApplyingIconKey] = useState<AppIconVariantOption | null>(null);
  const [showMusicStoryGuide, setShowMusicStoryGuide] = useState(false);
  const [monthlyPriceLabel, setMonthlyPriceLabel] = useState(MUSICPRO_FALLBACK_PRICE);
  const [subscribing, setSubscribing] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMusicproSubscriptionOffer().then((offer) => {
      if (alive && offer.formattedPrice) {
        setMonthlyPriceLabel(offer.formattedPrice);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleSubscribePro = async () => {
    if (!user?.id || subscribing) return;
    triggerHaptic(20);
    setSubscribing(true);
    try {
      const res = await subscribeMusicproMonthly(user.id);
      if (res.canceled) return;
      if (res.success) {
        await updateSetting('isPro', true);
        await refreshProfile();
        showDynamicToast({
          title: tr('Bem-vindo ao Musicpro!'),
          subtitle: tr('Sua assinatura mensal na Google Play está ativa.'),
          type: 'premium',
        });
      } else if (res.pending) {
        showDynamicToast({
          title: tr('Pagamento pendente'),
          subtitle: res.error || tr('Aguardando confirmação da Google Play Store.'),
          type: 'info',
          durationMs: 4200,
        });
      } else {
        showDynamicToast({
          title: tr('Não foi possível assinar'),
          subtitle: res.error || tr('Tente novamente pela Google Play Store.'),
          type: 'error',
          durationMs: 4200,
        });
      }
    } finally {
      setSubscribing(false);
    }
  };

  const handleRestoreSubscription = async () => {
    if (!user?.id || restoring) return;
    triggerHaptic(10);
    setRestoring(true);
    try {
      const res = await restoreMusicproSubscription(user.id);
      if (!res.supported) {
        showDynamicToast({
          title: tr('Restauração indisponível aqui'),
          subtitle: tr('Instale o aplicativo pela Google Play Store para sincronizar assinaturas.'),
          type: 'info',
          durationMs: 3600,
        });
        return;
      }
      if (res.error) {
        showDynamicToast({
          title: tr('Erro ao verificar assinatura'),
          subtitle: res.error,
          type: 'error',
        });
        return;
      }
      await updateSetting('isPro', res.active);
      await refreshProfile();
      if (!res.active) {
        setAccentColor('purple');
        await updateSetting('appAccentColor', 'purple');
        await updateSetting('appIconVariant', 'classic');
        await applyNativeAppIcon('classic');
      }
      showDynamicToast({
        title: res.active
          ? tr('Assinatura Musicpro restaurada!')
          : tr('Nenhuma assinatura ativa encontrada'),
        subtitle: res.active
          ? tr('Todos os recursos exclusivos estão liberados.')
          : tr('Verifique a conta conectada na Google Play Store.'),
        type: res.active ? 'premium' : 'info',
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleManageSubscription = async () => {
    triggerHaptic(10);
    await openPlayStoreSubscriptionManagement();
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

  const handleSelectIcon = async (key: AppIconVariantOption) => {
    if (!requireProGuard() || applyingIconKey) return;
    triggerHaptic(10);
    const optionLabel = APP_ICON_OPTIONS.find((i) => i.key === key)?.label || key;
    setApplyingIconKey(key);
    try {
      const res = await applyNativeAppIcon(key);
      if (res.error) {
        showDynamicToast({
          title: tr('Erro ao alterar ícone'),
          subtitle: res.error,
          type: 'error',
        });
        return;
      }
      await updateSetting('appIconVariant', key);
      showDynamicToast({
        title: res.appliedNatively ? tr('Ícone do app atualizado') : tr('Ícone do app selecionado'),
        subtitle: res.appliedNatively
          ? `${optionLabel} • ${tr('A tela inicial será atualizada em instantes')}`
          : `${optionLabel} • ${tr('Disponível na tela inicial em builds nativos')}`,
        type: 'premium',
      });
    } finally {
      setApplyingIconKey(null);
    }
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
            albumCover: res.artworkUrl,
            durationSec: res.durationSec,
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
              'Personalize cores, 20 ícones exclusivos, Music Story 24h em tempo real e desbloqueie limites ilimitados de superfãs e listas.'
            )}
          </Text>

          <View style={styles.priceRow}>
            <Text style={[styles.priceValue, { color: isDark ? '#fde68a' : '#78350f' }]}>
              {monthlyPriceLabel}
            </Text>
            <Text style={[styles.pricePeriod, { color: isDark ? '#d4d4d8' : '#92400e' }]}>
              /{tr('mês')} • {tr('Google Play')}
            </Text>
          </View>

          {isPro ? (
            <TouchableOpacity
              onPress={() => void handleManageSubscription()}
              activeOpacity={0.85}
              style={[
                styles.ctaBtn,
                {
                  backgroundColor: 'rgba(251, 191, 36, 0.18)',
                  borderColor: 'rgba(251, 191, 36, 0.6)',
                },
              ]}
            >
              <ExternalLink size={15} color="#fbbf24" />
              <Text style={[styles.ctaBtnText, { color: isDark ? '#fde68a' : '#78350f' }]}>
                {tr('Gerenciar assinatura na Google Play')}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => void handleSubscribePro()}
              disabled={subscribing}
              activeOpacity={0.85}
              style={[
                styles.ctaBtn,
                {
                  backgroundColor: '#fbbf24',
                  borderColor: 'rgba(251, 191, 36, 0.8)',
                  opacity: subscribing ? 0.72 : 1,
                },
              ]}
            >
              {subscribing ? (
                <ActivityIndicator size="small" color="#18181b" />
              ) : (
                <Crown size={16} color="#18181b" fill="#18181b" />
              )}
              <Text style={[styles.ctaBtnText, { color: '#18181b' }]}>
                {subscribing
                  ? tr('Abrindo Google Play...')
                  : `${tr('Assinar Musicpro')} • ${monthlyPriceLabel}/${tr('mês')}`}
              </Text>
            </TouchableOpacity>
          )}

          <View style={styles.billingFooterRow}>
            <Text style={[styles.billingNote, { color: isDark ? '#a1a1aa' : '#92400e' }]}>
              {tr('Renovação mensal automática. Cancele quando quiser pela Google Play.')}
            </Text>
            <TouchableOpacity
              onPress={() => void handleRestoreSubscription()}
              disabled={restoring}
              activeOpacity={0.75}
              style={styles.restoreBtn}
            >
              {restoring ? (
                <ActivityIndicator size="small" color={isDark ? '#fde68a' : '#78350f'} />
              ) : (
                <RefreshCw size={12} color={isDark ? '#fde68a' : '#78350f'} />
              )}
              <Text style={[styles.restoreBtnText, { color: isDark ? '#fde68a' : '#78350f' }]}>
                {isPro ? tr('Atualizar status') : tr('Restaurar assinatura')}
              </Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Benefícios de Limite Ilimitado */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.perkRow}>
            <LinearGradient
              colors={['#f59e0b', '#f97316']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBadge}
            >
              <Sparkles size={16} color="#ffffff" />
            </LinearGradient>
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
            <LinearGradient
              colors={['#10b981', '#06b6d4']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBadge}
            >
              <Layers size={16} color="#ffffff" />
            </LinearGradient>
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
            <LinearGradient
              colors={['#eab308', '#f59e0b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBadge}
            >
              <Trophy size={16} color="#ffffff" />
            </LinearGradient>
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
            <LinearGradient
              colors={['#a855f7', '#6366f1']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBadge}
            >
              <Palette size={16} color="#ffffff" />
            </LinearGradient>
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

        {/* 2. Music Story (detecção automática em tempo real) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border, opacity: isPro ? 1 : 0.72 },
          ]}
        >
          <View style={styles.sectionHeader}>
            <LinearGradient
              colors={['#8b5cf6', '#ec4899']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBadge}
            >
              <Headphones size={16} color="#ffffff" />
            </LinearGradient>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                {tr('Music Story')}
              </Text>
              {Boolean(settings.showNowPlaying && isPro) && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: 'rgba(16, 185, 129, 0.16)',
                  }}
                >
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: '#10b981',
                    }}
                  />
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#10b981' }}>
                    {tr('Ao vivo')}
                  </Text>
                </View>
              )}
            </View>
            <Switch
              value={Boolean(settings.showNowPlaying) && isPro}
              onValueChange={(val) => void handleToggleNowPlaying(val)}
              trackColor={{ false: colors.border, true: `${colors.primary}90` }}
              thumbColor={settings.showNowPlaying && isPro ? colors.primary : '#f4f4f5'}
            />
          </View>

          <Text style={[styles.rowSub, { color: colors.mutedForeground, lineHeight: 19 }]}>
            {tr(
              'Compartilhe em tempo real o que você está ouvindo na tela inicial e no seu perfil. Sempre que você trocar de música no seu streaming, o Music Story atualiza sozinho.'
            )}
          </Text>

          {/* Preview ao vivo da faixa detectada */}
          {Boolean(settings.showNowPlaying && settings.nowPlayingTrack && isPro) && (
            <LinearGradient
              colors={
                isDark
                  ? ['rgba(139, 92, 246, 0.16)', 'rgba(236, 72, 153, 0.10)']
                  : ['rgba(124, 58, 237, 0.10)', 'rgba(236, 72, 153, 0.06)']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.nowPlayingPreview,
                { borderColor: `${colors.primary}45` },
              ]}
            >
              <Music size={15} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text
                  style={{ fontSize: 10.5, fontWeight: '700', color: colors.primary }}
                  numberOfLines={1}
                >
                  {tr('Tocando agora no seu Music Story')}
                </Text>
                <Text
                  style={{ fontSize: 13, fontWeight: '800', color: colors.foreground }}
                  numberOfLines={1}
                >
                  {settings.nowPlayingTrack}
                  {settings.nowPlayingArtist ? ` • ${settings.nowPlayingArtist}` : ''}
                </Text>
              </View>
            </LinearGradient>
          )}

          {/* Guia interativo expansível: Como ativar e como funciona */}
          <TouchableOpacity
            onPress={() => {
              triggerHaptic(6);
              setShowMusicStoryGuide((prev) => !prev);
            }}
            activeOpacity={0.8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: colors.secondary,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Sparkles size={14} color={colors.primary} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.foreground }}>
                {tr('Como ativar e como funciona')}
              </Text>
            </View>
            {showMusicStoryGuide ? (
              <ChevronUp size={16} color={colors.mutedForeground} />
            ) : (
              <ChevronDown size={16} color={colors.mutedForeground} />
            )}
          </TouchableOpacity>

          {showMusicStoryGuide && (
            <View
              style={{
                gap: 10,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.secondary,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              {[
                {
                  step: '1',
                  title: tr('Ative a chave do Music Story'),
                  desc: tr(
                    'Ligue o botão no topo deste card para habilitar a detecção automática em tempo real.'
                  ),
                },
                {
                  step: '2',
                  title: tr('Autorize o Acesso às Notificações'),
                  desc: tr(
                    'No Android, permita o Musicpostr ler apenas players de streaming (Spotify, YouTube Music, Apple Music, Deezer, Tidal, etc.) — nunca áudios pessoais ou gravações.'
                  ),
                },
                {
                  step: '3',
                  title: tr('Dê play e deixe com a gente'),
                  desc: tr(
                    'Cada faixa tocada aparece e atualiza sozinha no seu Music Story e no perfil. Se seu perfil for privado, apenas seus amigos podem ver.'
                  ),
                },
              ].map((item) => (
                <View key={item.step} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: `${colors.primary}22`,
                      marginTop: 1,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.primary }}>
                      {item.step}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.foreground }}>
                      {item.title}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: colors.mutedForeground, lineHeight: 16 }}>
                      {item.desc}
                    </Text>
                  </View>
                </View>
              ))}

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingTop: 6,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                }}
              >
                <ShieldCheck size={13} color="#10b981" />
                <Text style={{ fontSize: 11, color: colors.mutedForeground, flex: 1 }}>
                  {tr('Privacidade garantida: áudios locais e mensagens são sempre ignorados.')}
                </Text>
              </View>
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
              {tr('Sincronizar música agora')}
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
            <LinearGradient
              colors={['#f43f5e', '#fb923c']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBadge}
            >
              <Smartphone size={16} color="#ffffff" />
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                {tr('Ícone do aplicativo')}
              </Text>
              <Text style={[styles.rowSub, { color: colors.mutedForeground }]}>
                {tr('Personalize o ícone do Musicpostr na tela inicial do aparelho')}
              </Text>
            </View>
            {!isPro && <Lock size={14} color={colors.mutedForeground} />}
          </View>

          <View style={styles.iconsGrid}>
            {APP_ICON_OPTIONS.map((opt) => {
              const selected = (settings.appIconVariant || 'classic') === opt.key;
              const isApplying = applyingIconKey === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => void handleSelectIcon(opt.key)}
                  disabled={Boolean(applyingIconKey)}
                  activeOpacity={0.82}
                  style={[
                    styles.appIconOption,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? `${colors.primary}16` : colors.secondary,
                    },
                  ]}
                >
                  <View style={styles.appIconPreviewWrap}>
                    <Image
                      source={opt.source}
                      style={styles.appIconPreview}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                    {isApplying ? (
                      <View style={styles.appIconOverlay}>
                        <ActivityIndicator size="small" color="#ffffff" />
                      </View>
                    ) : selected ? (
                      <View style={[styles.appIconCheckBadge, { backgroundColor: colors.primary }]}>
                        <Check size={10} color="#ffffff" strokeWidth={3} />
                      </View>
                    ) : null}
                  </View>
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
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 2,
  },
  priceValue: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  pricePeriod: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  billingFooterRow: {
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  billingNote: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  restoreBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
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
  iconsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    columnGap: '2%',
    rowGap: 10,
  },
  appIconOption: {
    width: '23.5%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  appIconPreviewWrap: {
    position: 'relative',
    width: 50,
    height: 50,
  },
  appIconPreview: {
    width: 50,
    height: 50,
    borderRadius: 13,
  },
  appIconOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appIconCheckBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
});
