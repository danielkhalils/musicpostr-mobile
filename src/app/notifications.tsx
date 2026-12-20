import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { showDynamicToast } from '@/context/ToastContext';
import { showConfirmDialog } from '@/context/ConfirmModalContext';
import {
  AtSign,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckSquare,
  Crown,
  Disc,
  Flame,
  Headphones,
  Heart,
  ListMusic,
  MessageCircle,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { PageHeader } from '@/components/PageHeader';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  deduplicateNotifications,
  dismissNotification,
  dismissNotifications,
  fetchUserNotifications,
  getCachedUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type AppNotificationCategory,
  type AppNotificationItem,
} from '@/services/notifications.service';
import { AppEvents } from '@/services/storage';
import { safeGoBack } from '@/utils/navigation';

const MUSICPOSTR_ICON = require('../../assets/icon_transparent_96x96.png');
const PAGE_SIZE = 10;

type FilterTab = 'all' | 'social' | 'music' | 'security';

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'Agora';
  if (diffMin < 60) return `${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d`;
  return new Date(iso).toLocaleDateString();
}

export default function NotificationsScreen() {
  const { colors } = useAppTheme();
  const { user, profile } = useAuth();
  const { settings, t, tr, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();

  const [notifications, setNotifications] = useState<AppNotificationItem[]>(
    () => getCachedUserNotifications(user?.id) ?? []
  );
  const [loading, setLoading] = useState(
    () => !(getCachedUserNotifications(user?.id)?.length)
  );
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [systemModalNotif, setSystemModalNotif] = useState<AppNotificationItem | null>(null);

  const loadNotifications = useCallback(async (forceRefresh = false) => {
    if (!user?.id) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    try {
      const list = await fetchUserNotifications(user.id, profile, { forceRefresh });
      setNotifications(deduplicateNotifications(list));
    } finally {
      setLoading(false);
    }
  }, [user?.id, profile]);

  useEffect(() => {
    const unsubNotif = AppEvents.on('musicpostr:notifications-updated', () => {
      void loadNotifications(true);
    });
    const unsubSettings = AppEvents.on('musicpostr:settings-updated', () => {
      void loadNotifications(true);
    });
    return () => {
      unsubNotif();
      unsubSettings();
    };
  }, [loadNotifications]);

  useFocusEffect(
    useCallback(() => {
      void loadNotifications(false);
    }, [loadNotifications])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setVisibleCount(PAGE_SIZE);
    await loadNotifications(true);
    setRefreshing(false);
  }, [loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredList = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'security') {
      return notifications.filter(
        (n) => n.category === 'security' || n.category === 'system'
      );
    }
    return notifications.filter((n) => n.category === (filter as AppNotificationCategory));
  }, [notifications, filter]);

  const paginatedList = useMemo(
    () => filteredList.slice(0, visibleCount),
    [filteredList, visibleCount]
  );

  const hasMore = visibleCount < filteredList.length;

  const handleLoadMore = useCallback(() => {
    if (!hasMore) return;
    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredList.length));
  }, [hasMore, filteredList.length]);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const toggleSelectId = useCallback((id: string) => {
    triggerHaptic(8);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [triggerHaptic]);

  const handleToggleSelectAll = useCallback(() => {
    triggerHaptic(10);
    const visibleIds = filteredList.map((n) => n.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  }, [filteredList, selectedIds, triggerHaptic]);

  const handleDeleteSingle = useCallback(
    async (item: AppNotificationItem) => {
      if (!user?.id) return;
      triggerHaptic(12);
      setNotifications((prev) => prev.filter((n) => n.id !== item.id));
      setSelectedIds((prev) => {
        if (!prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      await dismissNotification(user.id, item.id);
      showDynamicToast({
        title: tr('Notificação excluída'),
        type: 'info',
      });
    },
    [user?.id, triggerHaptic, tr]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!user?.id || selectedIds.size === 0) return;
    const idsToDelete = Array.from(selectedIds);
    const count = idsToDelete.length;

    const executeDelete = async () => {
      triggerHaptic(15);
      const idSet = new Set(idsToDelete);
      setNotifications((prev) => prev.filter((n) => !idSet.has(n.id)));
      exitSelectionMode();
      await dismissNotifications(user.id, idsToDelete);
      showDynamicToast({
        title:
          count === 1
            ? tr('Notificação excluída')
            : tr(`${count} notificações excluídas`),
        type: 'info',
      });
    };

    const title = tr('Excluir notificações');
    const message =
      count === 1
        ? tr('Deseja excluir a notificação selecionada?')
        : `${tr('Deseja excluir')} ${count} ${tr('notificações selecionadas')}?`;

    showConfirmDialog({
      title,
      message,
      confirmLabel: tr('Excluir'),
      cancelLabel: t('common.cancel'),
      destructive: true,
      onConfirm: executeDelete,
    });
  }, [user?.id, selectedIds, triggerHaptic, exitSelectionMode, tr, t]);

  const handlePressItem = async (item: AppNotificationItem) => {
    if (selectionMode) {
      toggleSelectId(item.id);
      return;
    }
    triggerHaptic(10);

    // Notificações da aplicação (sistema): abre apenas uma modal para confirmar leitura
    if (item.category === 'system' || item.type === 'welcome') {
      setSystemModalNotif(item);
      return;
    }

    if (user?.id && !item.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
      );
      await markNotificationAsRead(user.id, item.id);
    }
    if (!item.route) return;
    if (item.route.startsWith('/settings?section=')) {
      const section = item.route.split('section=')[1];
      router.push({ pathname: '/settings' as any, params: { section } });
      return;
    }
    router.push(item.route as any);
  };

  const handleConfirmSystemNotification = async () => {
    const target = systemModalNotif;
    setSystemModalNotif(null);
    if (!target) return;
    if (user?.id && !target.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === target.id ? { ...n, read: true } : n))
      );
      await markNotificationAsRead(user.id, target.id);
    }
  };

  const handleLongPressItem = (item: AppNotificationItem) => {
    triggerHaptic(15);
    setSelectionMode(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
  };

  const handleMarkAllRead = async () => {
    if (!user?.id || unreadCount === 0) return;
    triggerHaptic(15);
    const ids = notifications.map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await markAllNotificationsAsRead(user.id, ids);
  };

  const getBadgeMeta = (item: AppNotificationItem) => {
    switch (item.type) {
      case 'like':
        return {
          icon: <Heart size={11} color="#fff" fill="#fff" />,
          largeIcon: <Heart size={18} color={colors.rose} />,
          color: colors.rose,
          softBg: `${colors.rose}1A`,
        };
      case 'comment':
        return {
          icon: <MessageCircle size={11} color="#fff" />,
          largeIcon: <MessageCircle size={18} color={colors.primary} />,
          color: colors.primary,
          softBg: `${colors.primary}1A`,
        };
      case 'community':
        return {
          icon: <Users size={11} color="#fff" />,
          largeIcon: <Users size={18} color="#a855f7" />,
          color: '#a855f7',
          softBg: '#a855f720',
        };
      case 'follower':
        return {
          icon: <UserPlus size={11} color="#fff" />,
          largeIcon: <UserPlus size={18} color={colors.emerald} />,
          color: colors.emerald,
          softBg: `${colors.emerald}1A`,
        };
      case 'mention':
        return {
          icon: <AtSign size={11} color="#fff" />,
          largeIcon: <AtSign size={18} color={colors.amber} />,
          color: colors.amber,
          softBg: `${colors.amber}1A`,
        };
      case 'release':
        return {
          icon: <Disc size={11} color="#fff" />,
          largeIcon: <Disc size={18} color={colors.primary} />,
          color: colors.primary,
          softBg: `${colors.primary}1A`,
        };
      case 'award':
        return {
          icon: <Trophy size={11} color="#fff" />,
          largeIcon: <Trophy size={18} color="#eab308" />,
          color: '#eab308',
          softBg: 'rgba(234, 179, 8, 0.16)',
        };
      case 'followed_list':
        return {
          icon: <ListMusic size={11} color="#fff" />,
          largeIcon: <ListMusic size={18} color={colors.emerald} />,
          color: colors.emerald,
          softBg: `${colors.emerald}1A`,
        };
      case 'weekly_digest':
        return {
          icon: <Trophy size={11} color="#fff" />,
          largeIcon: <Trophy size={18} color={colors.amber} />,
          color: colors.amber,
          softBg: `${colors.amber}1A`,
        };
      case 'friend_review':
        return {
          icon: <Star size={11} color="#fff" fill="#fff" />,
          largeIcon: <Star size={18} color="#f59e0b" fill="#f59e0b" />,
          color: '#f59e0b',
          softBg: 'rgba(245, 158, 11, 0.16)',
        };
      case 'friend_listening':
        return {
          icon: <Headphones size={11} color="#fff" />,
          largeIcon: <Headphones size={18} color="#10b981" />,
          color: '#10b981',
          softBg: 'rgba(16, 185, 129, 0.16)',
        };
      case 'idol_trending':
        return {
          icon: <Flame size={11} color="#fff" />,
          largeIcon: <Flame size={18} color="#f97316" />,
          color: '#f97316',
          softBg: 'rgba(249, 115, 22, 0.16)',
        };
      case 'pro_vip':
        return {
          icon: <Crown size={11} color="#18181b" fill="#18181b" />,
          largeIcon: <Crown size={18} color="#f59e0b" fill="#f59e0b" />,
          color: '#f59e0b',
          softBg: 'rgba(251, 191, 36, 0.20)',
        };
      case 'security_login':
      case 'security_2fa':
      case 'security_suspicious':
        return {
          icon: <ShieldAlert size={11} color="#fff" />,
          largeIcon: <ShieldAlert size={18} color={colors.amber} />,
          color: colors.amber,
          softBg: `${colors.amber}1A`,
        };
      default:
        return {
          icon: <Sparkles size={11} color="#fff" />,
          largeIcon: <Sparkles size={18} color={colors.primary} />,
          color: colors.primary,
          softBg: `${colors.primary}1A`,
        };
    }
  };

  const renderLeadingVisual = (item: AppNotificationItem) => {
    const badge = getBadgeMeta(item);
    const hasPrimaryImage = Boolean(item.avatarUrl || item.artistNameForImage);
    const isCircle = item.avatarShape !== 'rounded';

    return (
      <View style={styles.leadingWrap}>
        {item.type === 'welcome' ? (
          <View
            style={[
              styles.avatarFrame,
              {
                borderRadius: 24,
                backgroundColor: `${colors.primary}1A`,
                borderColor: `${colors.primary}45`,
              },
            ]}
          >
            <Image
              source={MUSICPOSTR_ICON}
              style={{ width: 28, height: 28 }}
              contentFit="contain"
            />
          </View>
        ) : hasPrimaryImage ? (
          <View
            style={[
              styles.avatarFrame,
              {
                borderRadius: isCircle ? 24 : 13,
                borderColor:
                  item.type === 'community' || !item.read
                    ? `${badge.color}88`
                    : colors.border,
                backgroundColor: colors.secondary,
              },
            ]}
          >
            <CoverImage
              uri={item.avatarUrl}
              artistName={item.artistNameForImage}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: isCircle ? 24 : 12,
              }}
              fallbackType="artist"
              quality="thumb"
            />
          </View>
        ) : (
          <View
            style={[
              styles.avatarFrame,
              {
                borderRadius: 24,
                backgroundColor: badge.softBg,
                borderColor: `${badge.color}40`,
              },
            ]}
          >
            {badge.largeIcon}
          </View>
        )}

        {/* Selo do tipo de ação no canto inferior direito do avatar */}
        <View
          style={[
            styles.actionBadgeOverlay,
            {
              backgroundColor: badge.color,
              borderColor: item.read ? colors.card : colors.background,
            },
          ]}
        >
          {badge.icon}
        </View>
      </View>
    );
  };

  const filters: { key: FilterTab; label: string }[] = [
    { key: 'all', label: t('notifications.filter.all') },
    { key: 'social', label: t('notifications.filter.social') },
    { key: 'music', label: t('notifications.filter.music') },
    { key: 'security', label: t('notifications.filter.security') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <FlatList
        data={paginatedList}
        keyExtractor={(item) => item.id}
        initialNumToRender={PAGE_SIZE}
        maxToRenderPerBatch={PAGE_SIZE}
        windowSize={7}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS !== 'web'}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.25}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 24) + 20,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            <PageHeader
              title={t('notifications.title')}
              onBack={() => safeGoBack('/(tabs)')}
              backLabel={t('tabs.home')}
              rightAction={
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic(8);
                    router.push({
                      pathname: '/settings' as any,
                      params: { section: 'notifications' },
                    });
                  }}
                  activeOpacity={0.78}
                  accessibilityLabel={t('notifications.settingsShortcut')}
                  style={[
                    styles.headerSettingsBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Settings size={18} color={colors.foreground} />
                </TouchableOpacity>
              }
            />

            {!settings.pushNotifEnabled && (
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: '/settings' as any,
                    params: { section: 'notifications' },
                  })
                }
                activeOpacity={0.8}
                style={[
                  styles.pausedBanner,
                  {
                    backgroundColor: `${colors.amber}16`,
                    borderColor: `${colors.amber}45`,
                  },
                ]}
              >
                <BellOff size={16} color={colors.amber} />
                <Text style={[styles.pausedText, { color: colors.foreground }]}>
                  {t('notifications.pausedBanner')}
                </Text>
              </TouchableOpacity>
            )}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {filters.map((f) => {
                const active = filter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    onPress={() => {
                      triggerHaptic(8);
                      setFilter(f.key);
                      setVisibleCount(PAGE_SIZE);
                    }}
                    activeOpacity={0.78}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: active ? `${colors.primary}20` : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: active ? '800' : '600',
                        color: active ? colors.primary : colors.mutedForeground,
                      }}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                onPress={handleMarkAllRead}
                disabled={unreadCount === 0}
                activeOpacity={0.75}
                style={[
                  styles.actionChip,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: unreadCount === 0 ? 0.5 : 1,
                  },
                ]}
              >
                <CheckCheck size={14} color={colors.primary} />
                <Text style={[styles.actionChipText, { color: colors.foreground }]}>
                  {t('notifications.markAllRead')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  triggerHaptic(8);
                  if (selectionMode) {
                    exitSelectionMode();
                  } else {
                    setSelectionMode(true);
                  }
                }}
                disabled={filteredList.length === 0 && !selectionMode}
                activeOpacity={0.75}
                style={[
                  styles.actionChip,
                  {
                    backgroundColor: selectionMode ? `${colors.primary}20` : colors.card,
                    borderColor: selectionMode ? colors.primary : colors.border,
                    opacity: filteredList.length === 0 && !selectionMode ? 0.5 : 1,
                  },
                ]}
              >
                <CheckSquare
                  size={14}
                  color={selectionMode ? colors.primary : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.actionChipText,
                    { color: selectionMode ? colors.primary : colors.foreground },
                  ]}
                >
                  {selectionMode ? t('common.cancel') : tr('Selecionar')}
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {selectionMode && (
              <View
                style={[
                  styles.selectionBar,
                  {
                    backgroundColor: colors.card,
                    borderColor: `${colors.primary}45`,
                  },
                ]}
              >
                <View style={styles.selectionBarLeft}>
                  <TouchableOpacity
                    onPress={exitSelectionMode}
                    style={styles.selectionCloseBtn}
                    accessibilityLabel={t('common.cancel')}
                  >
                    <X size={16} color={colors.mutedForeground} />
                  </TouchableOpacity>
                  <Text style={[styles.selectionCountText, { color: colors.foreground }]}>
                    {selectedIds.size}{' '}
                    {selectedIds.size === 1 ? tr('selecionada') : tr('selecionadas')}
                  </Text>
                </View>

                <View style={styles.selectionBarRight}>
                  <TouchableOpacity
                    onPress={handleToggleSelectAll}
                    activeOpacity={0.75}
                    style={[
                      styles.selectionActionBtn,
                      { backgroundColor: colors.secondary, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.selectionActionText, { color: colors.foreground }]}>
                      {filteredList.length > 0 &&
                      filteredList.every((n) => selectedIds.has(n.id))
                        ? tr('Desmarcar')
                        : tr('Selecionar todas')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleDeleteSelected}
                    disabled={selectedIds.size === 0}
                    activeOpacity={0.78}
                    style={[
                      styles.selectionDeleteBtn,
                      {
                        backgroundColor:
                          selectedIds.size > 0
                            ? `${colors.destructive}1E`
                            : colors.secondary,
                        borderColor:
                          selectedIds.size > 0
                            ? `${colors.destructive}55`
                            : colors.border,
                        opacity: selectedIds.size === 0 ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Trash2 size={13} color={colors.destructive} />
                    <Text
                      style={[
                        styles.selectionActionText,
                        { color: colors.destructive },
                      ]}
                    >
                      {tr('Excluir')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Bell size={28} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                {t('notifications.emptyTitle')}
              </Text>
              <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                {t('notifications.emptySub')}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          hasMore ? (
            <View style={styles.loadMoreFooter}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const badge = getBadgeMeta(item);
          const hasRightThumb = Boolean(item.thumbnailUrl || item.thumbnailAlbumTitle);
          const isSelected = selectedIds.has(item.id);
          return (
            <TouchableOpacity
              onPress={() => void handlePressItem(item)}
              onLongPress={() => handleLongPressItem(item)}
              delayLongPress={280}
              activeOpacity={0.82}
              style={[
                styles.notifCard,
                {
                  backgroundColor: isSelected
                    ? `${colors.primary}16`
                    : item.read
                      ? colors.card
                      : `${colors.primary}0C`,
                  borderColor: isSelected
                    ? colors.primary
                    : item.read
                      ? `${colors.border}CC`
                      : `${colors.primary}38`,
                },
              ]}
            >
              {!item.read && !selectionMode && (
                <View
                  style={[
                    styles.unreadAccentBar,
                    { backgroundColor: colors.primary },
                  ]}
                />
              )}
              {selectionMode && (
                <View
                  style={[
                    styles.selectCheckbox,
                    {
                      backgroundColor: isSelected ? colors.primary : 'transparent',
                      borderColor: isSelected ? colors.primary : colors.mutedForeground,
                    },
                  ]}
                >
                  {isSelected && <Check size={13} color="#fff" strokeWidth={3} />}
                </View>
              )}

              {renderLeadingVisual(item)}

              <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                <View style={styles.notifTopRow}>
                  {item.contextLabel ? (
                    <>
                      <Text
                        style={[
                          styles.contextLabelMinimal,
                          { color: badge.color },
                        ]}
                        numberOfLines={1}
                      >
                        {item.contextLabel}
                      </Text>
                      <Text style={[styles.notifTimeDot, { color: colors.mutedForeground }]}>
                        •
                      </Text>
                    </>
                  ) : null}
                  <Text
                    style={[styles.notifTime, { color: colors.mutedForeground }]}
                    numberOfLines={1}
                  >
                    {tr(formatRelativeTime(item.createdAt))}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.notifTitle,
                    {
                      color: colors.foreground,
                      fontWeight: item.read ? '600' : '700',
                    },
                  ]}
                  numberOfLines={2}
                >
                  {item.title}
                </Text>

                <Text
                  style={[styles.notifBody, { color: colors.mutedForeground }]}
                  numberOfLines={2}
                >
                  {item.body}
                </Text>
              </View>

              {hasRightThumb ? (
                <View style={styles.rightMediaCol}>
                  <View
                    style={[
                      styles.thumbFrame,
                      {
                        borderColor:
                          item.type === 'community'
                            ? `${colors.primary}65`
                            : colors.border,
                        borderRadius: item.type === 'community' ? 24 : 11,
                        backgroundColor: colors.secondary,
                      },
                    ]}
                  >
                    <CoverImage
                      uri={item.thumbnailUrl}
                      albumTitle={item.thumbnailAlbumTitle}
                      albumArtist={item.thumbnailAlbumArtist}
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: item.type === 'community' ? 24 : 10,
                      }}
                      fallbackType="album"
                      quality="thumb"
                    />
                  </View>
                  {!item.read && (
                    <View
                      style={[
                        styles.unreadDotCorner,
                        {
                          backgroundColor: colors.primary,
                          borderColor: colors.card,
                        },
                      ]}
                    />
                  )}
                </View>
              ) : !item.read ? (
                <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
              ) : null}
            </TouchableOpacity>
          );
        }}
      />

      {/* Modal de confirmação de leitura para notificações da aplicação */}
      <Modal
        visible={Boolean(systemModalNotif)}
        transparent
        animationType="fade"
        onRequestClose={() => void handleConfirmSystemNotification()}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => void handleConfirmSystemNotification()}
        >
          <Pressable
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
            onPress={() => {}}
          >
            {systemModalNotif && (
              <>
                <View
                  style={[
                    styles.modalIconHalo,
                    {
                      backgroundColor: `${colors.primary}14`,
                      borderColor: `${colors.primary}30`,
                    },
                  ]}
                >
                  <Image
                    source={MUSICPOSTR_ICON}
                    style={styles.modalAppIcon}
                    contentFit="contain"
                  />
                </View>

                <View
                  style={[
                    styles.modalMetaPill,
                    {
                      backgroundColor: `${colors.primary}14`,
                    },
                  ]}
                >
                  <Text style={[styles.modalMetaText, { color: colors.primary }]}>
                    {systemModalNotif.contextLabel || 'Musicpostr'}
                    {' • '}
                    {tr(formatRelativeTime(systemModalNotif.createdAt))}
                  </Text>
                </View>

                <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                  {systemModalNotif.title}
                </Text>

                <Text style={[styles.modalBody, { color: colors.mutedForeground }]}>
                  {systemModalNotif.body}
                </Text>

                <View
                  style={[
                    styles.modalDivider,
                    { backgroundColor: colors.border },
                  ]}
                />

                <TouchableOpacity
                  onPress={() => void handleConfirmSystemNotification()}
                  activeOpacity={0.84}
                  style={[
                    styles.modalConfirmBtn,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Check size={16} color="#ffffff" strokeWidth={2.6} />
                  <Text style={styles.modalConfirmBtnText}>
                    {tr('Confirmar leitura')}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
    gap: 10,
  },
  headerWrap: {
    gap: 12,
    marginBottom: 6,
  },
  headerSettingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pausedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  pausedText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 15,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  unreadAccentBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  contextLabelMinimal: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  leadingWrap: {
    width: 48,
    height: 48,
    position: 'relative',
    flexShrink: 0,
  },
  avatarFrame: {
    width: 48,
    height: 48,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBadgeOverlay: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 5,
    flexWrap: 'nowrap',
  },
  notifTimeDot: {
    fontSize: 10,
    opacity: 0.7,
    flexShrink: 0,
  },
  contextPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    maxWidth: '72%',
  },
  contextPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  notifTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 18,
  },
  notifTime: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 0,
  },
  notifBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  rightMediaCol: {
    position: 'relative',
    flexShrink: 0,
  },
  thumbFrame: {
    width: 46,
    height: 46,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  unreadDotCorner: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  selectionBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  selectionCloseBtn: {
    padding: 4,
  },
  selectionCountText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  selectionBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectionActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  selectionDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  selectionActionText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  selectCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  singleDeleteBtn: {
    padding: 5,
    alignSelf: 'center',
    flexShrink: 0,
  },
  emptyBox: {
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  loadMoreFooter: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 26,
    borderWidth: 1,
    paddingTop: 26,
    paddingBottom: 20,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 10,
  },
  modalIconHalo: {
    width: 58,
    height: 58,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  modalAppIcon: {
    width: 34,
    height: 34,
  },
  modalMetaPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  modalMetaText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  modalBody: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  modalDivider: {
    width: '100%',
    height: 1,
    marginVertical: 6,
    opacity: 0.65,
  },
  modalConfirmBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 15,
  },
  modalConfirmBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
