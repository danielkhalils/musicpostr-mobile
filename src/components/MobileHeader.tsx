import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useHeaderVisibility } from '@/context/HeaderVisibilityContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { getUnreadNotificationsCount } from '@/services/notifications.service';
import { AppEvents } from '@/services/storage';

interface MobileHeaderProps {
  showNotificationsButton?: boolean;
}

export function MobileHeader({ showNotificationsButton = false }: MobileHeaderProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { isHeaderVisible } = useHeaderVisibility();
  const { user, profile } = useAuth();
  const { settings, tr, triggerHaptic } = useSettings();
  const [anim] = useState(() => new Animated.Value(1));
  const [unreadCount, setUnreadCount] = useState(0);

  const headerHeight = Math.max(insets.top, 10) + 42;

  const refreshUnread = useCallback(async () => {
    if (!showNotificationsButton || !user?.id) {
      setUnreadCount(0);
      return;
    }
    try {
      const count = await getUnreadNotificationsCount(user.id, profile);
      setUnreadCount(count);
    } catch {
      // ignore
    }
  }, [showNotificationsButton, user?.id, profile]);

  useEffect(() => {
    void refreshUnread();
    if (!showNotificationsButton) return;
    const unsubNotif = AppEvents.on('musicpostr:notifications-updated', () => {
      void refreshUnread();
    });
    const unsubSettings = AppEvents.on('musicpostr:settings-updated', () => {
      void refreshUnread();
    });
    return () => {
      unsubNotif();
      unsubSettings();
    };
  }, [refreshUnread, showNotificationsButton]);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: isHeaderVisible ? 1 : 0,
      duration: settings.reduceMotion ? 0 : 180,
      useNativeDriver: false,
    }).start();
  }, [isHeaderVisible, anim, settings.reduceMotion]);

  const height = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, headerHeight],
  });

  const opacity = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <Animated.View
      style={[
        styles.headerContainer,
        {
          height,
          opacity,
          paddingTop: Math.max(insets.top, 10),
          backgroundColor: colors.background,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.sideSlot} />

        <View style={styles.brandRow}>
          <Image
            source={require('@/assets/icon_transparent_96x96.png')}
            style={styles.brandLogoImg}
            contentFit="contain"
          />
          <Text style={[styles.brandText, { color: colors.foreground }]}>
            MUSICPOSTR
          </Text>
        </View>

        <View style={[styles.sideSlot, styles.rightSlot]}>
          {showNotificationsButton ? (
            <TouchableOpacity
              onPress={() => {
                triggerHaptic(10);
                router.push('/notifications' as any);
              }}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={tr('Notificações')}
              style={[
                styles.bellButton,
                {
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                },
              ]}
            >
              <Bell size={18} color={colors.foreground} />
              {unreadCount > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.rose }]}>
                  <Text style={styles.badgeText}>
                    {unreadCount > 9 ? '9+' : String(unreadCount)}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    paddingBottom: 6,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideSlot: {
    width: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  rightSlot: {
    alignItems: 'flex-end',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  brandLogoImg: {
    width: 28,
    height: 28,
  },
  brandText: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  bellButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 9.5,
    fontWeight: '900',
  },
});
