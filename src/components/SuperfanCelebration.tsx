import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Sparkles, Star } from 'lucide-react-native';
import { useSettings } from '@/context/SettingsContext';

const STAR_PARTICLES = Array.from({ length: 12 }, (_, idx) => {
  const angle = (idx * 360) / 12;
  const distance = idx % 2 === 0 ? 96 : 68;
  const size = idx % 2 === 0 ? 14 : 9;
  const color = idx % 3 === 0 ? '#fbbf24' : idx % 3 === 1 ? '#f59e0b' : '#fde68a';
  return { angle, distance, size, color };
});

export interface SuperfanCelebrationProps {
  visible: boolean;
  artistName?: string;
  onComplete: () => void;
}

export function SuperfanCelebration({
  visible,
  artistName,
  onComplete,
}: SuperfanCelebrationProps) {
  const { tr } = useSettings();
  const [containerOpacity] = useState(() => new Animated.Value(0));
  const [badgeScale] = useState(() => new Animated.Value(0.35));
  const [starRotate] = useState(() => new Animated.Value(0));
  const [haloScale] = useState(() => new Animated.Value(0.4));
  const [haloOpacity] = useState(() => new Animated.Value(0));
  const [burstProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;

    containerOpacity.setValue(0);
    badgeScale.setValue(0.35);
    starRotate.setValue(0);
    haloScale.setValue(0.4);
    haloOpacity.setValue(0.85);
    burstProgress.setValue(0);

    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(containerOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(badgeScale, {
          toValue: 1,
          friction: 4.5,
          tension: 160,
          useNativeDriver: true,
        }),
        Animated.timing(starRotate, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.back(1.6)),
          useNativeDriver: true,
        }),
        Animated.timing(haloScale, {
          toValue: 2.3,
          duration: 680,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(haloOpacity, {
          toValue: 0,
          duration: 680,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(burstProgress, {
          toValue: 1,
          duration: 750,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(580),
      Animated.parallel([
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 280,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(badgeScale, {
          toValue: 0.88,
          duration: 280,
          useNativeDriver: true,
        }),
      ]),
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
    badgeScale,
    starRotate,
    haloScale,
    haloOpacity,
    burstProgress,
    onComplete,
  ]);

  if (!visible) return null;

  const spin = starRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['-35deg', '0deg'],
  });

  const particleOpacity = burstProgress.interpolate({
    inputRange: [0, 0.15, 0.72, 1],
    outputRange: [0, 1, 0.9, 0],
  });

  const particleScale = burstProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.3, 1.2, 0.4],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.overlay, { opacity: containerOpacity }]}
    >
      <View style={styles.centerStage}>
        {/* Halo dourado em expansão */}
        <Animated.View
          style={[
            styles.halo,
            {
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />

        {/* Partículas douradas radiais */}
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
              {i % 2 === 0 ? (
                <Star size={p.size} color={p.color} fill={p.color} />
              ) : (
                <Sparkles size={p.size + 2} color={p.color} />
              )}
            </Animated.View>
          );
        })}

        {/* Selo central de Superfã */}
        <Animated.View
          style={[
            styles.badgeCard,
            {
              transform: [{ scale: badgeScale }],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.starCircle,
              { transform: [{ rotate: spin }] },
            ]}
          >
            <Star size={36} color="#fbbf24" fill="#fbbf24" />
          </Animated.View>
          <Text style={styles.badgeTitle}>{tr('SUPERFÃ!')}</Text>
          {Boolean(artistName) && (
            <Text style={styles.badgeSubtitle} numberOfLines={1}>
              {artistName}
            </Text>
          )}
        </Animated.View>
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
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 3,
    borderColor: '#fbbf24',
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
  },
  particleWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderRadius: 24,
    backgroundColor: 'rgba(24, 24, 27, 0.92)',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
    maxWidth: 260,
    gap: 6,
  },
  starCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  badgeTitle: {
    color: '#fbbf24',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  badgeSubtitle: {
    color: '#fef3c7',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
