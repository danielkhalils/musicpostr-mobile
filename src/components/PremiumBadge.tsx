import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Crown } from 'lucide-react-native';

export interface PremiumBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  label?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Selo minimalista de coroa dourada para identificar usuários assinantes Musicpro (Premium).
 */
export function PremiumBadge({
  size = 'sm',
  style,
}: PremiumBadgeProps) {
  const iconSize = size === 'xs' ? 12 : size === 'md' ? 16 : 14;

  return (
    <View
      style={[styles.wrap, style]}
      accessibilityLabel="Usuário Premium Musicpro"
    >
      <Crown size={iconSize} color="#f59e0b" fill="#fbbf24" strokeWidth={2.2} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
