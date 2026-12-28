import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Clock,
  Disc,
  Heart,
  MessageSquare,
  Share2,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { containsExplicitContent, isRecentReleaseSpoiler } from '@/utils/moderation';
import { type FeedPostItem } from '@/services/musicBrainz.service';
import { type ActivityCardMode } from '@/services/settings.service';
import { formatRating } from '@/utils/rating';
import { AnimatedLikeButton } from './AnimatedLikeButton';
import { CoverImage } from './CoverImage';
import { FavoriteTrackBadge } from './FavoriteTrackBadge';
import { PremiumBadge } from './PremiumBadge';
import { TranslatableUserText } from './TranslatableUserText';

export interface FeedPostCardProps {
  item: FeedPostItem;
  cardMode: ActivityCardMode;
  variant?: 'card' | 'flat';
  translucent?: boolean;
  isCommentsOpen?: boolean;
  commentsCount?: number;
  canShare?: boolean;
  onPressAuthor?: () => void;
  onPressTarget: () => void;
  onToggleLike?: () => void;
  disableLike?: boolean;
  onPressComment?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  isDeleting?: boolean;
}

function getScoreColor(rating: number) {
  if (rating >= 8.5) return '#10b981';
  if (rating >= 7.0) return '#84cc16';
  if (rating >= 5.0) return '#eab308';
  if (rating >= 3.0) return '#f97316';
  return '#ef4444';
}

export const FeedPostCard = React.memo(function FeedPostCard({
  item,
  cardMode,
  variant = 'card',
  translucent = false,
  isCommentsOpen = false,
  commentsCount,
  canShare = false,
  onPressAuthor,
  onPressTarget,
  onToggleLike,
  disableLike = false,
  onPressComment,
  onShare,
  onDelete,
  isDeleting = false,
}: FeedPostCardProps) {
  const { colors, isDark } = useAppTheme();
  const { user, profile } = useAuth();
  const { settings, t, tr } = useSettings();
  const [revealedModeration, setRevealedModeration] = useState(false);

  const isOwnPost = Boolean(
    user &&
      ((item.userId && item.userId === user.id) ||
        (profile?.username &&
          item.friendUsername &&
          item.friendUsername.trim().toLowerCase() ===
            profile.username.trim().toLowerCase()))
  );
  const isLikeDisabled = Boolean(disableLike || isOwnPost);

  const getActivityActionText = (post: FeedPostItem) => {
    const type = post.activityType || 'review';
    if (type === 'favorite') return t('feed.favoritedAlbum');
    if (type === 'superfan') return t('feed.becameSuperfan');
    if (type === 'follow_idol') return t('feed.followedIdol');
    return post.isEdited ? t('feed.editedReview') : t('feed.publishedReview');
  };

  const isExplicitMasked =
    !revealedModeration &&
    settings.hideExplicitContent &&
    containsExplicitContent(item.comment);
  const isSpoilerMasked =
    !revealedModeration &&
    !isExplicitMasked &&
    settings.hideReleaseSpoilers &&
    isRecentReleaseSpoiler(
      (item as any).releaseDate || (item as any).createdAt || (item as any).created_at,
      item.comment
    );
  const isCommentMasked = isExplicitMasked || isSpoilerMasked;
  const isFlat = variant === 'flat';
  const isSuperfanActivity = item.activityType === 'superfan';
  const isIdolActivity = item.activityType === 'follow_idol' || isSuperfanActivity;
  const isFavoriteActivity = item.activityType === 'favorite';
  const showShareButton =
    Boolean(canShare && onShare) && item.activityType !== 'follow_idol';
  const resolvedCommentsCount =
    typeof commentsCount === 'number' ? commentsCount : item.comments.length;
  const showFavoriteTrackInBar =
    Boolean(item.favoriteTrack) && !isIdolActivity;
  const showActionBar = Boolean(
    onToggleLike || onPressComment || showFavoriteTrackInBar || (showShareButton && onShare)
  );

  const renderActivityBadge = () => {
    const type = item.activityType || 'review';
    if (type === 'favorite') {
      return (
        <View
          style={[
            styles.activityTypeBadge,
            {
              backgroundColor: `${colors.rose}16`,
              borderColor: `${colors.rose}38`,
            },
          ]}
        >
          <Heart size={11} color={colors.rose} fill={colors.rose} />
          <Text style={[styles.activityTypeBadgeText, { color: colors.rose }]}>
            {tr('Favoritado')}
          </Text>
        </View>
      );
    }

    if (type === 'superfan') {
      return (
        <View
          style={[
            styles.activityTypeBadge,
            {
              backgroundColor: 'rgba(245, 158, 11, 0.16)',
              borderColor: 'rgba(245, 158, 11, 0.45)',
            },
          ]}
        >
          <Star size={11} color="#f59e0b" fill="#f59e0b" />
          <Text style={[styles.activityTypeBadgeText, { color: '#f59e0b' }]}>
            {tr('Superfã')}
          </Text>
        </View>
      );
    }

    if (type === 'follow_idol') {
      return (
        <View
          style={[
            styles.activityTypeBadge,
            {
              backgroundColor: '#a855f716',
              borderColor: '#a855f738',
            },
          ]}
        >
          <UserCheck size={11} color="#a855f7" />
          <Text style={[styles.activityTypeBadgeText, { color: '#a855f7' }]}>
            {tr('Novo Ídolo')}
          </Text>
        </View>
      );
    }

    return (
      <View
        style={[
          styles.activityTypeBadge,
          {
            backgroundColor: `${colors.primary}16`,
            borderColor: `${colors.primary}38`,
          },
        ]}
      >
        <Star size={11} color={colors.primary} fill={colors.primary} />
        <Text style={[styles.activityTypeBadgeText, { color: colors.primary }]}>
          {tr('Avaliação')}
        </Text>
      </View>
    );
  };

  return (
    <View
      style={[
        isFlat ? styles.postFlat : styles.postCard,
        !isFlat && {
          backgroundColor: translucent
            ? isDark
              ? 'rgba(15, 15, 20, 0.46)'
              : 'rgba(255, 255, 255, 0.72)'
            : colors.card,
          borderColor: translucent
            ? isDark
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(9, 9, 11, 0.10)'
            : colors.border,
          shadowOpacity: isDark ? 0.35 : 0.06,
        },
      ]}
    >
      {/* 1. CABEÇALHO DO POST (Autor + Ação + Tempo + Badge) */}
      <View style={[styles.postHeader, isFlat && styles.flatHorizontalPadding]}>
        <TouchableOpacity
          style={styles.authorTouchArea}
          onPress={onPressAuthor}
          disabled={!onPressAuthor}
          activeOpacity={onPressAuthor ? 0.8 : 1}
        >
          <View
            style={[
              styles.avatarRing,
              { borderColor: `${colors.primary}55` },
            ]}
          >
            <CoverImage
              uri={item.friendAvatar}
              style={styles.authorAvatar}
              fallbackType="artist"
            />
          </View>

          <View style={styles.authorInfoCol}>
            <View style={styles.authorNameLine}>
              <Text
                style={[styles.authorName, { color: colors.foreground }]}
                numberOfLines={1}
              >
                {item.friendName}
              </Text>
              {(item.authorIsPro || (isOwnPost && settings.isPro)) && (
                <PremiumBadge size="xs" label="PRO" />
              )}
              <Text
                style={[styles.authorHandle, { color: colors.primary }]}
                numberOfLines={1}
              >
                @{item.friendUsername}
              </Text>
            </View>

            <View style={styles.authorSubLine}>
              <Text
                style={[
                  styles.authorActionLabel,
                  { color: colors.mutedForeground },
                ]}
                numberOfLines={1}
              >
                {getActivityActionText(item)}
              </Text>
              {Boolean(item.timeAgo) && (
                <>
                  <Text style={{ color: colors.mutedForeground, fontSize: 10 }}>
                    •
                  </Text>
                  <View style={styles.timeLine}>
                    <Clock size={10} color={colors.mutedForeground} />
                    <Text
                      style={[
                        styles.timeText,
                        { color: colors.mutedForeground },
                      ]}
                    >
                      {item.timeAgo}
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.headerRightCol}>
          {renderActivityBadge()}
          {onDelete && (
            <TouchableOpacity
              onPress={onDelete}
              disabled={isDeleting}
              style={{ padding: 4, opacity: isDeleting ? 0.6 : 1 }}
              accessibilityLabel="Excluir avaliação"
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color={colors.mutedForeground} />
              ) : (
                <Trash2 size={14} color={colors.mutedForeground} />
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* 2. MÍDIA DO POST: COMPLETA (HERO) OU COMPACTA */}
      {cardMode === 'compact' ? (
        <TouchableOpacity
          style={styles.compactMediaRow}
          onPress={onPressTarget}
          activeOpacity={0.88}
        >
          <CoverImage
            uri={item.albumCover}
            artistName={isIdolActivity ? item.albumTitle : undefined}
            albumTitle={!isIdolActivity ? item.albumTitle : undefined}
            albumArtist={!isIdolActivity ? item.artistName : undefined}
            style={[
              styles.compactMediaThumb,
              isIdolActivity && { borderRadius: 999 },
            ]}
            fallbackType={isIdolActivity ? 'artist' : 'album'}
            quality="low"
          />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={styles.compactTitleLine}>
              <Text
                style={[styles.compactTitle, { color: colors.foreground }]}
              >
                {item.albumTitle}
              </Text>
              {!isIdolActivity && item.rating > 0 && (
                <View
                  style={[
                    styles.compactScorePill,
                    {
                      backgroundColor: `${getScoreColor(item.rating)}20`,
                      borderColor: `${getScoreColor(item.rating)}55`,
                    },
                  ]}
                >
                  <Star
                    size={10}
                    color={getScoreColor(item.rating)}
                    fill={getScoreColor(item.rating)}
                  />
                  <Text
                    style={[
                      styles.compactScoreText,
                      { color: getScoreColor(item.rating) },
                    ]}
                  >
                    {formatRating(item.rating)}
                  </Text>
                </View>
              )}
            </View>
            {!isIdolActivity && (
              <Text
                style={[styles.compactArtist, { color: colors.mutedForeground }]}
              >
                {item.artistName}
              </Text>
            )}
            {Boolean(item.comment) && (
              isCommentMasked ? (
                <TouchableOpacity
                  onPress={() => setRevealedModeration(true)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.compactComment,
                      { color: colors.amber, fontWeight: '700' },
                    ]}
                    numberOfLines={2}
                  >
                    {isExplicitMasked
                      ? t('moderation.explicitHidden')
                      : t('moderation.spoilerHidden')}{' '}
                    ({t('moderation.tapToReveal')})
                  </Text>
                </TouchableOpacity>
              ) : (
                <TranslatableUserText
                  text={item.comment}
                  quote
                  compact
                  numberOfLines={2}
                  style={[
                    styles.compactComment,
                    { color: colors.foreground, fontStyle: 'italic' },
                  ]}
                />
              )
            )}
          </View>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={[
            styles.heroMediaContainer,
            isFlat && styles.heroMediaContainerFlat,
          ]}
          onPress={onPressTarget}
          activeOpacity={0.92}
        >
          <CoverImage
            uri={item.albumCover}
            artistName={isIdolActivity ? item.albumTitle : undefined}
            albumTitle={!isIdolActivity ? item.albumTitle : undefined}
            albumArtist={!isIdolActivity ? item.artistName : undefined}
            style={styles.heroMediaImage}
            fallbackType={isIdolActivity ? 'artist' : 'album'}
            quality="medium"
          />

          {/* Círculo de Nota de Destaque Estilo Musicpostr */}
          {!isIdolActivity && !isFavoriteActivity && item.rating > 0 ? (
            <View
              style={[
                styles.musicpostrHeroBadge,
                {
                  backgroundColor: isDark
                    ? 'rgba(18, 18, 20, 0.94)'
                    : 'rgba(255, 255, 255, 0.96)',
                  borderColor: getScoreColor(item.rating),
                  shadowColor: getScoreColor(item.rating),
                },
              ]}
            >
              <Text
                style={[
                  styles.musicpostrScoreText,
                  { color: colors.foreground },
                ]}
              >
                {formatRating(item.rating)}
              </Text>
            </View>
          ) : null}

          {/* Gradiente Inferior com Título do Álbum e Artista */}
          <LinearGradient
            colors={[
              'rgba(0, 0, 0, 0)',
              'rgba(0, 0, 0, 0)',
              'rgba(0, 0, 0, 0.4)',
              'rgba(0, 0, 0, 0.9)',
            ]}
            locations={[0, 0.45, 0.72, 1]}
            style={[
              styles.heroGradientOverlay,
              isFlat && styles.heroGradientOverlayFlat,
            ]}
          >
            <View style={styles.heroMediaInfo}>
              <View style={styles.heroMediaTypePill}>
                <Disc size={11} color="#ffffff" />
                <Text style={styles.heroMediaTypeText}>
                  {isIdolActivity ? 'ARTISTA' : 'ÁLBUM'}
                </Text>
              </View>
              <Text style={styles.heroMediaTitle} numberOfLines={1}>
                {item.albumTitle}
              </Text>
              {!isIdolActivity && (
                <Text style={styles.heroMediaArtist} numberOfLines={1}>
                  {item.artistName}
                </Text>
              )}
            </View>
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* 3. BARRA DE INTERAÇÃO ESTILO INSTAGRAM (Curtir, Comentar, Faixa Favorita, Compartilhar) */}
      {showActionBar && (
        <View
          style={[
            styles.instagramActionBar,
            isFlat && styles.instagramActionBarFlat,
          ]}
        >
          {/* Botão Curtir (desabilitado em publicações próprias) */}
          {onToggleLike && (
            <AnimatedLikeButton
              isLiked={isLikeDisabled ? false : item.isLiked}
              likesCount={item.likesCount}
              size={22}
              activeColor={colors.rose}
              inactiveColor={colors.foreground}
              onPress={isLikeDisabled ? () => {} : onToggleLike}
              disabled={isLikeDisabled}
              style={styles.instagramActionBtn}
              countStyle={styles.instagramActionCount}
              accessibilityLabel={
                isLikeDisabled
                  ? 'Não é possível curtir sua própria publicação'
                  : 'Curtir publicação'
              }
            />
          )}

          {/* Botão Comentar */}
          {onPressComment && (
            <TouchableOpacity
              style={styles.instagramActionBtn}
              onPress={onPressComment}
              activeOpacity={0.7}
              accessibilityLabel="Comentários"
            >
              <MessageSquare
                size={21}
                color={isCommentsOpen ? colors.primary : colors.foreground}
              />
              {resolvedCommentsCount > 0 && (
                <Text
                  style={[
                    styles.instagramActionCount,
                    {
                      color: isCommentsOpen ? colors.primary : colors.foreground,
                    },
                  ]}
                >
                  {resolvedCommentsCount}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {/* Badge de faixa favorita ao lado de curtir e comentar */}
          {showFavoriteTrackInBar && (
            <FavoriteTrackBadge trackName={item.favoriteTrack!} />
          )}

          {/* Botão Compartilhar (apenas para publicações próprias, exceto seguir artista) */}
          {showShareButton && onShare && (
            <TouchableOpacity
              style={[styles.instagramActionBtn, { marginLeft: 'auto' }]}
              onPress={onShare}
              activeOpacity={0.7}
              accessibilityLabel="Compartilhar publicação"
            >
              <Share2 size={21} color={colors.foreground} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* 4. CAPTION DO USUÁRIO ESTILO INSTAGRAM */}
      {cardMode !== 'compact' && Boolean(item.comment) && (
        <View
          style={[
            styles.instagramCaptionContainer,
            isFlat && styles.flatHorizontalPadding,
          ]}
        >
          {isCommentMasked ? (
            <Text
              style={[styles.instagramCaptionText, { color: colors.foreground }]}
            >
              <Text
                style={[
                  styles.instagramCaptionUsername,
                  { color: colors.foreground },
                ]}
                onPress={onPressAuthor}
              >
                {item.friendUsername}{' '}
              </Text>
              <Text
                onPress={() => setRevealedModeration(true)}
                style={{ color: colors.amber, fontWeight: '700' }}
              >
                {isExplicitMasked
                  ? t('moderation.explicitHidden')
                  : t('moderation.spoilerHidden')}{' '}
                ({t('moderation.tapToReveal')})
              </Text>
            </Text>
          ) : (
            <TranslatableUserText
              text={item.comment}
              renderContent={(displayText) => (
                <Text
                  style={[styles.instagramCaptionText, { color: colors.foreground }]}
                >
                  <Text
                    style={[
                      styles.instagramCaptionUsername,
                      { color: colors.foreground },
                    ]}
                    onPress={onPressAuthor}
                  >
                    {item.friendUsername}{' '}
                  </Text>
                  <Text
                    style={{
                      fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
                      fontWeight: '400',
                      fontStyle: 'italic',
                    }}
                  >
                    &ldquo;{displayText}&rdquo;
                  </Text>
                </Text>
              )}
            />
          )}
        </View>
      )}

      {/* 5. PRÉVIA DO ÚLTIMO COMENTÁRIO (abre o bottom sheet estilo rede social) */}
      {item.comments.length > 0 &&
        (isFlat ? (
          <TouchableOpacity
            style={styles.commentPreviewFlat}
            onPress={onPressComment}
            activeOpacity={0.75}
          >
            {item.comments.length > 1 && (
              <Text
                style={[
                  styles.viewAllCommentsText,
                  { color: colors.mutedForeground },
                ]}
              >
                {t('feed.viewAllComments', { count: item.comments.length })}
              </Text>
            )}
            <View style={styles.commentPreviewFlatRow}>
              <CoverImage
                uri={item.comments[item.comments.length - 1].avatar}
                style={styles.commentPreviewAvatar}
                fallbackType="artist"
              />
              <Text
                style={[
                  styles.commentPreviewText,
                  { color: colors.foreground },
                ]}
                numberOfLines={2}
              >
                <Text
                  style={{
                    fontWeight: '800',
                    color: colors.foreground,
                  }}
                >
                  {item.comments[item.comments.length - 1].author}{' '}
                </Text>
                {item.comments[item.comments.length - 1].text}
              </Text>
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.commentPreviewBox,
              {
                backgroundColor: isDark
                  ? 'rgba(39, 39, 42, 0.35)'
                  : colors.secondary,
                borderColor: colors.border,
              },
            ]}
            onPress={onPressComment}
            activeOpacity={0.8}
          >
            <CoverImage
              uri={item.comments[item.comments.length - 1].avatar}
              style={styles.commentPreviewAvatar}
              fallbackType="artist"
            />
            <Text
              style={[
                styles.commentPreviewText,
                { color: colors.mutedForeground },
              ]}
              numberOfLines={1}
            >
              <Text
                style={{
                  fontWeight: '800',
                  color: colors.foreground,
                }}
              >
                {item.comments[item.comments.length - 1].author}:{' '}
              </Text>
              {item.comments[item.comments.length - 1].text}
            </Text>
            {item.comments.length > 1 && (
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: colors.primary,
                }}
              >
                {t('feed.viewCount', { count: item.comments.length })}
              </Text>
            )}
          </TouchableOpacity>
        ))}
    </View>
  );
}, (prev, next) => {
  if (
    prev.cardMode !== next.cardMode ||
    prev.variant !== next.variant ||
    prev.isCommentsOpen !== next.isCommentsOpen ||
    prev.commentsCount !== next.commentsCount ||
    prev.canShare !== next.canShare ||
    prev.isDeleting !== next.isDeleting ||
    Boolean(prev.onDelete) !== Boolean(next.onDelete) ||
    Boolean(prev.onShare) !== Boolean(next.onShare) ||
    Boolean(prev.onToggleLike) !== Boolean(next.onToggleLike) ||
    Boolean(prev.onPressComment) !== Boolean(next.onPressComment) ||
    Boolean(prev.onPressAuthor) !== Boolean(next.onPressAuthor)
  ) {
    return false;
  }

  const a = prev.item;
  const b = next.item;
  if (a === b) return true;

  const aLastComment = a.comments[a.comments.length - 1];
  const bLastComment = b.comments[b.comments.length - 1];

  return (
    a.id === b.id &&
    a.activityType === b.activityType &&
    a.friendName === b.friendName &&
    a.friendUsername === b.friendUsername &&
    a.friendAvatar === b.friendAvatar &&
    a.albumTitle === b.albumTitle &&
    a.artistName === b.artistName &&
    a.albumCover === b.albumCover &&
    a.rating === b.rating &&
    a.comment === b.comment &&
    a.favoriteTrack === b.favoriteTrack &&
    a.timeAgo === b.timeAgo &&
    a.isEdited === b.isEdited &&
    a.likesCount === b.likesCount &&
    a.isLiked === b.isLiked &&
    a.comments.length === b.comments.length &&
    aLastComment?.id === bLastComment?.id &&
    aLastComment?.text === bLastComment?.text
  );
});

const styles = StyleSheet.create({
  postCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 15,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
  },
  postFlat: {
    paddingVertical: 14,
    gap: 10,
  },
  flatHorizontalPadding: {
    paddingHorizontal: 14,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorTouchArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  avatarRing: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  authorAvatar: {
    width: 42,
    height: 42,
    borderRadius: 999,
  },
  authorInfoCol: {
    flex: 1,
    gap: 2,
  },
  authorNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorName: {
    fontSize: 14.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  authorHandle: {
    fontSize: 12,
    fontWeight: '700',
  },
  authorSubLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  authorActionLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  timeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timeText: {
    fontSize: 11,
  },
  activityTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  activityTypeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  compactMediaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  compactMediaThumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  compactTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  compactScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  compactScoreText: {
    fontSize: 11,
    fontWeight: '900',
  },
  compactArtist: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  compactComment: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif',
    fontWeight: '400',
    fontStyle: 'italic',
    lineHeight: 16,
    opacity: 0.9,
  },
  heroMediaContainer: {
    width: '100%',
    aspectRatio: 2,
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#09090b',
  },
  heroMediaContainerFlat: {
    borderRadius: 0,
    aspectRatio: 1.45,
  },
  heroMediaImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  musicpostrHeroBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 6,
    zIndex: 10,
  },
  musicpostrScoreText: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.5,
    lineHeight: 22,
  },
  musicpostrScoreLabel: {
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 1,
  },
  heroGradientOverlay: {
    position: 'absolute',
    top: 0,
    left: -1,
    right: -1,
    bottom: -2,
    justifyContent: 'flex-end',
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 12,
  },
  heroGradientOverlayFlat: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  heroMediaInfo: {
    gap: 2,
  },
  heroMediaTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginBottom: 1,
  },
  heroMediaTypeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  heroMediaTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  heroMediaArtist: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 12,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  instagramActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  instagramActionBarFlat: {
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 0,
    gap: 20,
  },
  instagramActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    flexShrink: 0,
  },
  instagramActionCount: {
    fontSize: 13,
    fontWeight: '700',
  },
  instagramCaptionContainer: {
    paddingHorizontal: 2,
  },
  instagramCaptionText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '400',
  },
  instagramCaptionUsername: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  commentPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  commentPreviewFlat: {
    paddingHorizontal: 14,
    gap: 5,
  },
  viewAllCommentsText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  commentPreviewFlatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  commentPreviewAvatar: {
    width: 20,
    height: 20,
    borderRadius: 999,
  },
  commentPreviewText: {
    flex: 1,
    fontSize: 11.5,
  },
});
