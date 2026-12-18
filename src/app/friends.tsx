import React, { useState, useEffect, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Ban,
  Check,
  MoreVertical,
  User,
  UserMinus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { safeGoBack } from '@/utils/navigation';
import { showDynamicToast } from '@/context/ToastContext';
import { INFINITE_PAGE_SIZE, isNearScrollBottom } from '@/utils/pagination';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '@/components/PageHeader';
import { CoverImage } from '@/components/CoverImage';
import { SmoothModal } from '@/components/SmoothModal';
import {
  notifyCatalogUpdated,
  subscribeAlbumsUpdated,
} from '@/services/musicBrainz.service';
import {
  type FriendProfileRecord,
  type FriendRequestRecord,
  acceptFriendRequest,
  blockUser,
  getPendingFriendRequests,
  getUserFriends,
  removeOrCancelFriendship,
} from '@/services/profile.service';
import {
  getMutedUsernamesFromSettings,
  syncMutedUserInSettings,
} from '@/services/settings.service';

export default function FriendsScreen() {
  const { username } = useLocalSearchParams<{ username?: string }>();
  const isVisiting = Boolean(username);
  const { colors } = useAppTheme();
  const { t, tr } = useSettings();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [friends, setFriends] = useState<FriendProfileRecord[]>([]);
  const [pendingRequests, setPendingRequests] = useState<FriendRequestRecord[]>([]);
  const [mutedUsernames, setMutedUsernames] = useState<Set<string>>(new Set());
  const [selectedFriend, setSelectedFriend] = useState<FriendProfileRecord | null>(null);
  const [processingRequesterId, setProcessingRequesterId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(INFINITE_PAGE_SIZE);

  const loadData = useCallback(async () => {
    if (isVisiting && username) {
      const data = await getUserFriends({ username });
      setFriends(data);
      setPendingRequests([]);
    } else if (user) {
      const [friendsData, pendingData, mutedSet] = await Promise.all([
        getUserFriends({ userId: user.id }),
        getPendingFriendRequests(user.id),
        getMutedUsernamesFromSettings(user.id),
      ]);
      setFriends(friendsData);
      setPendingRequests(pendingData);
      setMutedUsernames(mutedSet);
    } else {
      setFriends([]);
      setPendingRequests([]);
      setMutedUsernames(new Set());
    }
  }, [isVisiting, username, user]);

  useEffect(() => {
    loadData();
    const unsubscribe = subscribeAlbumsUpdated(() => {
      loadData();
    });
    return () => {
      unsubscribe();
    };
  }, [loadData]);

  const handleAcceptRequest = async (req: FriendRequestRecord) => {
    if (!user?.id || processingRequesterId) return;
    setProcessingRequesterId(req.requesterId);
    try {
      const ok = await acceptFriendRequest(user.id, req.requesterId);
      if (ok) {
        await loadData();
        showDynamicToast({
          title: tr('Solicitação aceita'),
          subtitle: `@${req.username}`,
          type: 'success',
        });
      }
    } finally {
      setProcessingRequesterId(null);
    }
  };

  const handleDeclineRequest = async (req: FriendRequestRecord) => {
    if (!user?.id || processingRequesterId) return;
    setProcessingRequesterId(req.requesterId);
    try {
      const ok = await removeOrCancelFriendship(user.id, req.requesterId);
      if (ok) {
        setPendingRequests((prev) =>
          prev.filter((r) => r.requesterId !== req.requesterId)
        );
        showDynamicToast({
          title: tr('Solicitação recusada'),
          subtitle: `@${req.username}`,
          type: 'info',
        });
      }
    } finally {
      setProcessingRequesterId(null);
    }
  };

  const confirmDestructive = (
    title: string,
    message: string,
    confirmText: string,
    onConfirm: () => void
  ) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) {
        onConfirm();
      }
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: confirmText, style: 'destructive', onPress: onConfirm },
    ]);
  };

  const handleToggleMuteFriend = async (friend: FriendProfileRecord) => {
    if (!user?.id) return;
    const clean = friend.username.trim().replace(/^@+/, '').toLowerCase();
    const currentlyMuted = mutedUsernames.has(clean);
    setSelectedFriend(null);
    await syncMutedUserInSettings(user.id, friend.username, !currentlyMuted);
    setMutedUsernames((prev) => {
      const next = new Set(prev);
      if (currentlyMuted) next.delete(clean);
      else next.add(clean);
      return next;
    });
    notifyCatalogUpdated();
    showDynamicToast({
      title: currentlyMuted ? tr('Usuário reativado') : tr('Usuário silenciado'),
      subtitle: `@${friend.username}`,
      type: currentlyMuted ? 'success' : 'info',
    });
  };

  const handleRemoveFriend = (friend: FriendProfileRecord) => {
    if (!user?.id) return;
    setSelectedFriend(null);
    confirmDestructive(
      'Remover amigo',
      `Deseja remover @${friend.username} da sua lista de amigos?`,
      'Remover',
      async () => {
        const ok = await removeOrCancelFriendship(user.id, friend.id);
        if (ok) {
          setFriends((prev) => prev.filter((f) => f.id !== friend.id));
          showDynamicToast({
            title: tr('Amigo removido'),
            subtitle: `@${friend.username}`,
            type: 'info',
          });
        }
      }
    );
  };

  const handleBlockFriend = (friend: FriendProfileRecord) => {
    if (!user?.id) return;
    setSelectedFriend(null);
    confirmDestructive(
      `Bloquear @${friend.username}?`,
      `Ao bloquear @${friend.username}, a amizade será removida e suas avaliações ficarão ocultas.`,
      'Bloquear',
      async () => {
        const ok = await blockUser(user.id, friend.id, friend.username);
        if (ok) {
          setFriends((prev) => prev.filter((f) => f.id !== friend.id));
          showDynamicToast({
            title: tr('Usuário bloqueado'),
            subtitle: `@${friend.username}`,
            type: 'info',
          });
        }
      }
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.container,
          { paddingTop: Math.max(insets.top, 16) },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          if (visibleCount < friends.length && isNearScrollBottom(e)) {
            setVisibleCount((prev) => Math.min(friends.length, prev + INFINITE_PAGE_SIZE));
          }
        }}
      >
        <PageHeader
          title={isVisiting ? `${t('friends.title')} (@${username})` : t('friends.title')}
          subtitle={t('friends.subtitle')}
          onBack={() => safeGoBack('/(tabs)/profile')}
          backLabel={t('settings.backToProfile')}
        />

        {!isVisiting && pendingRequests.length > 0 && (
          <View style={{ gap: 10 }}>
            <Text
              style={{
                fontSize: 13,
                fontWeight: '800',
                color: colors.foreground,
              }}
            >
              {tr(`Solicitações pendentes (${pendingRequests.length})`)}
            </Text>
            {pendingRequests.map((req) => {
              const isBusy = processingRequesterId === req.requesterId;
              return (
                <View
                  key={req.id}
                  style={[
                    styles.friendCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: `${colors.primary}45`,
                    },
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => router.push(`/user/${req.username}` as any)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
                    activeOpacity={0.8}
                  >
                    <CoverImage
                      uri={req.avatar}
                      style={styles.avatar}
                      fallbackType="artist"
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '800',
                          color: colors.foreground,
                        }}
                        numberOfLines={1}
                      >
                        {req.name}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: colors.primary,
                        }}
                        numberOfLines={1}
                      >
                        @{req.username}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity
                      onPress={() => handleAcceptRequest(req)}
                      disabled={isBusy}
                      style={[
                        styles.reqActionBtn,
                        { backgroundColor: colors.primary, borderColor: colors.primary },
                      ]}
                      accessibilityLabel="Aceitar solicitação"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Check size={15} color="#fff" />
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDeclineRequest(req)}
                      disabled={isBusy}
                      style={[
                        styles.reqActionBtn,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                      accessibilityLabel="Recusar solicitação"
                    >
                      <X size={15} color={colors.foreground} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <View style={{ gap: 12 }}>
          {friends.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Users size={34} color={colors.mutedForeground} />
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '800',
                  color: colors.foreground,
                  textAlign: 'center',
                }}
              >
                {isVisiting
                  ? tr(`@${username} ainda não adicionou amigos`)
                  : tr('Você ainda não tem amigos conectados')}
              </Text>
              <Text
                style={{
                  fontSize: 12.5,
                  color: colors.mutedForeground,
                  textAlign: 'center',
                }}
              >
                {tr('Explore perfis na aba Comunidades e toque em Adicionar amigo para acompanhar as avaliações deles na tela inicial.')}
              </Text>
            </View>
          ) : (
            friends.slice(0, visibleCount).map((friend) => (
            <View
              key={friend.id}
              style={[
                styles.friendCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <CoverImage
                uri={friend.avatar}
                style={styles.avatar}
                fallbackType="artist"
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '800',
                    color: colors.foreground,
                  }}
                >
                  {friend.name}
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: colors.primary,
                  }}
                >
                  @{friend.username}
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: colors.mutedForeground,
                  }}
                >
                  {friend.reviewsCount === 1
                    ? tr('1 avaliação publicada')
                    : tr(`${friend.reviewsCount} avaliações publicadas`)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => router.push(`/user/${friend.username}` as any)}
                style={[
                  styles.profileBtn,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: colors.foreground,
                  }}
                >
                  {tr('Ver Perfil')}
                </Text>
              </TouchableOpacity>
              {!isVisiting && user && (
                <TouchableOpacity
                  onPress={() => setSelectedFriend(friend)}
                  style={[
                    styles.moreBtn,
                    {
                      backgroundColor: colors.secondary,
                      borderColor: colors.border,
                    },
                  ]}
                  activeOpacity={0.8}
                  accessibilityLabel={`Opções para ${friend.username}`}
                >
                  <MoreVertical size={15} color={colors.foreground} />
                </TouchableOpacity>
              )}
            </View>
          ))
          )}
        </View>
      </ScrollView>

      <SmoothModal
        visible={Boolean(selectedFriend)}
        onClose={() => setSelectedFriend(null)}
        variant="sheet"
      >
        {selectedFriend && (() => {
          const clean = selectedFriend.username.trim().replace(/^@+/, '').toLowerCase();
          const isMuted = mutedUsernames.has(clean);
          return (
            <View
              style={[
                styles.optionsSheet,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  paddingBottom: insets.bottom > 0 ? insets.bottom + 14 : 22,
                },
              ]}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.foreground }]}>
                  @{selectedFriend.username}
                </Text>
                <TouchableOpacity
                  onPress={() => setSelectedFriend(null)}
                  style={[styles.sheetCloseBtn, { backgroundColor: colors.secondary }]}
                >
                  <X size={16} color={colors.foreground} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => {
                  const target = selectedFriend.username;
                  setSelectedFriend(null);
                  router.push(`/user/${target}` as any);
                }}
                style={[
                  styles.optionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                <User size={16} color={colors.primary} />
                <Text style={[styles.optionLabel, { color: colors.foreground }]}>
                  {tr('Ver perfil')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleToggleMuteFriend(selectedFriend)}
                style={[
                  styles.optionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                {isMuted ? (
                  <Volume2 size={16} color={colors.primary} />
                ) : (
                  <VolumeX size={16} color={colors.mutedForeground} />
                )}
                <Text style={[styles.optionLabel, { color: colors.foreground }]}>
                  {isMuted ? tr('Reativar usuário') : tr('Silenciar usuário')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleRemoveFriend(selectedFriend)}
                style={[
                  styles.optionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                <UserMinus size={16} color={colors.destructive} />
                <Text style={[styles.optionLabel, { color: colors.destructive }]}>
                  {tr('Remover amigo')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleBlockFriend(selectedFriend)}
                style={[
                  styles.optionRow,
                  { backgroundColor: colors.secondary, borderColor: colors.border },
                ]}
                activeOpacity={0.8}
              >
                <Ban size={16} color={colors.destructive} />
                <Text style={[styles.optionLabel, { color: colors.destructive }]}>
                  {tr('Bloquear usuário')}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })()}
      </SmoothModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 36,
    gap: 14,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerBlock: {
    gap: 4,
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '900',
  },
  pageSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 999,
  },
  profileBtn: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 8,
  },
  moreBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 10,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(150, 150, 150, 0.4)',
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  sheetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 13,
    borderWidth: 1,
  },
  optionLabel: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
