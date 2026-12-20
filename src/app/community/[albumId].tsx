import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  CornerDownRight,
  Disc,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { optimizeCoverUrl } from '@/services/coverArt.service';
import { TranslatableUserText } from '@/components/TranslatableUserText';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { showConfirmDialog } from '@/context/ConfirmModalContext';
import { showDynamicToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { safeGoBack } from '@/utils/navigation';
import { formatRating } from '@/utils/rating';
import {
  type CatalogAlbum,
  fetchAlbumDetailsFromMusicBrainz,
} from '@/services/musicBrainz.service';
import {
  type AlbumCommunityComment,
  getAlbumFromSupabase,
  getAlbumCommunityCommentsFromSupabase,
  getAlbumCommunityStatusInSupabase,
  toggleAlbumCommunityMembershipInSupabase,
  addAlbumCommunityCommentInSupabase,
  updateAlbumCommunityCommentInSupabase,
  deleteAlbumCommunityCommentInSupabase,
} from '@/services/catalog.service';
import {
  searchUsersByUsername,
  type UserSearchResult,
} from '@/services/profile.service';

function getScoreColor(rating: number): string {
  if (rating >= 8.5) return '#10b981';
  if (rating >= 7.0) return '#84cc16';
  if (rating >= 5.0) return '#eab308';
  if (rating >= 3.0) return '#f97316';
  return '#ef4444';
}

interface CommentThreadGroup {
  root: AlbumCommunityComment;
  replies: AlbumCommunityComment[];
}

function renderFormattedMentions(
  content: string,
  primaryColor: string,
  textColor: string
) {
  const parts = content.split(/(@[a-zA-Z0-9._-]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      const uname = part.slice(1);
      return (
        <Text
          key={`${idx}-${part}`}
          style={{ color: primaryColor, fontWeight: '700' }}
          onPress={() => router.push(`/user/${uname}` as any)}
        >
          {part}
        </Text>
      );
    }
    return (
      <Text key={`${idx}-t`} style={{ color: textColor }}>
        {part}
      </Text>
    );
  });
}

export default function AlbumCommunityScreen() {
  const { albumId, title: paramTitle, artist: paramArtist, cover: paramCover } =
    useLocalSearchParams<{
      albumId: string;
      title?: string;
      artist?: string;
      cover?: string;
    }>();

  const { colors, isDark } = useAppTheme();
  const { t, tr, triggerHaptic } = useSettings();
  const { user, profile: authProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [sortMode, setSortMode] = useState<'recent' | 'active'>('recent');

  const [album, setAlbum] = useState<CatalogAlbum | null>(() =>
    paramTitle
      ? {
          id: String(albumId || ''),
          title: String(paramTitle),
          cover_xl: String(paramCover || ''),
          cover_big: String(paramCover || ''),
          cover_medium: String(paramCover || ''),
          release_date: '',
          record_type: 'album',
          genreName: 'Música',
          label: 'Oficial',
          artist: { id: '', name: String(paramArtist || 'Artista') },
          communityRating: 0,
          totalReviews: 0,
          listenersCount: 0,
        }
      : null
  );
  const [comments, setComments] = useState<AlbumCommunityComment[]>([]);
  const [communityExists, setCommunityExists] = useState<boolean>(false);
  const [membersCount, setMembersCount] = useState<number>(0);
  const [isMember, setIsMember] = useState<boolean>(false);
  const [isTogglingMember, setIsTogglingMember] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [draftText, setDraftText] = useState<string>('');
  const [replyingTo, setReplyingTo] = useState<AlbumCommunityComment | null>(null);
  const [editingComment, setEditingComment] = useState<AlbumCommunityComment | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  const [mentionSuggestions, setMentionSuggestions] = useState<UserSearchResult[]>([]);

  const loadData = useCallback(async () => {
    const id = String(albumId || '').trim();
    if (!id) {
      setIsLoading(false);
      return;
    }

    try {
      const [dbAlbum, fetchedComments, status] = await Promise.all([
        getAlbumFromSupabase(id),
        getAlbumCommunityCommentsFromSupabase(id, user?.id),
        getAlbumCommunityStatusInSupabase(id, user?.id),
      ]);

      setComments(fetchedComments);
      setCommunityExists(status.exists || fetchedComments.length > 0);
      setMembersCount(status.membersCount);
      setIsMember(status.isMember);

      if (dbAlbum) {
        setAlbum(dbAlbum);
      } else {
        const apiAlbum = await fetchAlbumDetailsFromMusicBrainz(id).catch(() => null);
        if (apiAlbum) {
          setAlbum(apiAlbum);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [albumId, user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  // Autocomplete de @menções
  useEffect(() => {
    const match = draftText.match(/(?:^|\s)@([a-zA-Z0-9._-]{1,24})$/);
    if (!match?.[1]) {
      setMentionSuggestions([]);
      return;
    }
    const query = match[1];
    let alive = true;
    const timer = setTimeout(() => {
      searchUsersByUsername(query, 5)
        .then((res) => {
          if (alive) setMentionSuggestions(res);
        })
        .catch(() => {
          if (alive) setMentionSuggestions([]);
        });
    }, 200);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [draftText]);

  const handleSelectMention = useCallback((username: string) => {
    setDraftText((prev) =>
      prev.replace(/(^|\s)@[a-zA-Z0-9._-]{1,24}$/, `$1@${username} `)
    );
    setMentionSuggestions([]);
    inputRef.current?.focus();
  }, []);

  const handleStartReply = useCallback((comment: AlbumCommunityComment) => {
    setEditingComment(null);
    setReplyingTo(comment);
    setDraftText(`@${comment.authorUsername} `);
    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  const handleStartEdit = useCallback((comment: AlbumCommunityComment) => {
    setReplyingTo(null);
    setEditingComment(comment);
    setDraftText(comment.content);
    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  const handleCancelContext = useCallback(() => {
    setReplyingTo(null);
    setEditingComment(null);
    setDraftText('');
  }, []);

  const executeDelete = useCallback(
    async (commentId: string) => {
      if (!user?.id || deletingCommentId) return;
      setDeletingCommentId(commentId);
      try {
        const ok = await deleteAlbumCommunityCommentInSupabase(commentId, user.id);
        if (ok) {
          setComments((prev) =>
            prev.filter((c) => c.id !== commentId && c.parentCommentId !== commentId)
          );
          if (editingComment?.id === commentId) {
            handleCancelContext();
          }
          showDynamicToast({
            title: tr('Comentário excluído'),
            subtitle: album?.title || String(paramTitle || ''),
            type: 'info',
            imageUri:
              album?.cover_medium ||
              album?.cover_big ||
              String(paramCover || '') ||
              undefined,
          });
        } else {
          showDynamicToast({
            title: tr('Erro ao excluir'),
            subtitle: tr('Não foi possível excluir o comentário.'),
            type: 'error',
          });
        }
      } finally {
        setDeletingCommentId(null);
      }
    },
    [
      user?.id,
      deletingCommentId,
      editingComment?.id,
      handleCancelContext,
      album?.title,
      album?.cover_medium,
      album?.cover_big,
      paramTitle,
      paramCover,
      tr,
    ]
  );

  const handleDelete = useCallback(
    (commentId: string) => {
      showConfirmDialog({
        title: 'Excluir comentário',
        message: 'Tem certeza que deseja excluir este comentário?',
        confirmLabel: 'Excluir',
        cancelLabel: 'Cancelar',
        destructive: true,
        onConfirm: () => executeDelete(commentId),
      });
    },
    [executeDelete]
  );

  const handleSubmit = useCallback(async () => {
    const trimmed = draftText.trim();
    if (!trimmed || isSubmitting) return;
    if (!user) {
      router.push('/login' as any);
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingComment) {
        const ok = await updateAlbumCommunityCommentInSupabase(
          editingComment.id,
          user.id,
          trimmed
        );
        if (ok) {
          setComments((prev) =>
            prev.map((c) =>
              c.id === editingComment.id
                ? { ...c, content: trimmed, isEdited: true }
                : c
            )
          );
          setEditingComment(null);
          setDraftText('');
          showDynamicToast({
            title: tr('Comentário editado'),
            subtitle: album?.title || String(paramTitle || ''),
            type: 'success',
            imageUri:
              album?.cover_medium ||
              album?.cover_big ||
              String(paramCover || '') ||
              undefined,
          });
        } else {
          showDynamicToast({
            title: tr('Erro ao editar'),
            subtitle: tr('Não foi possível editar o comentário.'),
            type: 'error',
          });
        }
        return;
      }

      const targetAlbumId = String(album?.id || albumId || '');
      const rootParentId = replyingTo
        ? replyingTo.parentCommentId || replyingTo.id
        : undefined;

      const created = await addAlbumCommunityCommentInSupabase(
        {
          id: targetAlbumId,
          title: album?.title || String(paramTitle || 'Álbum'),
          artistName: album?.artist?.name || String(paramArtist || 'Artista'),
          cover:
            album?.cover_medium ||
            album?.cover_big ||
            String(paramCover || ''),
          genreName: album?.genreName,
          releaseDate: album?.release_date,
        },
        {
          userId: user.id,
          name: authProfile?.full_name || authProfile?.username || 'Usuário',
          username: authProfile?.username || user.email?.split('@')[0] || 'user',
          avatar: authProfile?.avatar_url || '',
        },
        trimmed,
        rootParentId
      );

      if (created) {
        setComments((prev) => [...prev, created]);
        setCommunityExists(true);
        if (!isMember) {
          setIsMember(true);
          setMembersCount((prev) => prev + 1);
        }
        setReplyingTo(null);
        setDraftText('');
        showDynamicToast({
          title: rootParentId
            ? tr('Resposta publicada')
            : tr('Comentário publicado'),
          subtitle: album?.title || String(paramTitle || ''),
          type: 'success',
          imageUri:
            album?.cover_medium ||
            album?.cover_big ||
            String(paramCover || '') ||
            undefined,
        });
      } else {
        showDynamicToast({
          title: tr('Erro ao publicar'),
          subtitle: tr('Não foi possível enviar seu comentário. Tente novamente.'),
          type: 'error',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    draftText,
    isSubmitting,
    user,
    editingComment,
    album,
    albumId,
    replyingTo,
    paramTitle,
    paramArtist,
    paramCover,
    authProfile,
    isMember,
    tr,
  ]);

  const handleToggleMembership = useCallback(async () => {
    if (isTogglingMember) return;
    if (!user?.id) {
      router.push('/login' as any);
      return;
    }
    const targetAlbumId = String(album?.id || albumId || '');
    if (!targetAlbumId) return;

    setIsTogglingMember(true);
    try {
      const res = await toggleAlbumCommunityMembershipInSupabase(
        {
          id: targetAlbumId,
          title: album?.title || String(paramTitle || 'Álbum'),
          artistName: album?.artist?.name || String(paramArtist || 'Artista'),
          cover:
            album?.cover_medium ||
            album?.cover_big ||
            String(paramCover || ''),
          genreName: album?.genreName,
          releaseDate: album?.release_date,
        },
        user.id
      );
      setIsMember(res.isMember);
      setMembersCount(res.membersCount);
      setCommunityExists(res.exists);
      showDynamicToast({
        title: res.isMember
          ? tr('Você entrou na comunidade')
          : tr('Você saiu da comunidade'),
        subtitle: album?.title || String(paramTitle || ''),
        type: res.isMember ? 'success' : 'info',
        imageUri:
          album?.cover_medium ||
          album?.cover_big ||
          String(paramCover || '') ||
          undefined,
      });
    } finally {
      setIsTogglingMember(false);
    }
  }, [isTogglingMember, user?.id, album, albumId, paramTitle, paramArtist, paramCover, tr]);

  // Agrupa comentários principais com suas respostas aninhadas
  const threads = useMemo<CommentThreadGroup[]>(() => {
    const roots: AlbumCommunityComment[] = [];
    const repliesMap = new Map<string, AlbumCommunityComment[]>();
    const rootIds = new Set<string>();

    for (const c of comments) {
      if (!c.parentCommentId) {
        roots.push(c);
        rootIds.add(c.id);
      }
    }

    for (const c of comments) {
      if (c.parentCommentId) {
        const parentKey = rootIds.has(c.parentCommentId)
          ? c.parentCommentId
          : c.parentCommentId;
        const list = repliesMap.get(parentKey) || [];
        list.push(c);
        repliesMap.set(parentKey, list);
      }
    }

    // Ordenação interativa: mais recentes ou com mais respostas
    const groups = [...roots].reverse().map((root) => ({
      root,
      replies: repliesMap.get(root.id) || [],
    }));
    if (sortMode === 'active') {
      return [...groups].sort((a, b) => b.replies.length - a.replies.length);
    }
    return groups;
  }, [comments, sortMode]);

  const communityScore = album?.communityRating || 0;
  const communityTotalReviews = album?.totalReviews || 0;
  const communityScoreColor =
    communityTotalReviews > 0 && communityScore > 0
      ? getScoreColor(communityScore)
      : colors.primary;

  const coverUri =
    album?.cover_big ||
    album?.cover_medium ||
    album?.cover_xl ||
    String(paramCover || '');
  const releaseYear = album?.release_date ? String(album.release_date).slice(0, 4) : '';

  const renderCommentCard = useCallback(
    (c: AlbumCommunityComment, isReply = false) => {
      const isMine = Boolean(user?.id && c.userId === user.id);
      const isMyUsername =
        authProfile?.username &&
        c.authorUsername.toLowerCase() === authProfile.username.toLowerCase();
      const authorRoute = isMyUsername
        ? '/(tabs)/profile'
        : `/user/${c.authorUsername}`;

      return (
        <View
          key={c.id}
          style={[
            isReply ? styles.replyCard : styles.commentCard,
            {
              backgroundColor: isDark
                ? isReply
                  ? 'rgba(255, 255, 255, 0.05)'
                  : 'rgba(15, 15, 20, 0.42)'
                : isReply
                  ? 'rgba(255, 255, 255, 0.52)'
                  : 'rgba(255, 255, 255, 0.68)',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(9, 9, 11, 0.10)',
            },
          ]}
        >
          <View style={styles.commentHeader}>
            <TouchableOpacity
              style={styles.commentAuthorRow}
              onPress={() => router.push(authorRoute as any)}
              activeOpacity={0.8}
            >
              <CoverImage
                uri={c.authorAvatar}
                style={isReply ? styles.replyAvatar : styles.commentAvatar}
                fallbackType="artist"
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.authorTitleRow}>
                  <Text
                    style={[styles.authorName, { color: colors.foreground }]}
                    numberOfLines={1}
                  >
                    {c.authorName}
                  </Text>
                  <Text
                    style={[styles.authorHandle, { color: colors.mutedForeground }]}
                    numberOfLines={1}
                  >
                    @{c.authorUsername}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
            <Text style={[styles.commentTime, { color: colors.mutedForeground }]}>
              {c.timeAgo}
              {c.isEdited ? ` • ${tr('editado')}` : ''}
            </Text>
          </View>

          <TranslatableUserText
            text={c.content}
            compact
            renderContent={(displayText) => (
              <Text style={[styles.commentContent, { color: colors.foreground }]}>
                {renderFormattedMentions(displayText, colors.primary, colors.foreground)}
              </Text>
            )}
          />

          <View style={styles.commentActionsRow}>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic(6);
                handleStartReply(c);
              }}
              style={[
                styles.commentActionBtn,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' },
              ]}
              activeOpacity={0.75}
            >
              <CornerDownRight size={11} color={colors.mutedForeground} />
              <Text style={[styles.commentActionText, { color: colors.mutedForeground }]}>
                {tr('Responder')}
              </Text>
            </TouchableOpacity>

            {isMine && (
              <>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic(6);
                    handleStartEdit(c);
                  }}
                  style={[
                    styles.commentActionBtn,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' },
                  ]}
                  activeOpacity={0.75}
                >
                  <Pencil size={11} color={colors.mutedForeground} />
                  <Text
                    style={[styles.commentActionText, { color: colors.mutedForeground }]}
                  >
                    {tr('Editar')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic(8);
                    handleDelete(c.id);
                  }}
                  disabled={deletingCommentId === c.id}
                  style={[
                    styles.commentActionBtn,
                    { backgroundColor: `${colors.destructive}12` },
                  ]}
                  activeOpacity={0.75}
                >
                  {deletingCommentId === c.id ? (
                    <ActivityIndicator size="small" color={colors.destructive} />
                  ) : (
                    <>
                      <Trash2 size={11} color={colors.destructive} />
                      <Text
                        style={[styles.commentActionText, { color: colors.destructive }]}
                      >
                        {tr('Excluir')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      );
    },
    [
      user?.id,
      authProfile?.username,
      isDark,
      colors,
      deletingCommentId,
      handleStartReply,
      handleStartEdit,
      handleDelete,
      triggerHaptic,
      tr,
    ]
  );

  const renderThreadItem = useCallback(
    ({ item }: { item: CommentThreadGroup }) => (
      <View style={styles.threadBlock}>
        {renderCommentCard(item.root, false)}
        {item.replies.length > 0 && (
          <View
            style={[
              styles.repliesContainer,
              { borderLeftColor: `${colors.primary}45` },
            ]}
          >
            {item.replies.map((reply) => renderCommentCard(reply, true))}
          </View>
        )}
      </View>
    ),
    [renderCommentCard, colors.primary]
  );

  const keyExtractor = useCallback((item: CommentThreadGroup) => item.root.id, []);

  const compactHeroHeader = (
    <View>
      {/* Hero Compacto (usa o fundo ambiente contínuo da tela inteira, sem linha de corte) */}
      <View style={styles.compactHeroWrapper}>

        <View
          style={[
            styles.compactHeroContent,
            { paddingTop: Math.max(insets.top + 52, 62) },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => album?.id && router.push(`/album/${album.id}` as any)}
            style={styles.compactCoverShadow}
          >
            <CoverImage
              uri={coverUri}
              style={styles.compactCover}
              quality="medium"
              albumTitle={album?.title}
              albumArtist={album?.artist?.name}
            />
          </TouchableOpacity>

          <View style={styles.compactHeroInfo}>
            <View
              style={[
                styles.communityBadge,
                {
                  backgroundColor: isDark
                    ? 'rgba(15, 15, 20, 0.44)'
                    : 'rgba(255, 255, 255, 0.72)',
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.14)'
                    : 'rgba(9, 9, 11, 0.10)',
                },
              ]}
            >
              <Users size={10} color={colors.primary} />
              <Text style={[styles.communityBadgeText, { color: colors.primary }]}>
                {tr('COMUNIDADE DO ÁLBUM')}
              </Text>
            </View>

            <Text
              style={[
                styles.compactAlbumTitle,
                {
                  color: colors.foreground,
                  textShadowColor: isDark
                    ? 'rgba(0, 0, 0, 0.65)'
                    : 'rgba(255, 255, 255, 0.85)',
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 6,
                },
              ]}
            >
              {album?.title || String(paramTitle || 'Álbum')}
            </Text>

            <Text
              style={[
                styles.compactAlbumArtist,
                {
                  color: isDark
                    ? 'rgba(250, 250, 250, 0.86)'
                    : 'rgba(9, 9, 11, 0.78)',
                  textShadowColor: isDark
                    ? 'rgba(0, 0, 0, 0.55)'
                    : 'rgba(255, 255, 255, 0.8)',
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 4,
                },
              ]}
            >
              {album?.artist?.name || String(paramArtist || 'Artista')}
              {releaseYear ? ` • ${releaseYear}` : ''}
              {album?.genreName ? ` • ${album.genreName}` : ''}
            </Text>

            <View style={styles.compactStatsRow}>
              <View
                style={[
                  styles.compactStatPill,
                  {
                    backgroundColor: isDark
                      ? 'rgba(15, 15, 20, 0.48)'
                      : 'rgba(255, 255, 255, 0.72)',
                    borderColor: isDark
                      ? 'rgba(255, 255, 255, 0.14)'
                      : 'rgba(9, 9, 11, 0.10)',
                  },
                ]}
              >
                <MessageSquare size={11} color={colors.primary} />
                <Text style={[styles.compactStatText, { color: colors.foreground }]}>
                  {comments.length}{' '}
                  {comments.length === 1 ? tr('comentário') : tr('comentários')}
                </Text>
              </View>
              <View
                style={[
                  styles.compactStatPill,
                  {
                    backgroundColor: isDark
                      ? 'rgba(15, 15, 20, 0.48)'
                      : 'rgba(255, 255, 255, 0.72)',
                    borderColor: isDark
                      ? 'rgba(255, 255, 255, 0.14)'
                      : 'rgba(9, 9, 11, 0.10)',
                  },
                ]}
              >
                <Users size={11} color={colors.primary} />
                <Text style={[styles.compactStatText, { color: colors.foreground }]}>
                  {t('communities.members', { count: membersCount })}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Botão Tornar-se Membro da Comunidade */}
        <View style={styles.membershipRow}>
          <TouchableOpacity
            onPress={handleToggleMembership}
            disabled={isTogglingMember}
            activeOpacity={0.85}
            style={[
              styles.membershipBtn,
              isMember
                ? {
                    backgroundColor: isDark
                      ? 'rgba(16, 185, 129, 0.16)'
                      : 'rgba(255, 255, 255, 0.72)',
                    borderColor: isDark
                      ? 'rgba(16, 185, 129, 0.45)'
                      : 'rgba(5, 150, 105, 0.42)',
                  }
                : {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
              isTogglingMember && { opacity: 0.65 },
            ]}
          >
            {isTogglingMember ? (
              <ActivityIndicator
                size="small"
                color={isMember ? (isDark ? colors.emerald : '#047857') : '#fff'}
              />
            ) : isMember ? (
              <UserCheck size={14} color={isDark ? colors.emerald : '#047857'} />
            ) : (
              <UserPlus size={14} color="#fff" />
            )}
            <Text
              style={[
                styles.membershipBtnText,
                { color: isMember ? (isDark ? colors.emerald : '#047857') : '#fff' },
              ]}
            >
              {isMember ? tr('Membro da comunidade') : tr('Tornar-se membro')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Card Nota da Comunidade (minimalista e clicável para avaliar) */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          triggerHaptic(6);
          if (album?.id || albumId) {
            router.push(`/album/${album?.id || albumId}` as any);
          }
        }}
        style={[
          styles.communityScoreCard,
          {
            backgroundColor: isDark
              ? 'rgba(15, 15, 20, 0.44)'
              : 'rgba(255, 255, 255, 0.72)',
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(9, 9, 11, 0.10)',
          },
        ]}
      >
        <View
          style={[
            styles.communityScoreCircle,
            {
              backgroundColor: `${communityScoreColor}14`,
              borderColor: communityScoreColor,
            },
          ]}
        >
          <Text style={[styles.communityScoreText, { color: communityScoreColor }]}>
            {communityTotalReviews > 0 ? formatRating(communityScore) : '—'}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.communityScoreLabel, { color: colors.foreground }]}>
            {tr('Nota da comunidade')}
          </Text>
          <Text style={[styles.communityScoreSub, { color: colors.mutedForeground }]}>
            {communityTotalReviews > 0
              ? tr(`Baseada em ${communityTotalReviews} ${
                  communityTotalReviews === 1 ? 'avaliação' : 'avaliações'
                }`)
              : tr('Seja o primeiro a avaliar este álbum')}
          </Text>
        </View>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: `${colors.primary}16`,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
            {tr('Avaliar')}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Cabeçalho da Discussão + Filtro interativo */}
      <View style={styles.discussionHeadingRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <MessageSquare size={14} color={colors.primary} />
          <Text style={[styles.discussionHeading, { color: colors.foreground }]}>
            {tr('Discussão')}
          </Text>
        </View>
        <View
          style={[
            styles.sortPillsWrap,
            {
              backgroundColor: isDark
                ? 'rgba(15, 15, 20, 0.44)'
                : 'rgba(255, 255, 255, 0.60)',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(9, 9, 11, 0.10)',
            },
          ]}
        >
          {(['recent', 'active'] as const).map((mode) => {
            const active = sortMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                onPress={() => {
                  triggerHaptic(6);
                  setSortMode(mode);
                }}
                activeOpacity={0.8}
                style={[
                  styles.sortPill,
                  active && {
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.14)'
                      : 'rgba(255, 255, 255, 0.92)',
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: active ? '800' : '600',
                    color: active ? colors.foreground : colors.mutedForeground,
                  }}
                >
                  {mode === 'recent' ? tr('Recentes') : tr('Populares')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );

  const ambientCoverUri = coverUri
    ? optimizeCoverUrl(coverUri, 'thumb') || coverUri
    : undefined;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      {/* Fundo ambiente contínuo com a cor principal do álbum em toda a tela */}
      {Boolean(ambientCoverUri) && (
        <View
          pointerEvents="none"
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
              opacity: isDark ? 0.72 : 0.8,
              transform: [{ scale: 1.35 }],
            }}
            contentFit="cover"
            blurRadius={Platform.OS === 'android' ? 42 : 78}
            cachePolicy="memory-disk"
            allowDownscaling
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(9,9,11,0.22)', 'rgba(9,9,11,0.48)', 'rgba(9,9,11,0.68)']
                : ['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0.58)']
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

      {/* Barra Superior Flutuante */}
      <View
        style={[styles.floatingHeaderBar, { top: Math.max(insets.top, 10) }]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={[
            styles.backCircleBtn,
            {
              backgroundColor: isDark
                ? 'rgba(15, 15, 20, 0.56)'
                : 'rgba(255, 255, 255, 0.80)',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(9, 9, 11, 0.12)',
            },
          ]}
          onPress={() => safeGoBack('/(tabs)/reviews')}
          activeOpacity={0.85}
          accessibilityLabel="Voltar"
        >
          <ArrowLeft size={18} color={isDark ? '#fff' : colors.foreground} />
        </TouchableOpacity>

        {Boolean(album?.id || albumId) && (
          <TouchableOpacity
            style={[
              styles.openAlbumPillBtn,
              {
                backgroundColor: isDark
                  ? 'rgba(15, 15, 20, 0.56)'
                  : 'rgba(255, 255, 255, 0.80)',
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.16)'
                  : 'rgba(9, 9, 11, 0.12)',
              },
            ]}
            onPress={() => router.push(`/album/${album?.id || albumId}` as any)}
            activeOpacity={0.85}
          >
            <Disc size={13} color={isDark ? '#fff' : colors.foreground} />
            <Text
              style={[
                styles.openAlbumPillText,
                { color: isDark ? '#fff' : colors.foreground },
              ]}
            >
              {tr('Ver álbum')}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading && !album ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={threads}
          keyExtractor={keyExtractor}
          renderItem={renderThreadItem}
          ListHeaderComponent={compactHeroHeader}
          style={{ flex: 1 }}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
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
          ListEmptyComponent={
            isLoading ? (
              <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <MessageSquare size={32} color={colors.mutedForeground} />
                <Text
                  style={[styles.emptyTitle, { color: colors.foreground }]}
                >
                  {communityExists
                    ? tr('Nenhum comentário ainda')
                    : tr('Iniciar discussão na comunidade')}
                </Text>
                <Text
                  style={[styles.emptySub, { color: colors.mutedForeground }]}
                >
                  {communityExists
                    ? tr('Compartilhe o que você achou deste álbum e comece a conversa com a comunidade!')
                    : tr('Esta comunidade ainda não foi iniciada. Envie o primeiro comentário abaixo para criar a comunidade oficial deste álbum!')}
                </Text>
              </View>
            )
          }
        />
      )}

      {/* Barra Fixa de Novo Comentário */}
      <View
        pointerEvents="box-none"
        style={[
          styles.composerOuter,
          {
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {mentionSuggestions.length > 0 && (
          <View
            style={[
              styles.mentionDropdown,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {mentionSuggestions.map((u) => (
              <TouchableOpacity
                key={u.id}
                onPress={() => handleSelectMention(u.username)}
                style={[styles.mentionRow, { borderBottomColor: colors.border }]}
                activeOpacity={0.8}
              >
                <CoverImage
                  uri={u.avatar}
                  style={styles.mentionAvatar}
                  fallbackType="artist"
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '700',
                      color: colors.foreground,
                    }}
                    numberOfLines={1}
                  >
                    {u.name}
                  </Text>
                  <Text
                    style={{ fontSize: 11, color: colors.primary }}
                    numberOfLines={1}
                  >
                    @{u.username}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {(replyingTo || editingComment) && (
          <View
            style={[
              styles.contextBanner,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                color: colors.foreground,
                flex: 1,
              }}
              numberOfLines={1}
            >
              {editingComment
                ? tr('Editando comentário')
                : t('feed.replyingTo', { author: `@${replyingTo?.authorUsername || ''}` })}
            </Text>
            <TouchableOpacity onPress={handleCancelContext} hitSlop={8}>
              <X size={14} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.composerRow}>
          <TextInput
            ref={inputRef}
            placeholder={tr('Comente sobre este álbum...')}
            placeholderTextColor={colors.mutedForeground}
            value={draftText}
            onChangeText={setDraftText}
            multiline
            maxLength={500}
            style={[
              styles.composerInput,
              {
                backgroundColor: isDark
                  ? 'rgba(24, 24, 27, 0.92)'
                  : 'rgba(255, 255, 255, 0.94)',
                borderColor: colors.border,
                color: colors.foreground,
                shadowOpacity: isDark ? 0.35 : 0.12,
              },
            ]}
          />
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={!draftText.trim() || isSubmitting}
            activeOpacity={0.85}
            style={[
              styles.sendBtn,
              {
                backgroundColor: draftText.trim()
                  ? colors.primary
                  : isDark
                    ? 'rgba(24, 24, 27, 0.92)'
                    : 'rgba(255, 255, 255, 0.94)',
                borderWidth: draftText.trim() ? 0 : 1,
                borderColor: colors.border,
                shadowOpacity: isDark ? 0.35 : 0.12,
                opacity: isSubmitting ? 0.65 : 1,
              },
            ]}
            accessibilityLabel={tr('Enviar comentário')}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Send
                size={16}
                color={draftText.trim() ? '#fff' : colors.mutedForeground}
              />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingHeaderBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 11, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  openAlbumPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 9, 11, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  openAlbumPillText: {
    color: '#fff',
    fontSize: 11.5,
    fontWeight: '700',
  },
  compactHeroWrapper: {
    width: '100%',
    overflow: 'hidden',
    paddingBottom: 14,
  },
  compactHeroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
  },
  compactCoverShadow: {
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  compactCover: {
    width: 88,
    height: 88,
    borderRadius: 14,
  },
  compactHeroInfo: {
    flex: 1,
    gap: 4,
  },
  communityBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  communityBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  compactAlbumTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  compactAlbumArtist: {
    fontSize: 12,
    fontWeight: '600',
  },
  compactStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  compactStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  compactStatText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  membershipRow: {
    paddingHorizontal: 14,
    marginTop: 12,
  },
  membershipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
  },
  membershipBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  communityScoreCard: {
    marginHorizontal: 14,
    marginBottom: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  communityScoreCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  communityScoreText: {
    fontSize: 15.5,
    fontWeight: '900',
  },
  communityScoreLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  communityScoreSub: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  discussionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 12,
  },
  discussionHeading: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  sortPillsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    gap: 2,
  },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  listContent: {
    paddingBottom: 24,
  },
  threadBlock: {
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  commentCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 9,
  },
  replyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    gap: 7,
  },
  repliesContainer: {
    marginLeft: 16,
    paddingLeft: 10,
    borderLeftWidth: 1.5,
    marginTop: 8,
    gap: 8,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  commentAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  commentAvatar: {
    width: 32,
    height: 32,
    borderRadius: 999,
  },
  replyAvatar: {
    width: 24,
    height: 24,
    borderRadius: 999,
  },
  authorTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  authorName: {
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  authorHandle: {
    fontSize: 11,
    fontWeight: '600',
  },
  commentTime: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  commentContent: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  commentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  commentActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  commentActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    marginHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  composerOuter: {
    backgroundColor: 'transparent',
    paddingHorizontal: 14,
    paddingTop: 6,
    gap: 8,
  },
  mentionDropdown: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  mentionAvatar: {
    width: 26,
    height: 26,
    borderRadius: 999,
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 13.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 6,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 6,
  },
});
