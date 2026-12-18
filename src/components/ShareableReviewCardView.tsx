import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import {
  ArrowRight,
  Check,
  Download,
  Heart,
  Share2,
  Smartphone,
  Sparkles,
  Square,
  Star,
  UserCheck,
} from 'lucide-react-native';
import { ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { formatRating } from '../utils/rating';
import { CoverImage } from './CoverImage';
import { FavoriteTrackBadge } from './FavoriteTrackBadge';
import { SocialIcon } from './SocialIcon';

const MUSICPOSTR_LOGO = require('../../assets/icon_transparent_96x96.png');

export interface ShareableReviewCardProps {
  albumTitle: string;
  artistName: string;
  albumCover?: string;
  rating: number;
  comment?: string;
  favoriteTrack?: string;
  username: string;
  userName?: string;
  userAvatar?: string;
  activityType?: 'review' | 'favorite' | 'follow_idol' | 'superfan' | 'list';
}

type ExportAction = 'stories' | 'save' | 'other' | null;
type ShareCardFormat = 'story' | 'post';

interface CardBackgroundTheme {
  id: string;
  label: string;
  isBlur?: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  divider: string;
  quoteColor: string;
  starEmptyColor: string;
}

const CARD_THEMES: CardBackgroundTheme[] = [
  {
    id: 'obsidian',
    label: 'Grafite',
    bg: '#111118',
    surface: 'rgba(255, 255, 255, 0.06)',
    border: 'rgba(255, 255, 255, 0.12)',
    text: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.68)',
    divider: 'rgba(255, 255, 255, 0.12)',
    quoteColor: '#c084fc',
    starEmptyColor: 'rgba(255, 255, 255, 0.28)',
  },
  {
    id: 'blur',
    label: 'Blur',
    isBlur: true,
    bg: '#0c0c12',
    surface: 'rgba(12, 12, 18, 0.56)',
    border: 'rgba(255, 255, 255, 0.18)',
    text: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.78)',
    divider: 'rgba(255, 255, 255, 0.16)',
    quoteColor: '#c084fc',
    starEmptyColor: 'rgba(255, 255, 255, 0.34)',
  },
  {
    id: 'purple',
    label: 'Roxo',
    bg: '#4c1d95',
    surface: 'rgba(15, 10, 32, 0.36)',
    border: 'rgba(255, 255, 255, 0.18)',
    text: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.76)',
    divider: 'rgba(255, 255, 255, 0.16)',
    quoteColor: '#e9d5ff',
    starEmptyColor: 'rgba(255, 255, 255, 0.30)',
  },
  {
    id: 'navy',
    label: 'Azul',
    bg: '#172554',
    surface: 'rgba(9, 14, 34, 0.40)',
    border: 'rgba(255, 255, 255, 0.16)',
    text: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.74)',
    divider: 'rgba(255, 255, 255, 0.15)',
    quoteColor: '#93c5fd',
    starEmptyColor: 'rgba(255, 255, 255, 0.30)',
  },
  {
    id: 'emerald',
    label: 'Verde',
    bg: '#064e3b',
    surface: 'rgba(4, 28, 22, 0.40)',
    border: 'rgba(255, 255, 255, 0.16)',
    text: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.74)',
    divider: 'rgba(255, 255, 255, 0.15)',
    quoteColor: '#6ee7b7',
    starEmptyColor: 'rgba(255, 255, 255, 0.30)',
  },
  {
    id: 'crimson',
    label: 'Vinho',
    bg: '#6b1427',
    surface: 'rgba(32, 6, 12, 0.40)',
    border: 'rgba(255, 255, 255, 0.16)',
    text: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.74)',
    divider: 'rgba(255, 255, 255, 0.15)',
    quoteColor: '#fda4af',
    starEmptyColor: 'rgba(255, 255, 255, 0.30)',
  },
  {
    id: 'paper',
    label: 'Claro',
    bg: '#f4f4f5',
    surface: '#ffffff',
    border: 'rgba(24, 24, 27, 0.11)',
    text: '#18181b',
    muted: '#52525b',
    divider: 'rgba(24, 24, 27, 0.11)',
    quoteColor: '#7c3aed',
    starEmptyColor: 'rgba(24, 24, 27, 0.22)',
  },
];

function getScoreColor(rating: number) {
  if (rating >= 8.5) return '#10b981';
  if (rating >= 7.0) return '#84cc16';
  if (rating >= 5.0) return '#eab308';
  if (rating >= 3.0) return '#f97316';
  return '#ef4444';
}

function ScoreGaugeRing({
  rating,
  color,
  size = 46,
  strokeWidth = 4.5,
  trackColor = 'rgba(17, 24, 39, 0.10)',
}: {
  rating: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
}) {
  const clamped = Math.min(10, Math.max(0, rating));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped / 10);

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <View
        style={[
          StyleSheet.absoluteFill,
          { alignItems: 'center', justifyContent: 'center' },
        ]}
        pointerEvents="none"
      >
        <Text
          style={{
            fontSize: size >= 46 ? 12.5 : 11,
            fontWeight: '900',
            color,
            letterSpacing: -0.4,
          }}
        >
          {formatRating(rating)}
        </Text>
      </View>
    </View>
  );
}

export function ShareableReviewCard({
  albumTitle,
  artistName,
  albumCover,
  rating,
  comment,
  favoriteTrack,
  username,
  userAvatar,
  activityType = 'review',
}: ShareableReviewCardProps) {
  const { colors } = useAppTheme();
  const { tr } = useSettings();
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [exportingAction, setExportingAction] = useState<ExportAction>(null);
  const [savedToGallery, setSavedToGallery] = useState(false);
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [selectedThemeId, setSelectedThemeId] = useState<string>('blur');

  const cardTheme =
    CARD_THEMES.find((t) => t.id === selectedThemeId) || CARD_THEMES[0];

  const formattedRating = formatRating(rating);
  const isReview = activityType === 'review' && rating > 0;
  const isFavorite = activityType === 'favorite';
  const isSuperfan = activityType === 'superfan';
  const isIdol = activityType === 'follow_idol' || isSuperfan;
  const scoreColor = getScoreColor(rating);
  const isStory = format === 'story';
  const cleanComment = comment?.trim() || '';
  const cleanFavoriteTrack = favoriteTrack?.trim() || '';
  const isPaperTheme = cardTheme.id === 'paper';
  const stickerBg = isPaperTheme ? '#ffffff' : 'rgba(244, 246, 250, 0.93)';
  const stickerBorder = isPaperTheme
    ? 'rgba(17, 24, 39, 0.14)'
    : 'rgba(17, 24, 39, 0.12)';

  const handleExportCard = async (action: Exclude<ExportAction, null>) => {
    if (!cardRef.current || exportingAction) return;
    setExportingAction(action);

    try {
      const exportWidth = 1080;
      const exportHeight = isStory ? 1920 : 1350;

      if (action === 'save') {
        if (Platform.OS === 'web') {
          const dataUri = await captureRef(cardRef as any, {
            format: 'png',
            quality: 1,
            width: exportWidth,
            height: exportHeight,
            result: 'data-uri',
          });
          if (typeof document !== 'undefined') {
            const link = document.createElement('a');
            link.href = dataUri;
            link.download = `musicpostr-${isStory ? 'story' : 'post'}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
          setSavedToGallery(true);
          setTimeout(() => setSavedToGallery(false), 2500);
          showDynamicToast({
            title: tr('Imagem salva!'),
            subtitle: tr('O card em HD foi salvo com sucesso.'),
            type: 'success',
            imageUri: albumCover || undefined,
          });
          return;
        }

        const permission = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
        if (!permission.granted) {
          showDynamicToast({
            title: tr('Permissão necessária'),
            subtitle: tr('Permita o acesso à galeria para salvar a imagem.'),
            type: 'warning',
          });
          return;
        }

        const uri = await captureRef(cardRef as any, {
          format: 'png',
          quality: 1,
          width: exportWidth,
          height: exportHeight,
          result: 'tmpfile',
        });

        await MediaLibrary.Asset.create(uri);
        setSavedToGallery(true);
        setTimeout(() => setSavedToGallery(false), 2500);
        showDynamicToast({
          title: tr('Imagem salva!'),
          subtitle: tr('O card em HD foi salvo na sua galeria.'),
          type: 'success',
          imageUri: albumCover || undefined,
        });
        return;
      }

      const uri = await captureRef(cardRef as any, {
        format: 'png',
        quality: 1,
        width: exportWidth,
        height: exportHeight,
        result: 'tmpfile',
      });

      const canShareFile = await Sharing.isAvailableAsync();
      if (canShareFile) {
        const dialogTitle =
          action === 'stories'
            ? 'Compartilhar nos Stories'
            : 'Compartilhar card do Musicpostr';

        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle,
        });
      } else {
        await Share.share({
          message: isReview
            ? `Avaliei "${albumTitle}" (${artistName}) com nota ${formattedRating}/10 no Musicpostr!`
            : `Confira "${albumTitle}" no Musicpostr!`,
        });
      }
    } catch (err) {
      console.warn('[ShareableReviewCard] Erro ao gerar/compartilhar imagem:', err);
      Alert.alert(
        action === 'save'
          ? tr('Não foi possível salvar na galeria')
          : tr('Não foi possível gerar a imagem'),
        tr('Tente novamente em instantes.')
      );
    } finally {
      setExportingAction(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Seletor de Formato: Story (9:16) vs Publicação (4:5) */}
      <View
        style={[
          styles.formatSwitchRow,
          { backgroundColor: colors.secondary, borderColor: colors.border },
        ]}
      >
        <TouchableOpacity
          onPress={() => setFormat('story')}
          activeOpacity={0.85}
          style={[
            styles.formatSwitchBtn,
            isStory && { backgroundColor: colors.primary },
          ]}
        >
          <Smartphone size={14} color={isStory ? '#ffffff' : colors.mutedForeground} />
          <Text
            style={[
              styles.formatSwitchText,
              { color: isStory ? '#ffffff' : colors.mutedForeground },
            ]}
          >
            {tr('Story (9:16)')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setFormat('post')}
          activeOpacity={0.85}
          style={[
            styles.formatSwitchBtn,
            !isStory && { backgroundColor: colors.primary },
          ]}
        >
          <Square size={13} color={!isStory ? '#ffffff' : colors.mutedForeground} />
          <Text
            style={[
              styles.formatSwitchText,
              { color: !isStory ? '#ffffff' : colors.mutedForeground },
            ]}
          >
            {tr('Publicação (4:5)')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Seletor de Fundo: Cores Estáticas + Blur */}
      <View style={styles.colorSwatchesRow}>
        {CARD_THEMES.map((themeItem) => {
          const isSelected = themeItem.id === cardTheme.id;
          return (
            <TouchableOpacity
              key={themeItem.id}
              onPress={() => setSelectedThemeId(themeItem.id)}
              activeOpacity={0.85}
              accessibilityLabel={`Fundo ${themeItem.label}`}
              style={[
                styles.colorSwatchRing,
                {
                  borderColor: isSelected ? colors.primary : 'transparent',
                },
              ]}
            >
              {themeItem.isBlur ? (
                <View style={styles.blurSwatchDot}>
                  {Boolean(albumCover) && (
                    <Image
                      source={{ uri: albumCover }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      blurRadius={12}
                    />
                  )}
                  <View style={styles.blurSwatchOverlay}>
                    <Sparkles size={11} color="#ffffff" />
                  </View>
                </View>
              ) : (
                <View
                  style={[
                    styles.colorSwatchDot,
                    {
                      backgroundColor: themeItem.bg,
                      borderColor:
                        themeItem.id === 'paper'
                          ? 'rgba(0,0,0,0.22)'
                          : 'rgba(255,255,255,0.25)',
                    },
                  ]}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Wrapper de preview com recorte visual arredondado (fora da captura PNG) */}
      <View style={styles.previewFrame}>
        {/* Área capturada em PNG: cor estática ou blur completo */}
        <View
          ref={cardRef}
          collapsable={false}
          renderToHardwareTextureAndroid
          style={[
            styles.captureCanvas,
            isStory ? styles.captureCanvasStory : styles.captureCanvasPost,
            { backgroundColor: cardTheme.bg },
          ]}
        >
          {/* Fundo Blur (quando selecionado) */}
          {cardTheme.isBlur && Boolean(albumCover) && (
            <>
              <Image
                source={{ uri: albumCover }}
                style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.12 }] }]}
                contentFit="cover"
                blurRadius={10}
              />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: 'rgba(8, 8, 14, 0.24)' },
                ]}
              />
            </>
          )}

          <View
            style={[
              styles.canvasInner,
              isStory ? styles.canvasInnerStory : styles.canvasInnerPost,
            ]}
          >
            {/* 1. Topo: Selo de destaque do app (sempre legível em qualquer fundo) */}
            <View style={styles.topBrandWrap}>
              <View style={styles.topBrandPill}>
                <Image
                  source={MUSICPOSTR_LOGO}
                  style={styles.watermarkLogo}
                  contentFit="contain"
                />
                <Text style={styles.brand}>MUSICPOSTR</Text>
              </View>
            </View>

            {/* 2. Centro: Card Flutuante Estilo Sticker */}
            <View style={styles.stickerOuterWrap}>
              <View
                style={[
                  styles.stickerCard,
                  {
                    backgroundColor: stickerBg,
                    borderColor: stickerBorder,
                  },
                ]}
              >
                {/* Cabeçalho do Sticker: Avatar com anel + @usuário */}
                <View style={styles.stickerHeaderRow}>
                  <View style={styles.stickerUserRow}>
                    <LinearGradient
                      colors={['#833ab4', '#fd1d1d', '#fcb045']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.stickerAvatarRing}
                    >
                      <View style={styles.stickerAvatarInner}>
                        <CoverImage
                          uri={userAvatar}
                          style={styles.stickerAvatar}
                          fallbackType="artist"
                          quality="high"
                        />
                      </View>
                    </LinearGradient>
                    <View style={styles.stickerHandleRow}>
                      <Text style={styles.stickerUsername} numberOfLines={1}>
                        @{username}
                      </Text>
                      <Text style={styles.stickerTimeLabel}>{tr('agora')}</Text>
                    </View>
                  </View>
                </View>

                {/* Linha Principal: Capa + Título/Artista/Faixa + Anel de Nota */}
                <View style={styles.stickerMainRow}>
                  <View
                    style={[
                      styles.stickerCoverWrap,
                      isIdol && styles.coverIdolWrap,
                    ]}
                  >
                    <CoverImage
                      uri={albumCover}
                      artistName={isIdol ? albumTitle : undefined}
                      albumTitle={!isIdol ? albumTitle : undefined}
                      albumArtist={!isIdol ? artistName : undefined}
                      style={styles.coverFull}
                      fallbackType={isIdol ? 'artist' : 'album'}
                      quality="high"
                    />
                  </View>

                  <View style={styles.stickerInfoCol}>
                    <Text style={styles.stickerTitle}>
                      {albumTitle}
                    </Text>
                    <Text style={styles.stickerSubtitle}>
                      {isIdol ? 'Artista' : `${artistName} · Álbum`}
                    </Text>

                    {Boolean(cleanFavoriteTrack) && !isIdol && (
                      <FavoriteTrackBadge
                        trackName={cleanFavoriteTrack}
                        size="xs"
                        backgroundColor="rgba(124, 58, 237, 0.10)"
                        borderColor="rgba(124, 58, 237, 0.24)"
                        iconColor="#7c3aed"
                        heartColor="#f43f5e"
                        textColor="#111827"
                        style={styles.stickerFavTrack}
                      />
                    )}
                  </View>

                  {isReview ? (
                    <ScoreGaugeRing
                      rating={rating}
                      color={scoreColor}
                      size={30}
                      strokeWidth={3.2}
                    />
                  ) : isFavorite ? (
                    <View
                      style={[
                        styles.stickerActivityCircle,
                        {
                          borderColor: '#f43f5e',
                          backgroundColor: 'rgba(244, 63, 94, 0.10)',
                        },
                      ]}
                    >
                      <Heart size={18} color="#f43f5e" fill="#f43f5e" />
                    </View>
                  ) : isSuperfan ? (
                    <View
                      style={[
                        styles.stickerActivityCircle,
                        {
                          borderColor: '#f59e0b',
                          backgroundColor: 'rgba(245, 158, 11, 0.12)',
                        },
                      ]}
                    >
                      <Star size={18} color="#f59e0b" fill="#f59e0b" />
                    </View>
                  ) : isIdol ? (
                    <View
                      style={[
                        styles.stickerActivityCircle,
                        {
                          borderColor: '#a855f7',
                          backgroundColor: 'rgba(168, 85, 247, 0.12)',
                        },
                      ]}
                    >
                      <UserCheck size={18} color="#a855f7" />
                    </View>
                  ) : null}
                </View>

                {/* Comentário do Usuário em itálico com aspas */}
                {Boolean(cleanComment) && (
                  <Text
                    style={styles.stickerCommentText}
                    numberOfLines={isStory ? 4 : 3}
                  >
                    &ldquo;{cleanComment}&rdquo;
                  </Text>
                )}
              </View>
            </View>

            {/* 3. Rodapé: domínio do app */}
            <View style={styles.footerRow}>
              <Text style={[styles.footerTag, { color: cardTheme.muted }]}>
                musicpostr.app
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Botões no padrão do modal de compartilhamento do álbum */}
      <View style={{ gap: 10 }}>
        {/* 1. Compartilhar nos Stories (gradiente colorido Instagram) */}
        <TouchableOpacity
          style={[
            styles.instagramStoryBtn,
            { opacity: exportingAction && exportingAction !== 'stories' ? 0.65 : 1 },
          ]}
          onPress={() => handleExportCard('stories')}
          disabled={Boolean(exportingAction)}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={['#833ab4', '#fd1d1d', '#fcb045']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.instagramStoryGradient}
          >
            <SocialIcon name="instagram" size={20} color="#fff" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.instagramStoryTitle}>
                {exportingAction === 'stories'
                  ? tr('Gerando card...')
                  : tr('Compartilhar nos Stories')}
              </Text>
              <Text style={styles.instagramStorySubtitle}>
                Instagram Stories ({isStory ? '9:16' : '4:5'})
              </Text>
            </View>
            {exportingAction === 'stories' ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <ArrowRight size={16} color="#fff" />
            )}
          </LinearGradient>
        </TouchableOpacity>

        {/* 2. Salvar como imagem */}
        <TouchableOpacity
          style={[
            styles.secondaryShareBtn,
            {
              backgroundColor: colors.secondary,
              borderColor: colors.border,
              opacity: exportingAction && exportingAction !== 'save' ? 0.65 : 1,
            },
          ]}
          onPress={() => handleExportCard('save')}
          disabled={Boolean(exportingAction)}
          activeOpacity={0.85}
        >
          <View
            style={[
              styles.secondaryShareIconBox,
              {
                backgroundColor: savedToGallery
                  ? 'rgba(16, 185, 129, 0.18)'
                  : `${colors.primary}20`,
              },
            ]}
          >
            {savedToGallery ? (
              <Check size={18} color="#10b981" />
            ) : (
              <Download size={18} color={colors.primary} />
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.secondaryShareTitle, { color: colors.foreground }]}>
              {exportingAction === 'save'
                ? tr('Salvando na galeria...')
                : savedToGallery
                  ? tr('Salvo na galeria!')
                  : tr('Salvar como imagem')}
            </Text>
            <Text style={[styles.secondaryShareSubtitle, { color: colors.mutedForeground }]}>
              PNG ({isStory ? tr('Story 9:16') : tr('Publicação 4:5')})
            </Text>
          </View>
          {exportingAction === 'save' ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <ArrowRight size={16} color={colors.mutedForeground} />
          )}
        </TouchableOpacity>

        {/* 3. Compartilhar em outros aplicativos */}
        <TouchableOpacity
          style={[
            styles.secondaryShareBtn,
            {
              backgroundColor: colors.secondary,
              borderColor: colors.border,
              opacity: exportingAction && exportingAction !== 'other' ? 0.65 : 1,
            },
          ]}
          onPress={() => handleExportCard('other')}
          disabled={Boolean(exportingAction)}
          activeOpacity={0.85}
        >
          <View
            style={[
              styles.secondaryShareIconBox,
              { backgroundColor: `${colors.primary}20` },
            ]}
          >
            <Share2 size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.secondaryShareTitle, { color: colors.foreground }]}>
              {exportingAction === 'other'
                ? tr('Gerando card...')
                : tr('Outros Aplicativos')}
            </Text>
            <Text style={[styles.secondaryShareSubtitle, { color: colors.mutedForeground }]}>
              {tr('WhatsApp, X, Telegram e mais')}
            </Text>
          </View>
          {exportingAction === 'other' ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <ArrowRight size={16} color={colors.mutedForeground} />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formatSwitchRow: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  formatSwitchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  formatSwitchText: {
    fontSize: 12,
    fontWeight: '800',
  },
  colorSwatchesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  colorSwatchRing: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
  },
  colorSwatchDot: {
    width: 22,
    height: 22,
    borderRadius: 999,
    borderWidth: 1,
  },
  blurSwatchDot: {
    width: 22,
    height: 22,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: '#27272a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blurSwatchOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 10, 18, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewFrame: {
    alignSelf: 'center',
    borderRadius: 18,
    overflow: 'hidden',
  },
  captureCanvas: {
    overflow: 'hidden',
  },
  captureCanvasStory: {
    width: 210,
    aspectRatio: 9 / 16,
  },
  captureCanvasPost: {
    width: 224,
    aspectRatio: 4 / 5,
  },
  canvasInner: {
    flex: 1,
    justifyContent: 'space-between',
  },
  canvasInnerStory: {
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  canvasInnerPost: {
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  topBrandWrap: {
    alignItems: 'center',
  },
  topBrandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#09090d',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 4,
  },
  watermarkLogo: {
    width: 10,
    height: 10,
  },
  brand: {
    fontSize: 7.2,
    fontWeight: '900',
    letterSpacing: 1.4,
    color: '#ffffff',
  },
  stickerOuterWrap: {
    width: '86%',
    alignSelf: 'center',
    position: 'relative',
  },
  stickerCard: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 14,
    elevation: 12,
  },
  stickerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stickerUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  stickerAvatarRing: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    padding: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerAvatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#ffffff',
    padding: 1,
    overflow: 'hidden',
  },
  stickerAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
  },
  stickerHandleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
    flex: 1,
    minWidth: 0,
  },
  stickerUsername: {
    fontSize: 7.6,
    fontWeight: '800',
    color: '#111827',
    flexShrink: 1,
  },
  stickerTimeLabel: {
    fontSize: 6.8,
    fontWeight: '500',
    color: '#6b7280',
  },
  stickerAppBadge: {
    width: 21,
    height: 21,
    borderRadius: 6,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerAppLogo: {
    width: 14,
    height: 14,
  },
  stickerMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stickerCoverWrap: {
    width: 34,
    height: 34,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#e5e7eb',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
    flexShrink: 0,
  },
  coverIdolWrap: {
    borderRadius: 999,
  },
  coverFull: {
    width: '100%',
    height: '100%',
  },
  stickerInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 1.5,
  },
  stickerTitle: {
    fontSize: 8,
    fontWeight: '900',
    color: '#111827',
    lineHeight: 10,
    letterSpacing: -0.2,
  },
  stickerSubtitle: {
    fontSize: 6.8,
    fontWeight: '600',
    color: '#4b5563',
    lineHeight: 8.8,
  },
  stickerFavTrack: {
    alignSelf: 'flex-start',
    marginTop: 1.5,
    maxWidth: '100%',
  },
  stickerActivityCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stickerCommentText: {
    fontSize: 8.2,
    fontStyle: 'italic',
    fontWeight: '500',
    color: '#1f2937',
    lineHeight: 11.5,
    textAlign: 'center',
    paddingHorizontal: 4,
    paddingTop: 1,
  },
  stickerCornerBadge: {
    position: 'absolute',
    right: -5,
    bottom: -7,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  footerRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
  },
  footerTag: {
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  instagramStoryBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  instagramStoryGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  instagramStoryTitle: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
  instagramStorySubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  secondaryShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderRadius: 13,
    borderWidth: 1,
  },
  secondaryShareIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryShareTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  secondaryShareSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
});
