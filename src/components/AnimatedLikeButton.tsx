import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Heart } from 'lucide-react-native';

const PARTICLE_ANGLES = [0, 60, 120, 180, 240, 300];
const PARTICLE_COLORS = ['#f43f5e', '#fb7185', '#fda4af', '#f43f5e', '#fb7185', '#f59e0b'];

export interface AnimatedLikeButtonProps {
  isLiked: boolean;
  likesCount?: number;
  size?: number;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  countStyle?: StyleProp<TextStyle>;
  showZeroCount?: boolean;
  accessibilityLabel?: string;
  disabled?: boolean;
}

export function AnimatedLikeButton({
  isLiked,
  likesCount = 0,
  size = 21,
  activeColor,
  inactiveColor,
  onPress,
  style,
  countStyle,
  showZeroCount = false,
  accessibilityLabel = 'Curtir publicação',
  disabled = false,
}: AnimatedLikeButtonProps) {
  const prevLikedRef = useRef(isLiked);
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [burstAnim] = useState(() => new Animated.Value(0));
  const [ringAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const wasLiked = prevLikedRef.current;
    prevLikedRef.current = isLiked;

    if (!wasLiked && isLiked) {
      scaleAnim.setValue(0.65);
      burstAnim.setValue(0);
      ringAnim.setValue(0);

      Animated.parallel([
        Animated.sequence([
          Animated.spring(scaleAnim, {
            toValue: 1.32,
            friction: 4,
            tension: 220,
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            friction: 5,
            tension: 180,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(burstAnim, {
          toValue: 1,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringAnim, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (wasLiked && !isLiked) {
      scaleAnim.setValue(0.84);
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [isLiked, scaleAnim, burstAnim, ringAnim]);

  const ringScale = ringAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 1.85],
  });
  const ringOpacity = ringAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.65, 0],
  });

  const particleOpacity = burstAnim.interpolate({
    inputRange: [0, 0.15, 0.75, 1],
    outputRange: [0, 1, 0.85, 0],
  });
  const particleScale = burstAnim.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0.2, 1.15, 0.35],
  });

  const showCount = showZeroCount || likesCount > 0;

  return (
    <TouchableOpacity
      style={[styles.btn, disabled && { opacity: 0.42 }, style]}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      activeOpacity={disabled ? 1 : 0.75}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
    >
      <View style={styles.iconContainer}>
        {/* Expanding ring pulse */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              width: size + 6,
              height: size + 6,
              borderRadius: (size + 6) / 2,
              borderColor: activeColor,
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />

        {/* Radial burst particles */}
        {PARTICLE_ANGLES.map((deg, idx) => {
          const rad = (deg * Math.PI) / 180;
          const dist = size * 0.95;
          const translateX = burstAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0, Math.cos(rad) * dist],
          });
          const translateY = burstAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0, Math.sin(rad) * dist],
          });
          return (
            <Animated.View
              key={deg}
              pointerEvents="none"
              style={[
                styles.particle,
                {
                  backgroundColor: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
                  opacity: particleOpacity,
                  transform: [
                    { translateX },
                    { translateY },
                    { scale: particleScale },
                  ],
                },
              ]}
            />
          );
        })}

        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
          <Heart
            size={size}
            color={isLiked ? activeColor : inactiveColor}
            fill={isLiked ? activeColor : 'transparent'}
          />
        </Animated.View>
      </View>

      {showCount && (
        <Text
          style={[
            styles.count,
            { color: isLiked ? activeColor : inactiveColor },
            countStyle,
          ]}
        >
          {likesCount}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
  },
  particle: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  count: {
    fontSize: 13,
    fontWeight: '700',
  },
});
