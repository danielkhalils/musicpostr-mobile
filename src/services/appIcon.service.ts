import { NativeModules, Platform } from 'react-native';
import type { AppIconVariantOption } from './settings.service';

export interface ApplyAppIconResult {
  appliedNatively: boolean;
  error?: string;
}

/**
 * Aplica o ícone personalizado na tela inicial do dispositivo quando o módulo nativo
 * `MusicpostrAppIcon` está disponível (build nativo Android / EAS Build).
 * No Expo Go / Web, persiste a preferência sem quebrar o app.
 */
export async function applyNativeAppIcon(
  variant: AppIconVariantOption
): Promise<ApplyAppIconResult> {
  if (Platform.OS === 'web') {
    return { appliedNatively: false };
  }

  try {
    const nativeModule = (NativeModules as any)?.MusicpostrAppIcon;
    if (nativeModule && typeof nativeModule.setAppIcon === 'function') {
      await nativeModule.setAppIcon(variant);
      return { appliedNatively: true };
    }
  } catch (err: any) {
    return {
      appliedNatively: false,
      error: err?.message || 'Não foi possível alterar o ícone do aplicativo.',
    };
  }

  return { appliedNatively: false };
}
