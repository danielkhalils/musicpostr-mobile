import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Tabs } from "expo-router";
import { Home, Search, Trophy, Users } from "lucide-react-native";
import { NavProfileAvatar } from "@/components/NavProfileAvatar";
import { useAppTheme } from "@/context/ThemeContext";
import { useSettings } from "@/context/SettingsContext";
import { AppEvents } from "@/services/storage";

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

function FloatingTabsBar({ state, descriptors, navigateToTab, insets }: TabBarProps) {
  const { colors, isDark } = useAppTheme();
  const { settings, triggerHaptic } = useSettings();
  const lastTapRef = useRef<Record<string, number>>({});
  const isExpandedRef = useRef(true);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const [expandAnim] = useState(() => new Animated.Value(1));
  const bottomOffset = Math.max(insets.bottom, Platform.OS === "ios" ? 14 : 10);

  const animateBar = (expanded: boolean) => {
    if (isExpandedRef.current === expanded) return;
    isExpandedRef.current = expanded;
    animRef.current?.stop();
    const duration = settings.reduceMotion
      ? 0
      : Platform.OS === "android"
        ? 140
        : expanded
          ? 280
          : 200;
    const anim = Animated.timing(expandAnim, {
      toValue: expanded ? 1 : 0,
      duration,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    });
    animRef.current = anim;
    anim.start();
  };

  useEffect(() => {
    const unsubCompact = AppEvents.on("musicpostr:tabbar-compact", () => {
      animateBar(false);
    });
    const unsubExpand = AppEvents.on("musicpostr:tabbar-expand", () => {
      animateBar(true);
    });
    return () => {
      unsubCompact();
      unsubExpand();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.reduceMotion]);

  // Sempre expande suavemente ao trocar de aba
  useEffect(() => {
    animateBar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index]);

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
            ? "rgba(24, 24, 27, 0.94)"
            : "rgba(255, 255, 255, 0.94)",
          borderColor: colors.border,
          shadowColor: "#000",
          shadowOpacity: isDark ? 0.4 : 0.12,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        if ((options as any).href === null || route.name === "feed") {
          return null;
        }

        const isFocused = state.index === index;
        const color = isFocused ? colors.primary : colors.mutedForeground;

        const label =
          options.title !== undefined
            ? options.title
            : options.tabBarLabel !== undefined
            ? (options.tabBarLabel as string)
            : route.name;

        const onPress = () => {
          const now = Date.now();
          const lastTap = lastTapRef.current[route.name] || 0;
          lastTapRef.current[route.name] = now;

          if (!isFocused) {
            triggerHaptic(8);
            navigateToTab(route.key);
          }

          if (now - lastTap < 450) {
            triggerHaptic(12);
            lastTapRef.current[route.name] = 0;
            animateBar(true);
            AppEvents.emit(`musicpostr:tab-scroll-top:${route.name}`);
          }
        };

        const renderIcon = () => {
          switch (route.name) {
            case "index":
              return (
                <Home
                  size={20}
                  color={color}
                  fill={isFocused ? color : "transparent"}
                />
              );
            case "reviews":
              return (
                <Users
                  size={20}
                  color={color}
                  strokeWidth={isFocused ? 2.5 : 2}
                />
              );
            case "rankings":
              return (
                <Trophy
                  size={20}
                  color={color}
                  fill={isFocused ? color : "transparent"}
                />
              );
            case "artists":
              return (
                <Search
                  size={20}
                  color={color}
                  strokeWidth={isFocused ? 2.6 : 2}
                />
              );
            case "profile":
              return <NavProfileAvatar isFocused={isFocused} color={color} />;
            default:
              return (
                <Home
                  size={20}
                  color={color}
                  fill={isFocused ? color : "transparent"}
                />
              );
          }
        };

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.floatingBarItem}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel || label}
            testID={options.tabBarButtonTestID}
          >
            <Animated.View
              style={[
                styles.floatingBarIconWrap,
                { width: iconPillWidth, height: iconPillHeight },
                isFocused && {
                  backgroundColor: isDark
                    ? "rgba(139, 92, 246, 0.22)"
                    : "rgba(139, 92, 246, 0.14)",
                },
              ]}
            >
              {renderIcon()}
            </Animated.View>
            <Animated.View
              style={{
                height: labelHeight,
                marginTop: labelMarginTop,
                opacity: labelOpacity,
                overflow: "hidden",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Animated.Text
                numberOfLines={1}
                style={[
                  styles.floatingBarLabel,
                  {
                    color,
                    fontWeight: isFocused ? "800" : "600",
                  },
                ]}
              >
                {label}
              </Animated.Text>
            </Animated.View>
          </TouchableOpacity>
        );
      })}
    </Animated.View>
  );
}

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const { settings, t } = useSettings();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        tabBar={(props) => <FloatingTabsBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: "fade",
          transitionSpec: {
            animation: "timing",
            config: {
              duration: settings.reduceMotion ? 1 : 150,
            },
          },
          lazy: true,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t("tabs.home"),
          }}
        />
        <Tabs.Screen
          name="reviews"
          options={{
            title: t("tabs.communities"),
          }}
        />
        <Tabs.Screen
          name="rankings"
          options={{
            title: t("tabs.rankings"),
          }}
        />
        <Tabs.Screen
          name="artists"
          options={{
            title: t("tabs.search"),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: t("tabs.profile"),
          }}
        />
        <Tabs.Screen
          name="feed"
          options={{
            href: null,
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingBottomBar: {
    position: "absolute",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 12,
    zIndex: 25,
  },
  floatingBarItem: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 2,
  },
  floatingBarIconWrap: {
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  floatingBarLabel: {
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: -0.1,
    textAlign: "center",
  },
});
