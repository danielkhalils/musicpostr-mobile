import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  detectLocalNowPlaying,
  publishListeningStory,
  startNativeNowPlayingListener,
  type LocalNowPlayingResult,
} from '@/services/listeningStory.service';

const POLL_INTERVAL_MS = 5000;

/**
 * Monitora continuamente a música tocando no aparelho quando o usuário ativa
 * "Ouvindo agora" (Musicpro), atualizando automaticamente o perfil e o Music Story
 * em tempo real sempre que a faixa mudar.
 */
export function useNowPlayingAutoSync() {
  const { user, session } = useAuth();
  const { settings, updateSetting } = useSettings();

  const isEnabled = Boolean(session && user?.id && settings.isPro && settings.showNowPlaying);
  const lastSyncedSignatureRef = useRef<string>('');
  const syncingRef = useRef(false);

  // Mantém a assinatura sincronizada com o estado inicial salvo nas configurações
  useEffect(() => {
    if (settings.nowPlayingTrack) {
      lastSyncedSignatureRef.current = `${settings.nowPlayingTrack.trim().toLowerCase()}|${(
        settings.nowPlayingArtist || ''
      )
        .trim()
        .toLowerCase()}`;
    } else {
      lastSyncedSignatureRef.current = '';
    }
  }, [settings.nowPlayingTrack, settings.nowPlayingArtist]);

  const applyDetectedTrack = useCallback(
    async (res: LocalNowPlayingResult) => {
      if (!user?.id || !res.trackTitle) return;
      const trackTitle = res.trackTitle.trim();
      const artistName = (res.artistName || '').trim() || 'Artista';
      const signature = `${trackTitle.toLowerCase()}|${artistName.toLowerCase()}`;

      if (signature === lastSyncedSignatureRef.current || syncingRef.current) {
        return;
      }

      syncingRef.current = true;
      try {
        lastSyncedSignatureRef.current = signature;
        await updateSetting('nowPlayingTrack', trackTitle);
        await updateSetting('nowPlayingArtist', artistName);
        await publishListeningStory({
          userId: user.id,
          trackTitle,
          artistName,
          albumTitle: res.albumTitle,
          sourceApp: res.sourceApp || 'Streaming',
        });
      } catch {
        // Permite nova tentativa no próximo ciclo em caso de falha transitória
        lastSyncedSignatureRef.current = '';
      } finally {
        syncingRef.current = false;
      }
    },
    [user?.id, updateSetting]
  );

  const pollNowPlaying = useCallback(async () => {
    if (!isEnabled) return;
    const res = await detectLocalNowPlaying();
    if (res.trackTitle) {
      await applyDetectedTrack(res);
    }
  }, [isEnabled, applyDetectedTrack]);

  useEffect(() => {
    if (!isEnabled) return;

    // 1. Detecta imediatamente ao ativar
    void pollNowPlaying();

    // 2. Listener nativo em tempo real (Android MediaSessionManager)
    const stopNativeListener = startNativeNowPlayingListener((track) => {
      void applyDetectedTrack(track);
    });

    // 3. Fallback via polling leve enquanto o app está ativo
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        void pollNowPlaying();
      }
    }, POLL_INTERVAL_MS);

    // 4. Sincroniza ao voltar para o app
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void pollNowPlaying();
      }
    });

    return () => {
      stopNativeListener();
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [isEnabled, pollNowPlaying, applyDetectedTrack]);
}
