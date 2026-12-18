import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '@/context/ThemeContext';

export interface FavoriteTrackIconProps {
  size?: number;
  color: string;
  heartColor: string;
}

export function FavoriteTrackIcon({
  size = 13,
  color,
  heartColor,
}: FavoriteTrackIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={7} cy={17.5} r={3} stroke={color} strokeWidth={2.2} />
      <Path
        d="M10 17.5V5l8.5-1.5v5.5"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M17 14.3c-.8-1.3-2.7-1.3-3.5-.1-.8 1.2-.3 2.8 1 3.8l2.5 2.5 2.5-2.5c1.3-1 1.8-2.6 1-3.8-.8-1.2-2.7-1.2-3.5.1z"
        fill={heartColor}
      />
    </Svg>
  );
}

export interface FavoriteTrackBadgeProps {
  trackName: string;
  size?: 'xs' | 'sm' | 'md';
  backgroundColor?: string;
  borderColor?: string;
  iconColor?: string;
  heartColor?: string;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function FavoriteTrackBadge({
  trackName,
  size = 'md',
  backgroundColor,
  borderColor,
  iconColor,
  heartColor,
  textColor,
  style,
  textStyle,
}: FavoriteTrackBadgeProps) {
  const { colors } = useAppTheme();
  const isXs = size === 'xs';
  const isSmall = size === 'sm';

  return (
    <View
      style={[
        styles.badge,
        isSmall && styles.badgeSm,
        isXs && styles.badgeXs,
        {
          backgroundColor: backgroundColor ?? `${colors.primary}14`,
          borderColor: borderColor ?? `${colors.primary}35`,
        },
        style,
      ]}
    >
      <FavoriteTrackIcon
        size={isXs ? 8.5 : isSmall ? 10 : 13}
        color={iconColor ?? colors.primary}
        heartColor={heartColor ?? colors.rose}
      />
      <Text
        style={[
          styles.text,
          isSmall && styles.textSm,
          isXs && styles.textXs,
          { color: textColor ?? colors.foreground },
          textStyle,
        ]}
        numberOfLines={1}
      >
        {trackName}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  badgeSm: {
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
  },
  badgeXs: {
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  textSm: {
    fontSize: 8.5,
  },
  textXs: {
    fontSize: 7.5,
  },
});
