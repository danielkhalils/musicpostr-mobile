import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { getAppIconSource } from '@/services/appIcon.service';

interface AppSplashScreenProps {
  visible: boolean;
}

/**
 * Splash Screen animada exibida durante o carregamento inicial do Musicpostr,
 * com transição suave de saída ao concluir a hidratação.
 */
export function AppSplashScreen({ visible }: AppSplashScreenProps) {
  const { colors, isDark } = useAppTheme();
  const { settings } = useSettings();
  const activeIconSource = getAppIconSource(settings.appIconVariant);
  const [rendered, setRendered] = useState(visible);
  const [fadeAnim] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [pulseAnim] = useState(() => new Animated.Value(0.94));
  const [ringAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!rendered) return;
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.94,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const ringLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    ringLoop.start();
    return () => {
      pulseLoop.stop();
      ringLoop.stop();
    };
  }, [rendered, pulseAnim, ringAnim]);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      fadeAnim.setValue(1);
    } else if (rendered) {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, rendered, fadeAnim]);

  if (!rendered) return null;

  const ringScale = ringAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1.75],
  });
  const ringOpacity = ringAnim.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0.45, 0.28, 0],
  });

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          opacity: fadeAnim,
        },
      ]}
    >
      <View style={styles.centerBlock}>
        <View style={styles.logoWrap}>
          <Animated.View
            style={[
              styles.logoFreeWrap,
              {
                transform: [{ scale: pulseAnim }],
              },
            ]}
          >
            <Image
              source={activeIconSource}
              style={styles.logoFreeImg}
              contentFit="cover"
            />
          </Animated.View>
        </View>

        <Text style={[styles.brandTitle, { color: colors.foreground }]}>
          MUSICPOSTR
        </Text>
        <View style={styles.loaderRow}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    elevation: 999,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 16,
  },
  logoWrap: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFreeWrap: {
    width: 104,
    height: 104,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
    elevation: 10,
  },
  logoFreeImg: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 3.5,
  },
  loaderRow: {
    marginTop: 6,
  },
});
