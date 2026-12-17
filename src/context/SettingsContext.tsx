import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, AppState, Platform, Vibration } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { translate, type TranslationKey } from '@/i18n/translations';
import { translatePhrase } from '@/i18n/phraseMap';
import {
  DEFAULT_EXTENDED_SETTINGS,
  loadExtendedSettings,
  saveExtendedSettings,
  type AppLanguageOption,
  type DailyLimitOption,
  type ExtendedSettings,
} from '@/services/settings.service';
import { AppEvents } from '@/services/storage';
import { isProfileProActive } from '@/services/profile.service';
import { setActiveRatingScale } from '@/utils/rating';
import { setActiveDateLanguage } from '@/utils/date';

interface SettingsContextValue {
  settings: ExtendedSettings;
  language: AppLanguageOption;
  dailyUsageMinutes: number;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  tr: (text: string) => string;
  updateSetting: <K extends keyof ExtendedSettings>(
    key: K,
    value: ExtendedSettings[K]
  ) => Promise<void>;
  refreshSettings: () => Promise<void>;
  triggerHaptic: (durationMs?: number) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_EXTENDED_SETTINGS,
  language: 'pt-BR',
  dailyUsageMinutes: 0,
  t: (key, params) => translate('pt-BR', key, params),
  tr: (text) => text,
  updateSetting: async () => {},
  refreshSettings: async () => {},
  triggerHaptic: () => {},
});

function getTodayDateKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getDailyLimitMinutes(limit: DailyLimitOption): number | null {
  switch (limit) {
    case '30m':
      return 30;
    case '1h':
      return 60;
    case '2h':
      return 120;
    default:
      return null;
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const { setDarkMode, setHighContrast, setAccentColor, resetThemeToDefaults } = useAppTheme();
  const [settings, setSettings] = useState<ExtendedSettings>(DEFAULT_EXTENDED_SETTINGS);
  const [dailyUsageMinutes, setDailyUsageMinutes] = useState(0);
  const alertedDateRef = useRef<string | null>(null);
  const prevUserIdRef = useRef<string | undefined>(undefined);

  const refreshSettings = useCallback(async () => {
    if (!user?.id) {
      setSettings(DEFAULT_EXTENDED_SETTINGS);
      resetThemeToDefaults();
      return;
    }

    const loaded = await loadExtendedSettings(user.id);
    if (profile && typeof profile.is_pro === 'boolean') {
      const dbIsPro = isProfileProActive(profile);
      if (loaded.isPro !== dbIsPro) {
        loaded.isPro = dbIsPro;
        await saveExtendedSettings(loaded, user.id);
      }
    }
    setSettings(loaded);

    // Restaura cores e tema salvos para a conta logada
    setHighContrast(Boolean(loaded.highContrast));
    setAccentColor(loaded.isPro && loaded.appAccentColor ? loaded.appAccentColor : 'purple');
    if (profile?.theme_preference === 'light') {
      setDarkMode(false);
    } else if (profile?.theme_preference === 'dark') {
      setDarkMode(true);
    }
  }, [user?.id, profile, setDarkMode, setHighContrast, setAccentColor, resetThemeToDefaults]);

  useEffect(() => {
    // Ao desconectar ou trocar de conta, retorna imediatamente ao padrão antes de carregar o próximo usuário
    if (prevUserIdRef.current !== user?.id) {
      prevUserIdRef.current = user?.id;
      setSettings(DEFAULT_EXTENDED_SETTINGS);
      resetThemeToDefaults();
    }
    void refreshSettings();
    const unsub = AppEvents.on('musicpostr:settings-updated', () => {
      void refreshSettings();
    });
    return unsub;
  }, [user?.id, refreshSettings, resetThemeToDefaults]);

  // Escala de notas padronizada em 1 a 10 com casas decimais
  useEffect(() => {
    setActiveRatingScale('10_points');
  }, []);

  // Sync date formatting language globally
  useEffect(() => {
    setActiveDateLanguage(settings.language);
  }, [settings.language]);

  // Sync highContrast with ThemeContext
  useEffect(() => {
    setHighContrast(Boolean(settings.highContrast));
  }, [settings.highContrast, setHighContrast]);

  // Sync web robots meta tag when allowSearchEngineIndexing changes
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      'content',
      settings.allowSearchEngineIndexing ? 'index, follow' : 'noindex, nofollow'
    );
  }, [settings.allowSearchEngineIndexing]);

  // Track daily active foreground usage and trigger reminder when limit is reached
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window === 'undefined') return;

    const today = getTodayDateKey();
    const storageKey = `musicpostr_usage_${user?.id || 'guest'}_${today}`;
    const alertKey = `musicpostr_usage_alerted_${user?.id || 'guest'}_${today}`;

    let alive = true;
    void (async () => {
      try {
        const [rawMinutes, alreadyAlerted] = await Promise.all([
          AsyncStorage.getItem(storageKey),
          AsyncStorage.getItem(alertKey),
        ]);
        if (!alive) return;
        const parsed = Number(rawMinutes);
        setDailyUsageMinutes(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
        if (alreadyAlerted === '1') {
          alertedDateRef.current = today;
        }
      } catch {
        // ignore
      }
    })();

    const interval = setInterval(() => {
      if (AppState.currentState && AppState.currentState !== 'active') return;
      setDailyUsageMinutes((prev) => {
        const next = prev + 1;
        AsyncStorage.setItem(storageKey, String(next)).catch(() => {});
        return next;
      });
    }, 60_000);

    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [user?.id]);

  // Fire daily usage limit alert when reached
  useEffect(() => {
    const limitMinutes = getDailyLimitMinutes(settings.dailyUsageLimit);
    if (!limitMinutes) return;

    const today = getTodayDateKey();
    if (dailyUsageMinutes >= limitMinutes && alertedDateRef.current !== today) {
      alertedDateRef.current = today;
      const alertKey = `musicpostr_usage_alerted_${user?.id || 'guest'}_${today}`;
      AsyncStorage.setItem(alertKey, '1').catch(() => {});

      const limitLabel =
        settings.dailyUsageLimit === '30m'
          ? '30 min'
          : settings.dailyUsageLimit === '1h'
            ? '1h'
            : '2h';

      const title = translate(settings.language, 'moderation.dailyLimitTitle');
      const body = translate(settings.language, 'moderation.dailyLimitBody', {
        limit: limitLabel,
      });

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(`${title}\n\n${body}`);
      } else {
        Alert.alert(title, body);
      }
    }
  }, [dailyUsageMinutes, settings.dailyUsageLimit, settings.language, user?.id]);

  const updateSetting = useCallback(
    async <K extends keyof ExtendedSettings>(key: K, value: ExtendedSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        void saveExtendedSettings(next, user?.id);
        return next;
      });
    },
    [user?.id]
  );

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(settings.language, key, params),
    [settings.language]
  );

  const tr = useCallback(
    (text: string) => translatePhrase(text, settings.language),
    [settings.language]
  );

  const triggerHaptic = useCallback(
    (durationMs = 12) => {
      if (!settings.hapticFeedback) return;
      if (Platform.OS === 'web') return;
      try {
        Vibration.vibrate(durationMs);
      } catch {
        // ignore
      }
    },
    [settings.hapticFeedback]
  );

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      language: settings.language,
      dailyUsageMinutes,
      t,
      tr,
      updateSetting,
      refreshSettings,
      triggerHaptic,
    }),
    [settings, dailyUsageMinutes, t, tr, updateSetting, refreshSettings, triggerHaptic]
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
