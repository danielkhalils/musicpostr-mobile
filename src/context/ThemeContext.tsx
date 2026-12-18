import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { Storage } from '@/services/storage';
import {
  APP_ACCENT_COLORS,
  type AppAccentColorOption,
} from '@/services/settings.service';

export interface AppThemeColors {
  isDark: boolean;
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  input: string;
  destructive: string;
  amber: string;
  emerald: string;
  rose: string;
}

export const DARK_PALETTE: AppThemeColors = {
  isDark: true,
  background: '#09090b',
  foreground: '#fafafa',
  card: '#18181b',
  cardForeground: '#fafafa',
  primary: '#8b5cf6',
  primaryForeground: '#ffffff',
  secondary: '#27272a',
  secondaryForeground: '#fafafa',
  muted: '#27272a',
  mutedForeground: '#a1a1aa',
  border: '#27272a',
  input: '#3f3f46',
  destructive: '#ef4444',
  amber: '#f59e0b',
  emerald: '#10b981',
  rose: '#f43f5e',
};

export const LIGHT_PALETTE: AppThemeColors = {
  isDark: false,
  background: '#ffffff',
  foreground: '#09090b',
  card: '#ffffff',
  cardForeground: '#09090b',
  primary: '#7c3aed',
  primaryForeground: '#ffffff',
  secondary: '#f4f4f5',
  secondaryForeground: '#18181b',
  muted: '#f4f4f5',
  mutedForeground: '#71717a',
  border: '#e4e4e7',
  input: '#e4e4e7',
  destructive: '#ef4444',
  amber: '#f59e0b',
  emerald: '#10b981',
  rose: '#f43f5e',
};

export const DARK_HIGH_CONTRAST_PALETTE: AppThemeColors = {
  ...DARK_PALETTE,
  background: '#000000',
  card: '#121215',
  foreground: '#ffffff',
  cardForeground: '#ffffff',
  mutedForeground: '#d4d4d8',
  border: '#52525b',
  input: '#71717a',
  primary: '#a78bfa',
};

export const LIGHT_HIGH_CONTRAST_PALETTE: AppThemeColors = {
  ...LIGHT_PALETTE,
  background: '#ffffff',
  card: '#ffffff',
  foreground: '#000000',
  cardForeground: '#000000',
  mutedForeground: '#3f3f46',
  border: '#a1a1aa',
  input: '#71717a',
  primary: '#6d28d9',
};

interface ThemeContextValue {
  isDark: boolean;
  highContrast: boolean;
  accentColor: AppAccentColorOption;
  colors: AppThemeColors;
  toggleTheme: () => void;
  setDarkMode: (val: boolean) => void;
  setHighContrast: (val: boolean) => void;
  setAccentColor: (val: AppAccentColorOption) => void;
  resetThemeToDefaults: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: true,
  highContrast: false,
  accentColor: 'purple',
  colors: DARK_PALETTE,
  toggleTheme: () => {},
  setDarkMode: () => {},
  setHighContrast: () => {},
  setAccentColor: () => {},
  resetThemeToDefaults: () => {},
});

const THEME_STORAGE_KEY = 'musicpostr_theme';
const HIGH_CONTRAST_STORAGE_KEY = 'musicpostr_high_contrast';
const ACCENT_COLOR_STORAGE_KEY = 'musicpostr_accent_color';

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = Storage.getItem(THEME_STORAGE_KEY);
    return saved ? saved === 'dark' : true;
  });

  const [highContrast, setHighContrastState] = useState<boolean>(() => {
    const saved = Storage.getItem(HIGH_CONTRAST_STORAGE_KEY);
    return saved === 'true';
  });

  const [accentColor, setAccentColorState] = useState<AppAccentColorOption>(() => {
    const saved = Storage.getItem(ACCENT_COLOR_STORAGE_KEY) as AppAccentColorOption | null;
    return saved && saved in APP_ACCENT_COLORS ? saved : 'purple';
  });

  const setDarkMode = useCallback((val: boolean) => {
    setIsDark(val);
    Storage.setItem(THEME_STORAGE_KEY, val ? 'dark' : 'light');
  }, []);

  const setHighContrast = useCallback((val: boolean) => {
    setHighContrastState(val);
    Storage.setItem(HIGH_CONTRAST_STORAGE_KEY, val ? 'true' : 'false');
  }, []);

  const setAccentColor = useCallback((val: AppAccentColorOption) => {
    setAccentColorState(val);
    Storage.setItem(ACCENT_COLOR_STORAGE_KEY, val);
  }, []);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      Storage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      return next;
    });
  }, []);

  const resetThemeToDefaults = useCallback(() => {
    setIsDark(true);
    setHighContrastState(false);
    setAccentColorState('purple');
    Storage.removeItem(THEME_STORAGE_KEY);
    Storage.removeItem(HIGH_CONTRAST_STORAGE_KEY);
    Storage.removeItem(ACCENT_COLOR_STORAGE_KEY);
  }, []);

  const value = useMemo(() => {
    const baseColors = isDark
      ? highContrast
        ? DARK_HIGH_CONTRAST_PALETTE
        : DARK_PALETTE
      : highContrast
        ? LIGHT_HIGH_CONTRAST_PALETTE
        : LIGHT_PALETTE;
    const accentMeta = APP_ACCENT_COLORS[accentColor] || APP_ACCENT_COLORS.purple;
    const colors: AppThemeColors =
      accentColor === 'purple'
        ? baseColors
        : {
            ...baseColors,
            primary: isDark ? accentMeta.dark : accentMeta.light,
          };
    return {
      isDark,
      highContrast,
      accentColor,
      colors,
      toggleTheme,
      setDarkMode,
      setHighContrast,
      setAccentColor,
      resetThemeToDefaults,
    };
  }, [isDark, highContrast, accentColor, toggleTheme, setDarkMode, setHighContrast, setAccentColor, resetThemeToDefaults]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
