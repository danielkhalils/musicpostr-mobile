import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { CornerDownRight, MessageSquare, Send, X } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { FeedPostCard } from '@/components/FeedPostCard';
import { PageHeader } from '@/components/PageHeader';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  addFeedPostCommentInSupabase,
  deleteFeedPostCommentInSupabase,
  ensureFeedPostInSupabase,
  toggleFeedPostLikeInSupabase,
} from '@/services/catalog.service';
import { type FeedPostItem } from '@/services/musicBrainz.service';
import { supabase } from '@/services/supabase';
import { formatSocialDate } from '@/utils/date';
import { safeGoBack } from '@/utils/navigation';

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const { user, profile } = useAuth();
  const { settings, tr, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();

  const [post, setPost] = useState<FeedPostItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; author: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPost = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: row, error } = await supabase
        .from('feed_posts')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error || !row) {
        setPost(null);
        return;
      }

      const [likesRes, commentsRes] = await Promise.all([
        supabase
          .from('feed_post_likes')
          .select('user_id')
          .eq('post_id', id),
        supabase
          .from('feed_post_comments')
          .select('*')
          .eq('post_id', id)
          .order('created_at', { ascending: true }),
      ]);

      const likesList = Array.isArray(likesRes.data) ? likesRes.data : [];
      const isLiked = Boolean(user?.id && likesList.some((l: any) => l.user_id === user.id));
      const comments = (Array.isArray(commentsRes.data) ? commentsRes.data : []).map((c: any) => ({
        id: String(c.id),
        userId: c.user_id ? String(c.user_id) : undefined,
        parentCommentId: c.parent_comment_id ? String(c.parent_comment_id) : undefined,
        isEdited: Boolean(c.is_edited),
        author: c.author || 'Usuário',
        avatar: c.avatar || '',
        text: c.text || '',
        time: formatSocialDate(c.created_at),
      }));

      setPost({
        id: String(row.id),
        userId: row.user_id ? String(row.user_id) : undefined,
        reviewId: row.review_id ? String(row.review_id) : undefined,
        activityType: row.activity_type || 'review',
        friendName: row.friend_name || 'Usuário',
        friendUsername: row.friend_username || 'user',
        friendAvatar: row.friend_avatar || '',
        albumTitle: row.album_title || '',
        artistName: row.artist_name || '',
        albumCover: row.album_cover || '',
        albumId: row.album_id ? String(row.album_id) : '',
        artistId: row.artist_id ? String(row.artist_id) : undefined,
        rating: Number(row.rating || 0),
        comment: row.comment || '',
        favoriteTrack: row.favorite_track || undefined,
        timeAgo: formatSocialDate(row.created_at),
        likesCount: likesList.length,
        isLiked,
        isEdited: Boolean(row.is_edited),
        comments,
      });
    } finally {
      setLoading(false);
    }
  }, [id, user?.id]);

  useEffect(() => {
    void loadPost();
  }, [loadPost]);

  const handleToggleLike = async () => {
    if (!post || !user?.id) return;
    if (post.userId === user.id) return;
    triggerHaptic(12);
    const prevLiked = post.isLiked;
    setPost((prev) =>
      prev
        ? {
            ...prev,
            isLiked: !prevLiked,
            likesCount: Math.max(0, prevLiked ? prev.likesCount - 1 : prev.likesCount + 1),
          }
        : prev
    );
    await toggleFeedPostLikeInSupabase(post.id, user.id, prevLiked);
  };

  const handleSendComment = async () => {
    const text = commentText.trim();
    if (!text || !post || !user?.id || submitting) return;
    setSubmitting(true);
    try {
      const realPostId = await ensureFeedPostInSupabase(post);
      if (!realPostId) return;
      const authorName = profile?.full_name || profile?.username || 'Usuário';
      const created = await addFeedPostCommentInSupabase({
        postId: realPostId,
        userId: user.id,
        author: authorName,
        avatar: profile?.avatar_url || '',
        text,
        parentCommentId: replyingTo?.id,
      });
      if (created) {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                comments: [...prev.comments, created],
              }
            : prev
        );
        setCommentText('');
        setReplyingTo(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!post || !user?.id) return;
    const ok = await deleteFeedPostCommentInSupabase(commentId);
    if (ok) {
      setPost((prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.filter((c) => c.id !== commentId),
            }
          : prev
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 24) + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <PageHeader
          title={tr('Publicação')}
          onBack={() => safeGoBack('/notifications')}
          backLabel={tr('Voltar')}
        />

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : !post ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              {tr('Publicação não encontrada ou removida.')}
            </Text>
          </View>
        ) : (
          <>
            <FeedPostCard
              item={post}
              cardMode={settings.activityCardMode}
              isCommentsOpen
              commentsCount={post.comments.length}
              onPressAuthor={() =>
                router.push(
                  post.userId === user?.id
                    ? ('/(tabs)/profile' as any)
                    : (`/user/${post.friendUsername}` as any)
                )
              }
              onPressTarget={() =>
                router.push(
                  post.activityType === 'follow_idol' || post.activityType === 'superfan'
                    ? (`/artist/${post.artistId || ''}` as any)
                    : (`/album/${post.albumId}` as any)
                )
              }
              onToggleLike={() => void handleToggleLike()}
            />

            {/* Comentários já abertos */}
            <View
              style={[
                styles.commentsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.commentsHeader}>
                <MessageSquare size={16} color={colors.primary} />
                <Text style={[styles.commentsTitle, { color: colors.foreground }]}>
                  {tr(`Comentários (${post.comments.length})`)}
                </Text>
              </View>

              {post.comments.length === 0 ? (
                <Text style={[styles.noCommentsText, { color: colors.mutedForeground }]}>
                  {tr('Nenhum comentário ainda. Seja o primeiro a comentar!')}
                </Text>
              ) : (
                <View style={styles.commentsList}>
                  {post.comments.map((c) => {
                    const isMine = Boolean(user?.id && c.userId === user.id);
                    return (
                      <View
                        key={c.id}
                        style={[
                          styles.commentRow,
                          c.parentCommentId && styles.replyRow,
                          { borderBottomColor: colors.border },
                        ]}
                      >
                        <CoverImage
                          uri={c.avatar}
                          style={styles.commentAvatar}
                          fallbackType="artist"
                          quality="thumb"
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                          <View style={styles.commentMetaRow}>
                            <Text style={[styles.commentAuthor, { color: colors.foreground }]}>
                              {c.author}
                            </Text>
                            <Text style={[styles.commentTime, { color: colors.mutedForeground }]}>
                              {c.time}
                            </Text>
                          </View>
                          <Text style={[styles.commentBody, { color: colors.foreground }]}>
                            {c.text}
                          </Text>
                          <View style={styles.commentActionsRow}>
                            <TouchableOpacity
                              onPress={() => setReplyingTo({ id: c.id, author: c.author })}
                            >
                              <Text style={[styles.commentActionText, { color: colors.primary }]}>
                                {tr('Responder')}
                              </Text>
                            </TouchableOpacity>
                            {isMine && (
                              <TouchableOpacity onPress={() => void handleDeleteComment(c.id)}>
                                <Text
                                  style={[
                                    styles.commentActionText,
                                    { color: colors.destructive },
                                  ]}
                                >
                                  {tr('Excluir')}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {replyingTo && (
                <View
                  style={[
                    styles.replyBanner,
                    { backgroundColor: colors.secondary, borderColor: colors.border },
                  ]}
                >
                  <CornerDownRight size={13} color={colors.primary} />
                  <Text
                    style={{ flex: 1, fontSize: 12, color: colors.foreground }}
                    numberOfLines={1}
                  >
                    {tr('Respondendo a')} {replyingTo.author}
                  </Text>
                  <TouchableOpacity onPress={() => setReplyingTo(null)}>
                    <X size={14} color={colors.mutedForeground} />
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.inputRow}>
                <TextInput
                  value={commentText}
                  onChangeText={setCommentText}
                  placeholder={tr('Escreva um comentário...')}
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
                <TouchableOpacity
                  onPress={() => void handleSendComment()}
                  disabled={!commentText.trim() || submitting}
                  style={[
                    styles.sendBtn,
                    {
                      backgroundColor: colors.primary,
                      opacity: !commentText.trim() || submitting ? 0.5 : 1,
                    },
                  ]}
                >
                  <Send size={16} color="#ffffff" />
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 14, gap: 14 },
  centerBox: { paddingVertical: 60, alignItems: 'center', justifyContent: 'center' },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13.5, fontWeight: '600' },
  commentsCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  commentsHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentsTitle: { fontSize: 14, fontWeight: '800' },
  noCommentsText: { fontSize: 12.5, paddingVertical: 6 },
  commentsList: { gap: 10 },
  commentRow: {
    flexDirection: 'row',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  replyRow: { marginLeft: 24 },
  commentAvatar: { width: 32, height: 32, borderRadius: 16 },
  commentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  commentAuthor: { fontSize: 12.5, fontWeight: '700' },
  commentTime: { fontSize: 11 },
  commentBody: { fontSize: 13, lineHeight: 18 },
  commentActionsRow: { flexDirection: 'row', gap: 12, marginTop: 2 },
  commentActionText: { fontSize: 11.5, fontWeight: '700' },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
