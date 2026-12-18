import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Check, Copy, Link2, Share2, X } from 'lucide-react-native';
import { CoverImage } from '@/components/CoverImage';
import { SmoothModal } from '@/components/SmoothModal';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { showDynamicToast } from '@/context/ToastContext';

interface ShareProfileModalProps {
  visible: boolean;
  onClose: () => void;
  name: string;
  username: string;
  avatarUrl?: string;
}

export function ShareProfileModal({
  visible,
  onClose,
  name,
  username,
  avatarUrl,
}: ShareProfileModalProps) {
  const { colors, isDark } = useAppTheme();
  const { tr, triggerHaptic } = useSettings();
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrLoading, setQrLoading] = useState(true);

  const cleanUsername = (username || 'usuario').replace(/^@/, '').trim();
  const profileUrl = `https://musicpostr.app/user/${encodeURIComponent(cleanUsername)}`;
  const displayLink = `musicpostr.app/user/${cleanUsername}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=10&color=18181b&bgcolor=ffffff&data=${encodeURIComponent(profileUrl)}`;

  const handleNativeShare = async () => {
    triggerHaptic(10);
    try {
      await Share.share({
        title: `${name} (@${cleanUsername}) • Musicpostr`,
        message: `${tr('Confira o perfil musical de')} ${name} (@${cleanUsername}) ${tr('no Musicpostr')}: ${profileUrl}`,
        url: profileUrl,
      });
    } catch {
      // ignore
    }
  };

  const handleCopyLink = async () => {
    triggerHaptic(10);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(profileUrl);
      } else {
        await Share.share({
          message: profileUrl,
          url: profileUrl,
        });
      }
      setCopiedLink(true);
      showDynamicToast({
        title: tr('Link do perfil copiado'),
        subtitle: displayLink,
        type: 'success',
        imageUri: avatarUrl || undefined,
      });
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <SmoothModal visible={visible} onClose={onClose} variant="dialog">
      <View style={styles.wrapper}>
        <TouchableOpacity
          onPress={onClose}
          activeOpacity={0.8}
          accessibilityLabel={tr('Fechar')}
          style={[
            styles.closeBtn,
            {
              backgroundColor: isDark ? 'rgba(24,24,27,0.85)' : 'rgba(255,255,255,0.92)',
              borderColor: colors.border,
            },
          ]}
        >
          <X size={18} color={colors.foreground} />
        </TouchableOpacity>

        {/* Card estilo Instagram com gradiente, avatar, QR Code e link */}
        <LinearGradient
          colors={['#7c3aed', '#6366f1', '#ec4899']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradientFrame}
        >
          <View style={styles.qrCard}>
            <View style={styles.avatarRing}>
              <CoverImage
                uri={avatarUrl}
                style={styles.avatarImg}
                fallbackType="artist"
                quality="low"
              />
            </View>

            <Text style={styles.profileName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.profileHandle} numberOfLines={1}>
              @{cleanUsername}
            </Text>

            <View style={styles.qrBox}>
              {qrLoading && (
                <View style={styles.qrLoader}>
                  <ActivityIndicator size="small" color="#6366f1" />
                </View>
              )}
              <Image
                source={{ uri: qrUrl }}
                style={styles.qrImage}
                contentFit="contain"
                cachePolicy="memory-disk"
                onLoadEnd={() => setQrLoading(false)}
              />
            </View>

            <View style={styles.linkPill}>
              <Link2 size={12} color="#6366f1" />
              <Text style={styles.linkPillText} numberOfLines={1}>
                {displayLink}
              </Text>
            </View>
          </View>
        </LinearGradient>

        {/* Ações abaixo do card (Compartilhar + Copiar link) */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={handleNativeShare}
            activeOpacity={0.82}
            style={[
              styles.actionBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.actionIconWrap, { backgroundColor: 'rgba(99, 102, 241, 0.14)' }]}>
              <Share2 size={18} color="#6366f1" />
            </View>
            <Text style={[styles.actionLabel, { color: colors.foreground }]} numberOfLines={1}>
              {tr('Compartilhar')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleCopyLink}
            activeOpacity={0.82}
            style={[
              styles.actionBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.actionIconWrap,
                {
                  backgroundColor: copiedLink
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'rgba(236, 72, 153, 0.14)',
                },
              ]}
            >
              {copiedLink ? (
                <Check size={18} color="#10b981" />
              ) : (
                <Copy size={18} color="#ec4899" />
              )}
            </View>
            <Text style={[styles.actionLabel, { color: colors.foreground }]} numberOfLines={1}>
              {copiedLink ? tr('Copiado') : tr('Copiar link')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SmoothModal>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 14,
  },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradientFrame: {
    width: '100%',
    borderRadius: 28,
    padding: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 12,
  },
  qrCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 25,
    paddingHorizontal: 22,
    paddingVertical: 22,
    alignItems: 'center',
  },
  avatarRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    borderColor: '#6366f1',
    overflow: 'hidden',
    backgroundColor: '#f4f4f5',
    marginBottom: 10,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  profileName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#18181b',
    letterSpacing: -0.3,
  },
  profileHandle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6366f1',
    marginTop: 2,
    marginBottom: 16,
  },
  qrBox: {
    width: 188,
    height: 188,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e4e4e7',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  qrLoader: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  qrImage: {
    width: 176,
    height: 176,
  },
  linkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#f4f4f5',
    maxWidth: '100%',
  },
  linkPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#52525b',
  },
  actionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  actionIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
});
