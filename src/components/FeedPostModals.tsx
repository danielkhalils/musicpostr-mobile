import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Check,
  CornerDownRight,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import {
  notifyCatalogUpdated,
  type FeedPostItem,
} from '@/services/musicBrainz.service';
import { updateFeedPostCommentInSupabase } from '@/services/catalog.service';
import {
  searchUsersByUsername,
  type UserSearchResult,
} from '@/services/profile.service';
import { CoverImage } from './CoverImage';
import { TranslatableUserText } from './TranslatableUserText';
import { KeyboardAwareSheetModal } from './KeyboardAwareSheetModal';
import { ShareableReviewCard } from './ShareableReviewCard';
import { SmoothModal } from './SmoothModal';

type FeedCommentRecord = FeedPostItem['comments'][number];

function MentionHighlightedText({
  text,
  textColor,
  mentionColor,
  onPressMention,
}: {
  text: string;
  textColor: string;
  mentionColor: string;
  onPressMention: (username: string) => void;
}) {
  const parts = text.split(/(@[a-zA-Z0-9_.]+)/g);
  return (
    <Text
      style={{
        fontSize: 13,
        color: textColor,
        opacity: 0.92,
        marginTop: 3,
        lineHeight: 18,
      }}
    >
      {parts.map((part, idx) => {
        if (/^@[a-zA-Z0-9_.]+$/.test(part)) {
          const handle = part.slice(1);
          return (
            <Text
              key={`${part}-${idx}`}
              style={{ color: mentionColor, fontWeight: '800' }}
              onPress={() => onPressMention(handle)}
            >
              {part}
            </Text>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </Text>
  );
}

interface FeedCommentInputProps {
  postId: string;
  avatarUrl?: string;
  colors: ReturnType<typeof useAppTheme>['colors'];
  replyingTo: { commentId: string; author: string } | null;
  editingComment: { commentId: string; text: string } | null;
  onCancelMode: () => void;
  onAddComment: (
    postId: string,
    text: string,
    parentCommentId?: string
  ) => Promise<boolean>;
  onSaveEdit: (commentId: string, text: string) => Promise<boolean>;
  onCommentPosted?: () => void;
}

function FeedCommentInput({
  postId,
  avatarUrl,
  colors,
  replyingTo,
  editingComment,
  onCancelMode,
  onAddComment,
  onSaveEdit,
  onCommentPosted,
}: FeedCommentInputProps) {
  const [text, setText] = useState('');
  const { tr } = useSettings();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionSuggestions, setMentionSuggestions] = useState<UserSearchResult[]>([]);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (editingComment) {
      setText(editingComment.text);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [editingComment]);

  useEffect(() => {
    if (replyingTo) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [replyingTo]);

  useEffect(() => {
    if (mentionQuery === null) {
      setMentionSuggestions([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const results = await searchUsersByUsername(mentionQuery, 5);
      if (active) setMentionSuggestions(results);
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [mentionQuery]);

  const handleChangeText = (value: string) => {
    setText(value);
    const match = value.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const handleSelectMention = (username: string) => {
    const updated = text.replace(/(?:^|\s)@([a-zA-Z0-9_.]*)$/, (full) => {
      const leadingSpace = full.startsWith(' ') ? ' ' : '';
      return `${leadingSpace}@${username} `;
    });
    setText(updated);
    setMentionQuery(null);
    setMentionSuggestions([]);
    inputRef.current?.focus();
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || isSubmitting) return;
    setIsSubmitting(true);
    try {
      let ok = false;
      if (editingComment) {
        ok = await onSaveEdit(editingComment.commentId, trimmed);
      } else {
        ok = await onAddComment(postId, trimmed, replyingTo?.commentId);
      }
      if (ok) {
        setText('');
        setMentionQuery(null);
        setMentionSuggestions([]);
        onCancelMode();
        onCommentPosted?.();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      {(replyingTo || editingComment) && (
        <View
          style={[
            styles.modeBanner,
            { backgroundColor: colors.secondary, borderColor: colors.border },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            {editingComment ? (
              <Pencil size={12} color={colors.primary} />
            ) : (
              <CornerDownRight size={12} color={colors.primary} />
            )}
            <Text
              style={{ fontSize: 11.5, fontWeight: '700', color: colors.foreground, flex: 1 }}
              numberOfLines={1}
            >
              {editingComment
                ? 'Editando seu comentário'
                : `Respondendo a ${replyingTo?.author}`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              if (editingComment) setText('');
              onCancelMode();
            }}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <X size={14} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>
      )}

      {mentionSuggestions.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
        >
          {mentionSuggestions.map((u) => (
            <TouchableOpacity
              key={u.id}
              onPress={() => handleSelectMention(u.username)}
              activeOpacity={0.8}
              style={[
                styles.mentionChip,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
            >
              <CoverImage
                uri={u.avatar}
                style={styles.mentionChipAvatar}
                fallbackType="artist"
              />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary }}>
                @{u.username}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <View style={styles.commentInputRow}>
        <CoverImage
          uri={avatarUrl}
          style={styles.commentInputUserAvatar}
          fallbackType="artist"
        />
        <TextInput
          ref={inputRef}
          placeholder={
            editingComment
              ? tr('Edite seu comentário...')
              : replyingTo
                ? `${tr('Responder')} ${replyingTo.author}...`
                : tr('Adicione um comentário... (use @ para marcar)')
          }
          placeholderTextColor={colors.mutedForeground}
          value={text}
          onChangeText={handleChangeText}
          editable={!isSubmitting}
          multiline
          maxLength={500}
          returnKeyType="send"
          blurOnSubmit={false}
          onSubmitEditing={handleSend}
          style={[
            styles.commentInput,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              color: colors.foreground,
              opacity: isSubmitting ? 0.7 : 1,
            },
          ]}
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            {
              backgroundColor:
                text.trim() && !isSubmitting
                  ? colors.primary
                  : `${colors.primary}66`,
            },
          ]}
          onPress={handleSend}
          activeOpacity={0.85}
          disabled={!text.trim() || isSubmitting}
          accessibilityLabel={editingComment ? tr('Salvar edição') : tr('Enviar comentário')}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : editingComment ? (
            <Check size={16} color="#fff" />
          ) : (
            <Send size={15} color="#fff" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

export interface FeedCommentsModalProps {
  post: FeedPostItem | null;
  currentUserId?: string;
  currentUsername?: string;
  currentUserAvatar?: string;
  deletingCommentId: string | null;
  onClose: () => void;
  onAddComment: (
    postId: string,
    text: string,
    parentCommentId?: string
  ) => Promise<boolean>;
  onEditComment?: (
    postId: string,
    commentId: string,
    text: string
  ) => Promise<boolean>;
  onDeleteComment: (postId: string, commentId: string) => void;
}

export function FeedCommentsModal({
  post,
  currentUserId,
  currentUsername,
  currentUserAvatar,
  deletingCommentId,
  onClose,
  onAddComment,
  onEditComment,
  onDeleteComment,
}: FeedCommentsModalProps) {
  const { colors } = useAppTheme();
  const { tr } = useSettings();
  const commentsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [cachedPost, setCachedPost] = useState<FeedPostItem | null>(post);
  const [replyingTo, setReplyingTo] = useState<{
    commentId: string;
    author: string;
  } | null>(null);
  const [editingComment, setEditingComment] = useState<{
    commentId: string;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (post) {
      setCachedPost(post);
    } else {
      setReplyingTo(null);
      setEditingComment(null);
    }
  }, [post]);
  const activePost = post ?? cachedPost;

  const { topLevelComments, repliesByParent } = useMemo(() => {
    const all = activePost?.comments || [];
    const byId = new Set(all.map((c) => c.id));
    const top: FeedCommentRecord[] = [];
    const replies = new Map<string, FeedCommentRecord[]>();

    for (const c of all) {
      if (c.parentCommentId && byId.has(c.parentCommentId)) {
        const list = replies.get(c.parentCommentId) || [];
        list.push(c);
        replies.set(c.parentCommentId, list);
      } else {
        top.push(c);
      }
    }
    return { topLevelComments: top, repliesByParent: replies };
  }, [activePost?.comments]);

  const handleSaveEdit = async (commentId: string, newText: string): Promise<boolean> => {
    if (!activePost) return false;
    if (onEditComment) {
      return onEditComment(activePost.id, commentId, newText);
    }
    const ok = await updateFeedPostCommentInSupabase(commentId, newText);
    if (ok) {
      notifyCatalogUpdated();
    }
    return ok;
  };

  const handlePressMention = (username: string) => {
    onClose();
    router.push(`/user/${username}` as any);
  };

  const renderCommentBubble = (
    comment: FeedCommentRecord,
    isReply: boolean,
    rootParentId: string
  ) => {
    if (!activePost) return null;
    const isPostOwner = Boolean(
      currentUserId &&
        ((activePost.userId && activePost.userId === currentUserId) ||
          (currentUsername &&
            activePost.friendUsername.toLowerCase() ===
              currentUsername.toLowerCase()))
    );
    const isCommentAuthor = Boolean(
      currentUserId && comment.userId && comment.userId === currentUserId
    );
    const canDeleteComment = isPostOwner || isCommentAuthor;
    const isDeletingThis = deletingCommentId === comment.id;

    return (
      <View
        key={comment.id}
        style={[
          styles.commentItem,
          isReply && styles.replyCommentItem,
          {
            backgroundColor: colors.secondary,
            borderColor: colors.border,
          },
        ]}
      >
        <CoverImage
          uri={comment.avatar}
          style={isReply ? styles.replyAvatar : styles.commentAvatar}
          fallbackType="artist"
        />
        <View style={{ flex: 1 }}>
          <View style={styles.commentHeader}>
            <Text
              style={{
                fontSize: isReply ? 12 : 12.5,
                fontWeight: '800',
                color: colors.foreground,
                flex: 1,
              }}
              numberOfLines={1}
            >
              {comment.author}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 10.5, color: colors.mutedForeground }}>
                {comment.time}
              </Text>
              {isCommentAuthor && (
                <TouchableOpacity
                  onPress={() => {
                    setReplyingTo(null);
                    setEditingComment({ commentId: comment.id, text: comment.text });
                  }}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityLabel="Editar comentário"
                >
                  <Pencil size={12.5} color={colors.mutedForeground} />
                </TouchableOpacity>
              )}
              {canDeleteComment && (
                <TouchableOpacity
                  onPress={() => onDeleteComment(activePost.id, comment.id)}
                  disabled={isDeletingThis}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={{ opacity: isDeletingThis ? 0.6 : 1 }}
                  accessibilityLabel="Excluir comentário"
                >
                  {isDeletingThis ? (
                    <ActivityIndicator size="small" color={colors.mutedForeground} />
                  ) : (
                    <Trash2 size={13} color={colors.mutedForeground} />
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>

          <TranslatableUserText
            text={comment.text}
            compact
            renderContent={(displayText) => (
              <MentionHighlightedText
                text={displayText}
                textColor={colors.foreground}
                mentionColor={colors.primary}
                onPressMention={handlePressMention}
              />
            )}
          />

          <View style={styles.commentActionsRow}>
            <TouchableOpacity
              onPress={() => {
                setEditingComment(null);
                setReplyingTo({
                  commentId: rootParentId,
                  author: comment.author,
                });
              }}
              activeOpacity={0.7}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <CornerDownRight size={11} color={colors.mutedForeground} />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: colors.mutedForeground,
                }}
              >
                {tr('Responder')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAwareSheetModal
      visible={Boolean(post)}
      onClose={onClose}
      backgroundColor={colors.card}
      borderColor={colors.border}
      maxHeightRatio={0.86}
    >
      {({ maxSheetHeight }) =>
        activePost ? (
          <View style={{ gap: 10 }}>
            <View style={styles.sheetModalHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.sheetModalTitle, { color: colors.foreground }]}
                >
                  {tr(`Comentários (${activePost.comments.length})`)}
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    color: colors.mutedForeground,
                    marginTop: 2,
                  }}
                  numberOfLines={1}
                >
                  @{activePost.friendUsername} • {activePost.albumTitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.sheetCloseBtn}
                accessibilityLabel="Fechar comentários"
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={commentsScrollRef}
              style={{ maxHeight: Math.max(150, maxSheetHeight - 155) }}
              contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
            >
              {activePost.comments.length === 0 ? (
                <View style={styles.emptyCommentsBox}>
                  <MessageSquare
                    size={26}
                    color={colors.mutedForeground}
                    style={{ opacity: 0.55 }}
                  />
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '700',
                      color: colors.foreground,
                      textAlign: 'center',
                    }}
                  >
                    {tr('Nenhum comentário ainda')}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      color: colors.mutedForeground,
                      textAlign: 'center',
                    }}
                  >
                    {tr('Seja o primeiro a comentar nesta publicação!')}
                  </Text>
                </View>
              ) : (
                topLevelComments.map((comment) => {
                  const replies = repliesByParent.get(comment.id) || [];
                  return (
                    <View key={comment.id} style={{ gap: 6 }}>
                      {renderCommentBubble(comment, false, comment.id)}
                      {replies.length > 0 && (
                        <View
                          style={[
                            styles.repliesThreadContainer,
                            { borderLeftColor: `${colors.primary}40` },
                          ]}
                        >
                          {replies.map((reply) =>
                            renderCommentBubble(reply, true, comment.id)
                          )}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </ScrollView>

            <View
              style={[
                styles.commentsFooterBar,
                { borderTopColor: colors.border },
              ]}
            >
              <FeedCommentInput
                postId={activePost.id}
                avatarUrl={currentUserAvatar || ''}
                colors={colors}
                replyingTo={replyingTo}
                editingComment={editingComment}
                onCancelMode={() => {
                  setReplyingTo(null);
                  setEditingComment(null);
                }}
                onAddComment={onAddComment}
                onSaveEdit={handleSaveEdit}
                onCommentPosted={() => {
                  setTimeout(() => {
                    commentsScrollRef.current?.scrollToEnd({ animated: true });
                  }, 80);
                }}
              />
            </View>
          </View>
        ) : null
      }
    </KeyboardAwareSheetModal>
  );
}

export interface FeedShareModalProps {
  post: FeedPostItem | null;
  onClose: () => void;
}

export function FeedShareModal({ post, onClose }: FeedShareModalProps) {
  const { colors } = useAppTheme();
  const { tr } = useSettings();
  const insets = useSafeAreaInsets();
  const [cachedPost, setCachedPost] = useState<FeedPostItem | null>(post);
  useEffect(() => {
    if (post) {
      setCachedPost(post);
    }
  }, [post]);
  const activePost = post ?? cachedPost;

  return (
    <SmoothModal visible={Boolean(post)} onClose={onClose} variant="sheet">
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
            <Text
              style={[styles.sheetModalTitle, { color: colors.foreground }]}
            >
              {activePost?.activityType === 'review' || !activePost?.activityType
                ? tr('Compartilhar Nota')
                : tr('Compartilhar Atividade')}
            </Text>
            {activePost && (
              <Text
                style={{
                  fontSize: 12,
                  color: colors.mutedForeground,
                  marginTop: 2,
                }}
                numberOfLines={1}
              >
                {activePost.activityType === 'follow_idol' ||
                activePost.activityType === 'superfan'
                  ? activePost.albumTitle
                  : `${activePost.albumTitle} • ${activePost.artistName}`}
              </Text>
            )}
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={styles.sheetCloseBtn}
            accessibilityLabel="Fechar"
          >
            <X size={18} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>

        {activePost && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: 540 }}
            contentContainerStyle={{ paddingVertical: 4 }}
          >
            <ShareableReviewCard
              albumTitle={activePost.albumTitle}
              artistName={activePost.artistName}
              albumCover={activePost.albumCover}
              rating={activePost.rating}
              comment={activePost.comment}
              favoriteTrack={activePost.favoriteTrack}
              username={activePost.friendUsername}
              userName={activePost.friendName}
              userAvatar={activePost.friendAvatar}
              activityType={activePost.activityType || 'review'}
            />
          </ScrollView>
        )}
      </View>
    </SmoothModal>
  );
}

const styles = StyleSheet.create({
  commentItem: {
    flexDirection: 'row',
    gap: 9,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  replyCommentItem: {
    padding: 8,
    borderRadius: 11,
  },
  replyAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  repliesThreadContainer: {
    marginLeft: 18,
    paddingLeft: 10,
    borderLeftWidth: 2,
    gap: 6,
  },
  commentActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 5,
  },
  modeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  mentionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  mentionChipAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  commentAvatar: {
    width: 30,
    height: 30,
    borderRadius: 999,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyCommentsBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 6,
  },
  commentsFooterBar: {
    borderTopWidth: 1,
    paddingTop: 10,
  },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  commentInputUserAvatar: {
    width: 34,
    height: 34,
    borderRadius: 999,
    marginBottom: 3,
  },
  commentInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 96,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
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
});
