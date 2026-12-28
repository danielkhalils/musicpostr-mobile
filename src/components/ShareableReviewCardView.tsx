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
  Disc3,
  Download,
  Heart,
  Share2,
  Smartphone,
  Square,
  Star,
  User,
  UserCheck,
} from 'lucide-react-native';
import { ComponentRef, useEffect, useRef, useState } from 'react';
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
import Svg, {
  Circle,
  Defs,
  Image as SvgImage,
  LinearGradient as SvgLinearGradient,
  Mask,
  Rect,
  Stop,
} from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import {
  getCachedArtistImage,
  resolveArtistImage,
} from '@/services/artistImage.service';
import { optimizeCoverUrl } from '@/services/coverArt.service';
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
  valueFontSize,
}: {
  rating: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  valueFontSize?: number;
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
            fontSize: valueFontSize ?? (size >= 46 ? 14 : 12),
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
  const [storyBackdropMode, setStoryBackdropMode] = useState<'artist' | 'album'>('artist');
  const [selectedThemeId, setSelectedThemeId] = useState<string>('blur');
  const [artistPhotoUri, setArtistPhotoUri] = useState<string | null>(() => {
    const cached = getCachedArtistImage(artistName);
    return cached ? optimizeCoverUrl(cached, '1200') || cached : null;
  });

  useEffect(() => {
    if (!artistName) return;
    let alive = true;
    resolveArtistImage(artistName)
      .then((url) => {
        if (alive && url) {
          setArtistPhotoUri(optimizeCoverUrl(url, '1200') || url);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [artistName]);

  const isStory = format === 'story';
  const postBackdropUri = albumCover
    ? optimizeCoverUrl(albumCover, '1200') || albumCover
    : null;
  const useAlbumBlurBackdrop = isStory && storyBackdropMode === 'album' && Boolean(postBackdropUri);
  const storyBackdropUri =
    storyBackdropMode === 'album'
      ? postBackdropUri
      : artistPhotoUri || postBackdropUri;
  const activeBackdropUri = isStory ? storyBackdropUri : postBackdropUri;

  const cardTheme =
    CARD_THEMES.find((t) => t.id === selectedThemeId) || CARD_THEMES[0];

  const formattedRating = formatRating(rating);
  const isReview = activityType === 'review' && rating > 0;
  const isFavorite = activityType === 'favorite';
  const isSuperfan = activityType === 'superfan';
  const isIdol = activityType === 'follow_idol' || isSuperfan;
  const scoreColor = getScoreColor(rating);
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

      {/* Seletor de Fundo no Story: Foto do Artista vs Capa do Álbum (HD com blur suave) */}
      {isStory && Boolean(postBackdropUri) && (
        <View
          style={[
            styles.formatSwitchRow,
            { backgroundColor: colors.secondary, borderColor: colors.border },
          ]}
        >
          <TouchableOpacity
            onPress={() => setStoryBackdropMode('artist')}
            activeOpacity={0.85}
            style={[
              styles.formatSwitchBtn,
              storyBackdropMode === 'artist' && { backgroundColor: colors.primary },
            ]}
          >
            <User
              size={13}
              color={storyBackdropMode === 'artist' ? '#ffffff' : colors.mutedForeground}
            />
            <Text
              style={[
                styles.formatSwitchText,
                {
                  color:
                    storyBackdropMode === 'artist' ? '#ffffff' : colors.mutedForeground,
                },
              ]}
            >
              {tr('Foto do artista')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setStoryBackdropMode('album')}
            activeOpacity={0.85}
            style={[
              styles.formatSwitchBtn,
              storyBackdropMode === 'album' && { backgroundColor: colors.primary },
            ]}
          >
            <Disc3
              size={13}
              color={storyBackdropMode === 'album' ? '#ffffff' : colors.mutedForeground}
            />
            <Text
              style={[
                styles.formatSwitchText,
                {
                  color:
                    storyBackdropMode === 'album' ? '#ffffff' : colors.mutedForeground,
                },
              ]}
            >
              {tr('Capa do álbum')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Wrapper de preview com recorte visual arredondado (fora da captura PNG) */}
      <View
        style={[
          styles.previewFrame,
          isStory ? styles.previewFrameStoryScaled : styles.previewFramePostScaled,
        ]}
      >
        {/* Renderiza o canvas nativamente em HD (360x640 no Story, 360x450 no Post -> @3x = 1080x1920 / 1080x1350 real sem upscale!)
            e reduz apenas visualmente no preview com scale(0.6) */}
        <View
          style={isStory ? styles.storyPreviewScaleWrapper : styles.postPreviewScaleWrapper}
        >
        {/* Área capturada em PNG Full HD (1080x1920 no Story, 1080x1350 no Post) */}
        <View
          ref={cardRef}
          collapsable={false}
          style={[
            styles.captureCanvas,
            isStory ? styles.captureCanvasStoryHd : styles.captureCanvasPostHd,
            { backgroundColor: '#0c0c10' },
          ]}
        >
          {/* ===== LAYOUT EDITORIAL (Story 9:16 com foto HD do artista ou capa HD com blur | Publicação 4:5 com capa HD do álbum) ===== */}
          <>
            {useAlbumBlurBackdrop ? (
              /* Estilo tela do álbum: fundo ambiente com blur + capa HD no topo com máscara SVG alpha-fade (zero linha) */
              <>
                <Image
                  source={{ uri: postBackdropUri! }}
                  style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.2 }] }]}
                  contentFit="cover"
                  blurRadius={45}
                  cachePolicy="memory-disk"
                  priority="high"
                />
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    { backgroundColor: 'rgba(10, 10, 14, 0.34)' },
                  ]}
                />
                <Svg
                  width={360}
                  height={420}
                  viewBox="0 0 360 420"
                  style={styles.storyAlbumHeroCover}
                >
                  <Defs>
                    <SvgLinearGradient
                      id="storyAlbumAlphaGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <Stop offset="0" stopColor="#ffffff" stopOpacity="1" />
                      <Stop offset="0.56" stopColor="#ffffff" stopOpacity="1" />
                      <Stop offset="0.76" stopColor="#ffffff" stopOpacity="0.48" />
                      <Stop offset="0.90" stopColor="#ffffff" stopOpacity="0.12" />
                      <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                    </SvgLinearGradient>
                    <Mask id="storyAlbumAlphaMask">
                      <Rect
                        x="0"
                        y="0"
                        width="360"
                        height="420"
                        fill="url(#storyAlbumAlphaGrad)"
                      />
                    </Mask>
                  </Defs>
                  <SvgImage
                    href={{ uri: postBackdropUri! }}
                    x="0"
                    y="0"
                    width="360"
                    height="420"
                    preserveAspectRatio="xMidYMin slice"
                    mask="url(#storyAlbumAlphaMask)"
                  />
                </Svg>
                <LinearGradient
                  colors={[
                    'rgba(0, 0, 0, 0.22)',
                    'rgba(0, 0, 0, 0.0)',
                    'rgba(0, 0, 0, 0.08)',
                    'rgba(0, 0, 0, 0.45)',
                  ]}
                  locations={[0, 0.16, 0.58, 1]}
                  style={StyleSheet.absoluteFill}
                />
              </>
            ) : (
              <>
                {Boolean(activeBackdropUri) && (
                  <Image
                    source={{ uri: activeBackdropUri! }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    priority="high"
                    allowDownscaling={false}
                  />
                )}

                {/* Gradiente sutil apenas na parte inferior para contraste sem borrar a foto */}
                <LinearGradient
                  colors={[
                    'rgba(0,0,0,0.24)',
                    'rgba(0,0,0,0.0)',
                    'rgba(0,0,0,0.12)',
                    'rgba(0,0,0,0.72)',
                  ]}
                  locations={[0, 0.22, 0.52, 1]}
                  style={StyleSheet.absoluteFill}
                />
              </>
            )}

            <View
              style={[
                styles.storyEditorialWrap,
                !isStory && styles.postEditorialWrap,
              ]}
            >
              {/* Topo: selo discreto do Musicpostr */}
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

              {/* Card inferior estilo editorial */}
              <View style={styles.storyGlassCard}>
                {/* Cabeçalho do card: Título + Artista à esquerda, Círculo com a nota à direita */}
                <View style={styles.storyCardHeader}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={styles.storyCardTitle} numberOfLines={2}>
                      {albumTitle}
                    </Text>
                    <Text style={styles.storyCardArtist} numberOfLines={1}>
                      {artistName}
                    </Text>
                  </View>

                  {isReview ? (
                    <ScoreGaugeRing
                      rating={rating}
                      color={scoreColor}
                      size={44}
                      strokeWidth={3.8}
                      valueFontSize={16}
                      trackColor="rgba(255, 255, 255, 0.18)"
                    />
                  ) : isFavorite ? (
                    <View style={styles.storyBadgeCircle}>
                      <Heart size={18} color="#f43f5e" fill="#f43f5e" />
                    </View>
                  ) : isSuperfan ? (
                    <View style={styles.storyBadgeCircle}>
                      <Star size={18} color="#f59e0b" fill="#f59e0b" />
                    </View>
                  ) : (
                    <View style={styles.storyBadgeCircle}>
                      <UserCheck size={18} color="#a855f7" />
                    </View>
                  )}
                </View>

                {/* Review escrita pelo usuário em formato de citação (aspas + itálico real) */}
                {Boolean(cleanComment) && (
                  <Text
                    style={styles.storyCardReview}
                    numberOfLines={isStory ? 5 : 4}
                  >
                    {`“${cleanComment}”`}
                  </Text>
                )}

                {/* Música favorita em destaque (se informada) */}
                {Boolean(cleanFavoriteTrack) && (
                  <View style={styles.storyFavTrackWrap}>
                    <FavoriteTrackBadge
                      trackName={cleanFavoriteTrack}
                      size="sm"
                      backgroundColor="rgba(244, 63, 94, 0.20)"
                      borderColor="rgba(251, 113, 133, 0.55)"
                      iconColor="#fda4af"
                      heartColor="#fb7185"
                      textColor="#ffffff"
                    />
                  </View>
                )}

                {/* Rodapé interno: capa do álbum + autor da review */}
                <View style={styles.storyCardFooter}>
                  {Boolean(albumCover) && (
                    <CoverImage
                      uri={albumCover}
                      style={styles.storyMiniAlbumCover}
                      fallbackType="album"
                      quality="medium"
                    />
                  )}
                  <View style={styles.storyAuthorRow}>
                    <CoverImage
                      uri={userAvatar}
                      style={styles.storyMiniAvatar}
                      fallbackType="artist"
                      quality="thumb"
                    />
                    <Text style={styles.storyAuthorHandle} numberOfLines={1}>
                      @{username}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </>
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
  // ===== Layout Editorial Story 9:16 (360x640) e Publicação 4:5 (360x450) -> @3x cristalino =====
  previewFrameStoryScaled: {
    width: 216,
    height: 384,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewFramePostScaled: {
    width: 216,
    height: 270,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyPreviewScaleWrapper: {
    width: 360,
    height: 640,
    transform: [{ scale: 0.6 }],
  },
  postPreviewScaleWrapper: {
    width: 360,
    height: 450,
    transform: [{ scale: 0.6 }],
  },
  captureCanvasStoryHd: {
    width: 360,
    height: 640,
  },
  captureCanvasPostHd: {
    width: 360,
    height: 450,
  },
  storyAlbumHeroCover: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 360,
    height: 420,
  },
  storyEditorialWrap: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 32,
    paddingBottom: 28,
  },
  postEditorialWrap: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 20,
  },
  storyGlassCard: {
    backgroundColor: 'rgba(18, 16, 15, 0.78)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 14,
    gap: 8,
  },
  storyCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  storyCardTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.3,
    lineHeight: 20,
  },
  storyCardArtist: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.76)',
  },
  storyBadgeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyCardReview: {
    fontSize: 12.5,
    lineHeight: 17.5,
    color: 'rgba(255, 255, 255, 0.92)',
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '400',
    fontStyle: 'italic',
  },
  storyFavTrackWrap: {
    alignSelf: 'flex-start',
  },
  storyCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.14)',
    gap: 10,
  },
  storyMiniAlbumCover: {
    width: 30,
    height: 30,
    borderRadius: 6,
  },
  storyAuthorRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    minWidth: 0,
  },
  storyMiniAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  storyAuthorHandle: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.85)',
    flexShrink: 1,
  },
});
