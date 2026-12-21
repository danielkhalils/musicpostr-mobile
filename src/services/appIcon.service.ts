import { NativeModules, Platform } from 'react-native';
import type { AppIconVariantOption } from './settings.service';

export const APP_ICON_SOURCES: Record<AppIconVariantOption, number> = {
  classic: require('../../assets/icon.png'),
  gold: require('../../assets/app-icons/icon-gold.png'),
  neon: require('../../assets/app-icons/icon-neon.png'),
  minimal: require('../../assets/app-icons/icon-minimal.png'),
  retro: require('../../assets/app-icons/icon-retro.png'),
  urban: require('../../assets/app-icons/icon-urban.png'),
  space: require('../../assets/app-icons/icon-space.png'),
  jukebox: require('../../assets/app-icons/icon-jukebox.png'),
  cd: require('../../assets/app-icons/icon-cd.png'),
  vinyl: require('../../assets/app-icons/icon-vinyl.png'),
  pride: require('../../assets/app-icons/icon-pride.png'),
  christmas: require('../../assets/app-icons/icon-christmas.png'),
  halloween: require('../../assets/app-icons/icon-halloween.png'),
  grammy: require('../../assets/app-icons/icon-grammy.png'),
  vma: require('../../assets/app-icons/icon-vma.png'),
  billboard: require('../../assets/app-icons/icon-billboard.png'),
  ama: require('../../assets/app-icons/icon-ama.png'),
  bet: require('../../assets/app-icons/icon-bet.png'),
  mama: require('../../assets/app-icons/icon-mama.png'),
  melon: require('../../assets/app-icons/icon-melon.png'),
};

export function getAppIconSource(variant?: AppIconVariantOption | null): number {
  if (variant && APP_ICON_SOURCES[variant]) {
    return APP_ICON_SOURCES[variant];
  }
  return APP_ICON_SOURCES.classic;
}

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
