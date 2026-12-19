import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { X } from 'lucide-react-native';
import { SmoothModal } from '@/components/SmoothModal';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}

interface ConfirmModalContextValue {
  showConfirm: (options: ConfirmDialogOptions) => void;
  closeConfirm: () => void;
}

const ConfirmModalContext = createContext<ConfirmModalContextValue>({
  showConfirm: () => {},
  closeConfirm: () => {},
});

let globalShowConfirm: ((options: ConfirmDialogOptions) => void) | null = null;

/**
 * Helper global para abrir a modal de confirmação padronizada (estilo Termos de Uso)
 * de qualquer tela do aplicativo.
 */
export function showConfirmDialog(options: ConfirmDialogOptions): void {
  globalShowConfirm?.(options);
}

export function useConfirmDialog(): ConfirmModalContextValue {
  return useContext(ConfirmModalContext);
}

export function ConfirmModalProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  const { t, tr } = useSettings();
  const [dialog, setDialog] = useState<ConfirmDialogOptions | null>(null);

  const closeConfirm = useCallback(() => {
    setDialog(null);
  }, []);

  const showConfirm = useCallback((options: ConfirmDialogOptions) => {
    setDialog(options);
  }, []);

  useEffect(() => {
    globalShowConfirm = showConfirm;
    return () => {
      if (globalShowConfirm === showConfirm) {
        globalShowConfirm = null;
      }
    };
  }, [showConfirm]);

  const handleCancel = () => {
    const onCancel = dialog?.onCancel;
    setDialog(null);
    onCancel?.();
  };

  const handleConfirm = () => {
    const onConfirm = dialog?.onConfirm;
    setDialog(null);
    if (onConfirm) {
      void onConfirm();
    }
  };

  const confirmBg = dialog?.destructive ? colors.destructive : colors.primary;

  return (
    <ConfirmModalContext.Provider value={{ showConfirm, closeConfirm }}>
      {children}

      <SmoothModal
        visible={Boolean(dialog)}
        onClose={handleCancel}
        variant="dialog"
      >
        {dialog ? (
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: colors.foreground, flex: 1 },
                ]}
              >
                {tr(dialog.title)}
              </Text>
              <TouchableOpacity
                onPress={handleCancel}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={t('common.close')}
              >
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <Text
              style={[
                styles.modalBody,
                { color: colors.mutedForeground },
              ]}
            >
              {tr(dialog.message)}
            </Text>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                onPress={handleCancel}
                activeOpacity={0.8}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.cancelBtnText,
                    { color: colors.foreground },
                  ]}
                >
                  {dialog.cancelLabel ? tr(dialog.cancelLabel) : t('common.cancel')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirm}
                activeOpacity={0.82}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: confirmBg,
                    borderColor: confirmBg,
                  },
                ]}
              >
                <Text style={styles.confirmBtnText}>
                  {dialog.confirmLabel ? tr(dialog.confirmLabel) : tr('Confirmar')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </SmoothModal>
    </ConfirmModalContext.Provider>
  );
}

const styles = StyleSheet.create({
  modalCard: {
    width: '92%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  modalBody: {
    fontSize: 13,
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
    marginTop: 6,
  },
  actionBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  confirmBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
