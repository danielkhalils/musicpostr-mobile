import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import {
  isStorageFullError,
  purgeDisposableAsyncStorageCaches,
} from './storage';

const envSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || '';
const envSupabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  '';

export const isSupabaseConfigured = Boolean(envSupabaseUrl && envSupabaseAnonKey);

const isWebSSR = Platform.OS === 'web' && typeof window === 'undefined';

if (!isSupabaseConfigured && !isWebSSR) {
  console.warn(
    '[Supabase] Variáveis EXPO_PUBLIC_SUPABASE_URL e/ou EXPO_PUBLIC_SUPABASE_ANON_KEY não configuradas no arquivo .env. O app será iniciado sem conexão com o Supabase.'
  );
}

const supabaseUrl = isSupabaseConfigured ? envSupabaseUrl : 'https://placeholder.supabase.co';
const supabaseAnonKey = isSupabaseConfigured ? envSupabaseAnonKey : 'placeholder-anon-key';

const authMemoryFallback = new Map<string, string>();

/**
 * Storage resiliente para o Supabase Auth:
 * se o SQLite do AsyncStorage (limite 6MB no Android) encher com caches temporários,
 * limpa automaticamente os caches descartáveis e refaz a gravação da sessão sem quebrar o app.
 */
const safeSupabaseStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const val = await AsyncStorage.getItem(key);
      if (val !== null) {
        authMemoryFallback.set(key, val);
        return val;
      }
    } catch {
      // Fallback para memória
    }
    return authMemoryFallback.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    authMemoryFallback.set(key, value);
    try {
      await AsyncStorage.setItem(key, value);
    } catch (err) {
      if (isStorageFullError(err)) {
        await purgeDisposableAsyncStorageCaches();
        try {
          await AsyncStorage.setItem(key, value);
          return;
        } catch {
          // Mantém sessão em memória sem lançar Uncaught Promise Rejection
        }
      }
    }
  },
  async removeItem(key: string): Promise<void> {
    authMemoryFallback.delete(key);
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    ...(isWebSSR ? {} : { storage: safeSupabaseStorage }),
    autoRefreshToken: isSupabaseConfigured && !isWebSSR,
    persistSession: isSupabaseConfigured && !isWebSSR,
    detectSessionInUrl: Platform.OS === 'web' && !isWebSSR,
    flowType: 'pkce',
  },
});

if (isSupabaseConfigured && !isWebSSR) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}