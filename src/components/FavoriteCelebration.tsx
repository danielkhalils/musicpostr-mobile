import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import { Heart, Sparkles } from 'lucide-react-native';
import { useSettings } from '@/context/SettingsContext';

const HEART_PARTICLES = Array.from({ length: 20 }, (_, idx) => {
  const angle = (idx * 360) / 20 + (idx % 2 === 0 ? 0 : 9);
  const distance = idx % 3 === 0 ? 128 : idx % 3 === 1 ? 92 : 64;
  const size = idx % 3 === 0 ? 15 : idx % 3 === 1 ? 11 : 8;
  const palette = ['#f43f5e', '#fb7185', '#fda4af', '#ec4899', '#ffffff'];
  const color = palette[idx % palette.length];
  const isDot = idx % 3 === 2;
  return { angle, distance, size, color, isDot };
});

export interface FavoriteCelebrationProps {
  visible: boolean;
  onComplete: () => void;
}

export function FavoriteCelebration({
  visible,
  onComplete,
}: FavoriteCelebrationProps) {
  const { settings, triggerHaptic } = useSettings();
  const [containerOpacity] = useState(() => new Animated.Value(0));
  const [haloScale] = useState(() => new Animated.Value(0.35));
  const [haloOpacity] = useState(() => new Animated.Value(0));
  const [halo2Scale] = useState(() => new Animated.Value(0.35));
  const [halo2Opacity] = useState(() => new Animated.Value(0));
  const [burstProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;

    triggerHaptic(28);

    if (settings.reduceMotion) {
      onComplete();
      return;
    }

    containerOpacity.setValue(0);
    haloScale.setValue(0.35);
    haloOpacity.setValue(0.95);
    halo2Scale.setValue(0.35);
    halo2Opacity.setValue(0.75);
    burstProgress.setValue(0);

    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(containerOpacity, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(haloScale, {
          toValue: 2.6,
          duration: 740,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(haloOpacity, {
          toValue: 0,
          duration: 740,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(130),
          Animated.parallel([
            Animated.timing(halo2Scale, {
              toValue: 2.25,
              duration: 720,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(halo2Opacity, {
              toValue: 0,
              duration: 720,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]),
        Animated.timing(burstProgress, {
          toValue: 1,
          duration: 880,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    anim.start(({ finished }) => {
      if (finished) {
        onComplete();
      }
    });

    return () => {
      anim.stop();
    };
  }, [
    visible,
    settings.reduceMotion,
    containerOpacity,
    haloScale,
    haloOpacity,
    halo2Scale,
    halo2Opacity,
    burstProgress,
    onComplete,
    triggerHaptic,
  ]);

  if (!visible) return null;

  const particleOpacity = burstProgress.interpolate({
    inputRange: [0, 0.12, 0.72, 1],
    outputRange: [0, 1, 0.9, 0],
  });

  const particleScale = burstProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.2, 1.25, 0.35],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.overlay, { opacity: containerOpacity }]}
    >
      <View style={styles.centerStage}>
        <Animated.View
          style={[
            styles.halo,
            {
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.haloSecondary,
            {
              opacity: halo2Opacity,
              transform: [{ scale: halo2Scale }],
            },
          ]}
        />

        {HEART_PARTICLES.map((p, i) => {
          const rad = (p.angle * Math.PI) / 180;
          const translateX = burstProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, Math.cos(rad) * p.distance],
          });
          const translateY = burstProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, Math.sin(rad) * p.distance],
          });
          return (
            <Animated.View
              key={i}
              style={[
                styles.particleWrap,
                {
                  opacity: particleOpacity,
                  transform: [
                    { translateX },
                    { translateY },
                    { scale: particleScale },
                  ],
                },
              ]}
            >
              {p.isDot ? (
                <View
                  style={{
                    width: p.size,
                    height: p.size,
                    borderRadius: p.size / 2,
                    backgroundColor: p.color,
                  }}
                />
              ) : i % 2 === 0 ? (
                <Heart size={p.size} color={p.color} fill={p.color} />
              ) : (
                <Sparkles size={p.size} color={p.color} />
              )}
            </Animated.View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    elevation: 999,
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 3,
    borderColor: '#f43f5e',
    backgroundColor: 'rgba(244, 63, 94, 0.16)',
  },
  haloSecondary: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 2,
    borderColor: '#ec4899',
    backgroundColor: 'rgba(236, 72, 153, 0.12)',
  },
  particleWrap: {
    position: 'absolute',
  },
});
