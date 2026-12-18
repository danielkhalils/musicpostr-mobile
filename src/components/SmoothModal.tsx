import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSettings } from '@/context/SettingsContext';

export interface SmoothModalProps {
  visible: boolean;
  onClose: () => void;
  /**
   * 'sheet' para bottom sheets (comentários, opções, compartilhamento);
   * 'dialog' para modais centralizados (criar/editar lista, visualizador de capa).
   */
  variant?: 'sheet' | 'dialog';
  backdropColor?: string;
  overlayStyle?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  closeOnBackdropPress?: boolean;
  avoidKeyboard?: boolean;
  onOverlayLayout?: (event: LayoutChangeEvent) => void;
  children: React.ReactNode;
}

const OPEN_DURATION = 220;
const CLOSE_DURATION = 180;

/**
 * Modal padronizada com fade suave de backdrop e transição fluida de entrada/saída
 * em iOS, Android e Web (evita o efeito brusco do backdrop subindo junto com `animationType="slide"`).
 */
export function SmoothModal({
  visible,
  onClose,
  variant = 'sheet',
  backdropColor = 'rgba(0, 0, 0, 0.65)',
  overlayStyle,
  contentContainerStyle,
  closeOnBackdropPress = true,
  avoidKeyboard = false,
  onOverlayLayout,
  children,
}: SmoothModalProps) {
  const { settings } = useSettings();
  const [isMounted, setIsMounted] = useState(visible);
  const [progress] = useState(() => new Animated.Value(visible ? 1 : 0));
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    animRef.current?.stop();

    if (visible) {
      setIsMounted(true);
      if (settings.reduceMotion) {
        progress.setValue(1);
        return;
      }
      const anim = Animated.timing(progress, {
        toValue: 1,
        duration: OPEN_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      animRef.current = anim;
      anim.start();
    } else if (isMounted) {
      if (settings.reduceMotion) {
        progress.setValue(0);
        setIsMounted(false);
        return;
      }
      const anim = Animated.timing(progress, {
        toValue: 0,
        duration: CLOSE_DURATION,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      });
      animRef.current = anim;
      anim.start(({ finished }) => {
        if (finished) {
          setIsMounted(false);
        }
      });
    }

    return () => {
      animRef.current?.stop();
    };
  }, [visible, isMounted, progress, settings.reduceMotion]);

  if (!isMounted) {
    return null;
  }

  const contentAnimatedStyle =
    variant === 'sheet'
      ? {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [28, 0],
              }),
            },
          ],
        }
      : {
          opacity: progress,
          transform: [
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.96, 1],
              }),
            },
          ],
        };

  const innerContent = (
    <Animated.View
      style={[
        styles.overlay,
        variant === 'sheet' ? styles.overlaySheet : styles.overlayDialog,
        overlayStyle,
      ]}
      onLayout={onOverlayLayout}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: backdropColor, opacity: progress },
        ]}
      />
      {closeOnBackdropPress && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar modal"
        />
      )}
      <Animated.View
        style={[
          variant === 'sheet' ? styles.sheetWrapper : styles.dialogWrapper,
          contentAnimatedStyle,
          contentContainerStyle,
        ]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );

  return (
    <Modal
      visible={isMounted}
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {avoidKeyboard ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {innerContent}
        </KeyboardAvoidingView>
      ) : (
        innerContent
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    flex: 1,
  },
  overlaySheet: {
    justifyContent: 'flex-end',
  },
  overlayDialog: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  sheetWrapper: {
    width: '100%',
  },
  dialogWrapper: {
    width: '100%',
    alignItems: 'center',
  },
});
