import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Search, Trophy, Users } from 'lucide-react-native';
import { NavProfileAvatar } from '@/components/NavProfileAvatar';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { AppEvents } from '@/services/storage';

type TabRouteName = 'index' | 'reviews' | 'rankings' | 'artists' | 'profile';

interface FloatingBottomNavProps {
  activeTab?: TabRouteName;
}

export function FloatingBottomNav({ activeTab }: FloatingBottomNavProps) {
  const { colors, isDark } = useAppTheme();
  const { settings, t, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();
  const [expandAnim] = useState(() => new Animated.Value(1));
  const bottomOffset = Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10);

  const animateBar = (expanded: boolean) => {
    Animated.timing(expandAnim, {
      toValue: expanded ? 1 : 0,
      duration: settings.reduceMotion ? 0 : expanded ? 320 : 240,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  };

  useEffect(() => {
    const unsubCompact = AppEvents.on('musicpostr:tabbar-compact', () => {
      animateBar(false);
    });
    const unsubExpand = AppEvents.on('musicpostr:tabbar-expand', () => {
      animateBar(true);
    });
    return () => {
      unsubCompact();
      unsubExpand();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.reduceMotion]);

  const barHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [46, 68],
  });

  const barHorizontalInset = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [46, 14],
  });

  const barPaddingHorizontal = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [6, 10],
  });

  const labelOpacity = expandAnim.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0, 1],
  });

  const labelHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 14],
  });

  const labelMarginTop = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 2],
  });

  const iconPillHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [32, 30],
  });

  const iconPillWidth = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [34, 42],
  });

  const items: { key: TabRouteName; label: string; href: string }[] = [
    { key: 'index', label: t('tabs.home'), href: '/(tabs)' },
    { key: 'reviews', label: t('tabs.communities'), href: '/(tabs)/reviews' },
    { key: 'rankings', label: t('tabs.rankings'), href: '/(tabs)/rankings' },
    { key: 'artists', label: t('tabs.search'), href: '/(tabs)/artists' },
    { key: 'profile', label: t('tabs.profile'), href: '/(tabs)/profile' },
  ];

  const renderIcon = (key: TabRouteName, color: string, isFocused: boolean) => {
    switch (key) {
      case 'index':
        return <Home size={20} color={color} fill={isFocused ? color : 'transparent'} />;
      case 'reviews':
        return <Users size={20} color={color} strokeWidth={isFocused ? 2.5 : 2} />;
      case 'rankings':
        return <Trophy size={20} color={color} fill={isFocused ? color : 'transparent'} />;
      case 'artists':
        return <Search size={20} color={color} strokeWidth={isFocused ? 2.6 : 2} />;
      case 'profile':
        return <NavProfileAvatar isFocused={isFocused} color={color} />;
    }
  };

  return (
    <Animated.View
      style={[
        styles.floatingBottomBar,
        {
          height: barHeight,
          left: barHorizontalInset,
          right: barHorizontalInset,
          paddingHorizontal: barPaddingHorizontal,
          bottom: bottomOffset,
          backgroundColor: isDark
            ? 'rgba(24, 24, 27, 0.94)'
            : 'rgba(255, 255, 255, 0.94)',
          borderColor: colors.border,
          shadowColor: '#000',
          shadowOpacity: isDark ? 0.4 : 0.12,
        },
      ]}
    >
      {items.map((item) => {
        const isFocused = activeTab === item.key;
        const color = isFocused ? colors.primary : colors.mutedForeground;
        return (
          <TouchableOpacity
            key={item.key}
            onPress={() => {
              triggerHaptic(8);
              router.replace(item.href as any);
            }}
            style={styles.floatingBarItem}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={item.label}
          >
            <Animated.View
              style={[
                styles.floatingBarIconWrap,
                { width: iconPillWidth, height: iconPillHeight },
                isFocused && {
                  backgroundColor: isDark
                    ? 'rgba(139, 92, 246, 0.22)'
                    : 'rgba(139, 92, 246, 0.14)',
                },
              ]}
            >
              {renderIcon(item.key, color, isFocused)}
            </Animated.View>
            <Animated.View
              style={{
                height: labelHeight,
                marginTop: labelMarginTop,
                opacity: labelOpacity,
                overflow: 'hidden',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Animated.Text
                numberOfLines={1}
                style={[
                  styles.floatingBarLabel,
                  {
                    color,
                    fontWeight: isFocused ? '800' : '600',
                  },
                ]}
              >
                {item.label}
              </Animated.Text>
            </Animated.View>
          </TouchableOpacity>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floatingBottomBar: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 12,
    zIndex: 25,
  },
  floatingBarItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 2,
  },
  floatingBarIconWrap: {
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  floatingBarLabel: {
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: -0.1,
    textAlign: 'center',
  },
});
