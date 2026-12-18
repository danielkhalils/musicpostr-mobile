import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import { Sparkles, Star } from 'lucide-react-native';
import { useSettings } from '@/context/SettingsContext';

const STAR_PARTICLES = Array.from({ length: 22 }, (_, idx) => {
  const angle = (idx * 360) / 22 + (idx % 2 === 0 ? 0 : 8);
  const distance = idx % 3 === 0 ? 132 : idx % 3 === 1 ? 96 : 68;
  const size = idx % 3 === 0 ? 15 : idx % 3 === 1 ? 11 : 8;
  const palette = ['#fbbf24', '#f59e0b', '#fde68a', '#a855f7', '#ffffff'];
  const color = palette[idx % palette.length];
  const isDot = idx % 3 === 2;
  return { angle, distance, size, color, isDot };
});

export interface SuperfanCelebrationProps {
  visible: boolean;
  artistName?: string;
  onComplete: () => void;
}

export function SuperfanCelebration({
  visible,
  onComplete,
}: SuperfanCelebrationProps) {
  const { triggerHaptic } = useSettings();
  const [containerOpacity] = useState(() => new Animated.Value(0));
  const [haloScale] = useState(() => new Animated.Value(0.35));
  const [haloOpacity] = useState(() => new Animated.Value(0));
  const [halo2Scale] = useState(() => new Animated.Value(0.35));
  const [halo2Opacity] = useState(() => new Animated.Value(0));
  const [burstProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;

    triggerHaptic(35);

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
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(haloScale, {
          toValue: 2.7,
          duration: 780,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(haloOpacity, {
          toValue: 0,
          duration: 780,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(140),
          Animated.parallel([
            Animated.timing(halo2Scale, {
              toValue: 2.35,
              duration: 760,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(halo2Opacity, {
              toValue: 0,
              duration: 760,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]),
        Animated.timing(burstProgress, {
          toValue: 1,
          duration: 920,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 220,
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
        {/* Ondas expansivas dourada e roxa */}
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

        {/* Explosão de 22 partículas radiais */}
        {STAR_PARTICLES.map((p, i) => {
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
                <Star size={p.size} color={p.color} fill={p.color} />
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
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 3,
    borderColor: '#fbbf24',
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
  },
  haloSecondary: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
    borderColor: '#a855f7',
    backgroundColor: 'rgba(168, 85, 247, 0.12)',
  },
  particleWrap: {
    position: 'absolute',
  },
});
