import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown } from 'lucide-react-native';

export interface PremiumBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  label?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Selo visual dourado para identificar usuários assinantes Musicpro (Premium).
 */
export function PremiumBadge({
  size = 'sm',
  label = 'PRO',
  compact = false,
  style,
}: PremiumBadgeProps) {
  const iconSize = size === 'xs' ? 9 : size === 'md' ? 12 : 10;
  const fontSize = size === 'xs' ? 9 : size === 'md' ? 11 : 9.5;
  const padH = compact ? (size === 'xs' ? 4 : 5) : size === 'xs' ? 5 : size === 'md' ? 8 : 6;
  const padV = size === 'xs' ? 2 : size === 'md' ? 3.5 : 2.5;

  return (
    <View
      style={[styles.wrap, style]}
      accessibilityLabel="Usuário Premium Musicpro"
    >
      <LinearGradient
        colors={['#fde047', '#f59e0b']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.pill,
          {
            paddingHorizontal: padH,
            paddingVertical: padV,
          },
        ]}
      >
        <Crown size={iconSize} color="#18181b" fill="#18181b" />
        {!compact && (
          <Text style={[styles.text, { fontSize }]}>{label}</Text>
        )}
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    borderWidth: 0.75,
    borderColor: 'rgba(254, 240, 138, 0.75)',
  },
  text: {
    color: '#18181b',
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
