import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useAppTheme } from '@/context/ThemeContext';
import { optimizeCoverUrl } from '@/services/coverArt.service';
import {
  getCachedPersonPhoto,
  resolvePersonOfficialPhoto,
} from '@/services/credits.service';

interface CreditPersonAvatarProps {
  name: string;
  initialPhotoUrl?: string | null;
  size?: number;
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const CreditPersonAvatar = React.memo(function CreditPersonAvatar({
  name,
  initialPhotoUrl,
  size = 44,
}: CreditPersonAvatarProps) {
  const { colors } = useAppTheme();
  const [photoUrl, setPhotoUrl] = useState<string | null | undefined>(() =>
    initialPhotoUrl !== undefined ? initialPhotoUrl : getCachedPersonPhoto(name)
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (initialPhotoUrl) {
      setPhotoUrl(initialPhotoUrl);
      return;
    }
    const cached = getCachedPersonPhoto(name);
    if (cached !== undefined) {
      setPhotoUrl(cached);
      return;
    }
    let alive = true;
    resolvePersonOfficialPhoto(name).then((url) => {
      if (alive) setPhotoUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [name, initialPhotoUrl]);

  if (photoUrl && !failed) {
    const optimizedUri = optimizeCoverUrl(photoUrl, 'thumb') || photoUrl;
    return (
      <Image
        source={{ uri: optimizedUri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.muted,
        }}
        contentFit="cover"
        cachePolicy="memory-disk"
        priority="low"
        allowDownscaling
        transition={0}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <View
      style={[
        styles.initialsWrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: `${colors.primary}20`,
          borderColor: `${colors.primary}40`,
        },
      ]}
    >
      <Text
        style={{
          fontSize: Math.max(11, Math.round(size * 0.34)),
          fontWeight: '800',
          color: colors.primary,
        }}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  initialsWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
