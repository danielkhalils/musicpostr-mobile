import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const memoryStore = new Map<string, string>();
type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

const PERSISTED_PREFIX = 'musicpostr_';
// Chaves essenciais do usuário que NUNCA são removidas na limpeza automática de cache
const PROTECTED_KEY_PREFIXES = [
  'sb-',
  'supabase.',
  'musicpostr_ext_settings_',
  'musicpostr_theme',
  'musicpostr_high_contrast',
  'musicpostr_notif_',
  'musicpostr_security_',
  'musicpostr_login_',
  'musicpostr_trusted_',
  'musicpostr_2fa_',
  'musicpostr_usage_',
  'musicpostr_timeline_intro',
];
// Evita gravar blobs gigantes no SQLite de 6 MB do AsyncStorage no Android
const MAX_PERSISTED_VALUE_BYTES = 80_000;

let hydrationStarted = false;
let hydrationDone = false;
let purgeInFlight: Promise<number> | null = null;

function isProtectedStorageKey(key: string): boolean {
  return PROTECTED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function isStorageFullError(err: unknown): boolean {
  const msg =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as any).message)
        : '';
  return /SQLITE_FULL|database or disk is full|QuotaExceededError|code 13/i.test(msg);
}

/**
 * Remove caches temporários/descartáveis do AsyncStorage para liberar espaço no SQLite do Android (limite 6MB),
 * preservando sessão do Supabase, configurações, tema, notificações e segurança do usuário.
 */
export async function purgeDisposableAsyncStorageCaches(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  if (purgeInFlight) return purgeInFlight;

  purgeInFlight = (async () => {
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const disposableKeys = allKeys.filter((k) => !isProtectedStorageKey(k));
      if (disposableKeys.length === 0) return 0;

      // Remove em lotes para evitar estourar transação SQLite
      const BATCH_SIZE = 50;
      for (let i = 0; i < disposableKeys.length; i += BATCH_SIZE) {
        const batch = disposableKeys.slice(i, i + BATCH_SIZE);
        await AsyncStorage.multiRemove(batch).catch(() => {});
      }
      return disposableKeys.length;
    } catch {
      return 0;
    } finally {
      purgeInFlight = null;
    }
  })();

  return purgeInFlight;
}

async function hydrateFromAsyncStorage(): Promise<void> {
  if (Platform.OS === 'web' || hydrationStarted) return;
  hydrationStarted = true;
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const disposableKeys = allKeys.filter((k) => !isProtectedStorageKey(k));

    // Limpeza preventiva se houver muitos caches acumulados no SQLite
    if (disposableKeys.length > 60) {
      await purgeDisposableAsyncStorageCaches();
    }

    const refreshedKeys = disposableKeys.length > 60 ? await AsyncStorage.getAllKeys() : allKeys;
    const targetKeys = refreshedKeys.filter((k) => k.startsWith(PERSISTED_PREFIX));
    if (targetKeys.length > 0) {
      const pairs = await AsyncStorage.multiGet(targetKeys);
      for (const [key, value] of pairs) {
        if (value !== null && !memoryStore.has(key)) {
          memoryStore.set(key, value);
        }
      }
    }
  } catch {
    // ignore storage hydration errors
  } finally {
    hydrationDone = true;
    AppEvents.emit('storage:hydrated');
  }
}

export function isStorageHydrated(): boolean {
  return Platform.OS === 'web' || hydrationDone;
}

export function onStorageHydrated(listener: Listener): () => void {
  if (isStorageHydrated()) {
    listener();
    return () => {};
  }
  return AppEvents.on('storage:hydrated', listener);
}

// Inicia hidratação do cache persistente em background no mobile
void hydrateFromAsyncStorage();

export const Storage = {
  getItem(key: string): string | null {
    if (memoryStore.has(key)) {
      return memoryStore.get(key) ?? null;
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const val = localStorage.getItem(key);
        if (val !== null) {
          memoryStore.set(key, val);
        }
        return val;
      } catch {
        return null;
      }
    }
    return null;
  },

  setItem(key: string, value: string): void {
    memoryStore.set(key, value);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(key, value);
      } catch {
        // ignore storage quota errors
      }
    } else if (Platform.OS !== 'web' && key.startsWith(PERSISTED_PREFIX)) {
      if (!isProtectedStorageKey(key) && value.length > MAX_PERSISTED_VALUE_BYTES) {
        return;
      }
      AsyncStorage.setItem(key, value).catch((err) => {
        if (isStorageFullError(err)) {
          void purgeDisposableAsyncStorageCaches().then(() => {
            if (isProtectedStorageKey(key)) {
              AsyncStorage.setItem(key, value).catch(() => {});
            }
          });
        }
      });
    }
  },

  removeItem(key: string): void {
    memoryStore.delete(key);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
    } else if (Platform.OS !== 'web' && key.startsWith(PERSISTED_PREFIX)) {
      AsyncStorage.removeItem(key).catch(() => {
        // ignore
      });
    }
  },
};

export const AppEvents = {
  emit(event: string): void {
    const set = listeners.get(event);
    if (set) {
      set.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore listener error
        }
      });
    }
  },

  on(event: string, listener: Listener): () => void {
    if (!listeners.has(event)) {
      listeners.set(event, new Set());
    }
    listeners.get(event)!.add(listener);
    return () => {
      listeners.get(event)?.delete(listener);
    };
  },
};
