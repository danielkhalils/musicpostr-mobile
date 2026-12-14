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
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react-native';

export type DynamicToastType = 'success' | 'info' | 'warning' | 'error';

export interface DynamicToastPayload {
  title: string;
  subtitle?: string;
  type?: DynamicToastType;
  durationMs?: number;
  imageUri?: string;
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

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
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
  const accentColor =
    type === 'error'
      ? '#ef4444'
      : type === 'warning'
        ? '#f59e0b'
        : type === 'info'
          ? '#8b5cf6'
          : '#10b981';

  const renderIcon = () => {
    switch (type) {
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
                transform: [{ translateY }, { scale }],
                opacity,
                borderColor: `${accentColor}44`,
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
                    source={{ uri: toast.imageUri }}
                    style={styles.thumbImage}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                  <View
                    style={[
                      styles.thumbBadge,
                      { backgroundColor: accentColor },
                    ]}
                  >
                    <Check size={9} color="#ffffff" strokeWidth={3} />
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
                <Text style={styles.titleText} numberOfLines={1}>
                  {toast.title}
                </Text>
                {Boolean(toast.subtitle) && (
                  <Text style={styles.subtitleText} numberOfLines={2}>
                    {toast.subtitle}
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
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  islandContainer: {
    maxWidth: 380,
    minWidth: 210,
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
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 16,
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
