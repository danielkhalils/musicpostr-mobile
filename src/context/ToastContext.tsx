import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { optimizeCoverUrl } from '@/services/coverArt.service';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Crown,
  Heart,
  Info,
  Star,
  XCircle,
} from 'lucide-react-native';

export type DynamicToastType = 'success' | 'info' | 'warning' | 'error' | 'premium' | 'favorite' | 'rating';

export interface DynamicToastPayload {
  title: string;
  subtitle?: string;
  type?: DynamicToastType;
  durationMs?: number;
  imageUri?: string;
  accentColor?: string;
}

interface ToastContextValue {
  showToast: (payload: DynamicToastPayload) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  hideToast: () => {},
});

let globalShowToast: ((payload: DynamicToastPayload) => void) | null = null;

/**
 * Helper global para exibir o toast estilo Dynamic Island de qualquer lugar do app.
 */
export function showDynamicToast(payload: DynamicToastPayload): void {
  globalShowToast?.(payload);
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

function compactToastText(text: string | undefined, maxChars: number): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars).trim();
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxChars * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[.,;:!?-]+$/, '')}…`;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isCompactScreen = screenWidth < 380;
  const maxToastWidth = Math.max(240, Math.min(screenWidth - 24, 380));
  const minToastWidth = Math.min(196, maxToastWidth);
  const [toast, setToast] = useState<DynamicToastPayload | null>(null);
  const [visible, setVisible] = useState(false);

  const [translateY] = useState(() => new Animated.Value(-110));
  const [scale] = useState(() => new Animated.Value(0.84));
  const [opacity] = useState(() => new Animated.Value(0));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -110,
        duration: 210,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 0.86,
        duration: 210,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setVisible(false);
        setToast(null);
      }
    });
  }, [opacity, scale, translateY]);

  const showToast = useCallback(
    (payload: DynamicToastPayload) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      setToast(payload);
      setVisible(true);

      translateY.setValue(-110);
      scale.setValue(0.84);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          friction: 7,
          tension: 95,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          friction: 7,
          tension: 110,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      const duration = payload.durationMs ?? 2700;
      timerRef.current = setTimeout(() => {
        hideToast();
      }, duration);
    },
    [hideToast, opacity, scale, translateY]
  );

  useEffect(() => {
    globalShowToast = showToast;
    return () => {
      if (globalShowToast === showToast) globalShowToast = null;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [showToast]);

  const type: DynamicToastType = toast?.type || 'success';
  const isPremium = type === 'premium';
  const isFavorite = type === 'favorite';
  const isRating = type === 'rating';
  const accentColor =
    toast?.accentColor ||
    (type === 'premium'
      ? '#fbbf24'
      : type === 'favorite'
        ? '#f43f5e'
        : type === 'error'
          ? '#ef4444'
          : type === 'warning'
            ? '#f59e0b'
            : type === 'info'
              ? '#8b5cf6'
              : '#10b981');

  const renderIcon = () => {
    switch (type) {
      case 'premium':
        return <Crown size={18} color="#fbbf24" fill="#fbbf24" />;
      case 'favorite':
        return <Heart size={18} color="#f43f5e" fill="#f43f5e" />;
      case 'rating':
        return <Star size={18} color={accentColor} fill={accentColor} />;
      case 'error':
        return <XCircle size={18} color={accentColor} />;
      case 'warning':
        return <AlertTriangle size={18} color={accentColor} />;
      case 'info':
        return <Info size={18} color={accentColor} />;
      default:
        return <CheckCircle2 size={18} color={accentColor} />;
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {visible && toast ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.overlay,
            {
              top: Math.max(insets.top, Platform.OS === 'ios' ? 12 : 10) + 6,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.islandContainer,
              {
                maxWidth: maxToastWidth,
                minWidth: minToastWidth,
                borderRadius: toast.subtitle ? 22 : 999,
                transform: [{ translateY }, { scale }],
                opacity,
                borderColor: isPremium
                  ? 'rgba(251, 191, 36, 0.8)'
                  : isFavorite
                    ? 'rgba(244, 63, 94, 0.8)'
                    : isRating
                      ? `${accentColor}CC`
                      : `${accentColor}44`,
                ...(isPremium
                  ? {
                      backgroundColor: '#1f1706',
                      shadowColor: '#f59e0b',
                      shadowOpacity: 0.45,
                      shadowRadius: 16,
                    }
                  : isFavorite
                    ? {
                        backgroundColor: '#220a12',
                        shadowColor: '#f43f5e',
                        shadowOpacity: 0.45,
                        shadowRadius: 16,
                      }
                    : isRating
                      ? {
                          backgroundColor: '#141418',
                          shadowColor: accentColor,
                          shadowOpacity: 0.45,
                          shadowRadius: 16,
                        }
                      : null),
              },
            ]}
          >
            <TouchableOpacity
              onPress={hideToast}
              activeOpacity={0.9}
              style={styles.islandInner}
            >
              {toast.imageUri ? (
                <View style={styles.thumbWrap}>
                  <Image
                    source={{ uri: optimizeCoverUrl(toast.imageUri, 'thumb') || toast.imageUri }}
                    style={styles.thumbImage}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    priority="low"
                    transition={0}
                    allowDownscaling
                  />
                  <View
                    style={[
                      styles.thumbBadge,
                      { backgroundColor: accentColor },
                    ]}
                  >
                    {isPremium ? (
                      <Crown size={9} color="#18181b" fill="#18181b" />
                    ) : isFavorite ? (
                      <Heart size={9} color="#ffffff" fill="#ffffff" />
                    ) : isRating ? (
                      <Star size={9} color="#18181b" fill="#18181b" />
                    ) : (
                      <Check size={9} color="#ffffff" strokeWidth={3} />
                    )}
                  </View>
                </View>
              ) : (
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: `${accentColor}22` },
                  ]}
                >
                  {renderIcon()}
                </View>
              )}
              <View style={styles.textCol}>
                <Text
                  style={[
                    styles.titleText,
                    isCompactScreen && { fontSize: 12.5 },
                    isPremium && { color: '#fde68a' },
                    isFavorite && { color: '#fecdd3' },
                    isRating && { color: accentColor },
                  ]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  maxFontSizeMultiplier={1.15}
                >
                  {compactToastText(toast.title, isCompactScreen ? 34 : 44)}
                </Text>
                {Boolean(toast.subtitle) && (
                  <Text
                    style={[
                      styles.subtitleText,
                      isCompactScreen && { fontSize: 11, lineHeight: 14 },
                      isPremium && { color: '#fbbf24' },
                      isFavorite && { color: '#fb7185' },
                      isRating && { color: '#e4e4e7' },
                    ]}
                    numberOfLines={isCompactScreen ? 1 : 2}
                    ellipsizeMode="tail"
                    maxFontSizeMultiplier={1.15}
                  >
                    {compactToastText(toast.subtitle, isCompactScreen ? 46 : 72)}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  islandContainer: {
    backgroundColor: '#111114',
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.38,
    shadowRadius: 18,
    elevation: 18,
  },
  islandInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 9,
    paddingLeft: 10,
    paddingRight: 14,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  thumbWrap: {
    width: 36,
    height: 36,
    position: 'relative',
    flexShrink: 0,
  },
  thumbImage: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: '#27272a',
  },
  thumbBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#111114',
  },
  textCol: {
    flexShrink: 1,
    minWidth: 0,
    gap: 1,
  },
  titleText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  subtitleText: {
    color: '#a1a1aa',
    fontSize: 11.5,
    fontWeight: '500',
    lineHeight: 15,
  },
});
