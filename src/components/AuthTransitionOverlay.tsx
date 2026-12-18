import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';

const APP_ICON = require('../../assets/icon_transparent_96x96.png');

/**
 * Overlay de carregamento exibido durante login, logout ou troca de conta.
 */
export function AuthTransitionOverlay() {
  const { colors } = useAppTheme();
  const { authTransitionMessage } = useAuth();
  const { tr } = useSettings();

  if (!authTransitionMessage) return null;

  return (
    <View
      style={[
        styles.overlay,
        { backgroundColor: colors.background },
      ]}
      pointerEvents="auto"
      accessibilityRole="progressbar"
      accessibilityLabel={authTransitionMessage}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: `${colors.primary}18`,
              borderColor: `${colors.primary}40`,
            },
          ]}
        >
          <Image
            source={APP_ICON}
            style={styles.icon}
            contentFit="contain"
          />
        </View>

        <ActivityIndicator size="large" color={colors.primary} />

        <Text style={[styles.title, { color: colors.foreground }]}>
          {tr(authTransitionMessage)}
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {tr('Preparando seu perfil e preferências...')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 14,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  icon: {
    width: 38,
    height: 38,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
});
