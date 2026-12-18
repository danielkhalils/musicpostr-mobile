import React from 'react';
import { StyleSheet, View } from 'react-native';
import { User } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { useAppTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';

interface NavProfileAvatarProps {
  isFocused: boolean;
  color: string;
}

/**
 * Miniatura circular do avatar do usuário para o menu inferior,
 * com anel de foco e indicador de status de atividade (online / ausente / offline) estilo Instagram.
 */
export function NavProfileAvatar({ isFocused, color }: NavProfileAvatarProps) {
  const { colors, isDark } = useAppTheme();
  const { profile } = useAuth();
  const { settings } = useSettings();

  const avatarUrl = profile?.avatar_url?.trim() || '';
  const status = settings.activityStatus || 'online';
  const statusColor =
    status === 'away' ? '#f59e0b' : status === 'offline' ? '#71717a' : '#10b981';

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.avatarRing,
          {
            borderColor: isFocused ? colors.primary : `${colors.border}`,
            borderWidth: isFocused ? 1.8 : 1.2,
            backgroundColor: colors.secondary,
          },
        ]}
      >
        {avatarUrl ? (
          <CoverImage
            uri={avatarUrl}
            style={styles.avatarImg}
            fallbackType="artist"
            quality="thumb"
          />
        ) : (
          <User size={15} color={color} fill={isFocused ? color : 'transparent'} />
        )}
      </View>

      <View
        style={[
          styles.statusDot,
          {
            backgroundColor: statusColor,
            borderColor: isDark ? '#18181b' : '#ffffff',
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  statusDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
  },
});
