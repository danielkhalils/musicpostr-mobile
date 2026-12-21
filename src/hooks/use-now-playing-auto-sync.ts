import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import {
  detectLocalNowPlaying,
  markListeningStoryStopped,
  NOW_PLAYING_GRACE_MS,
  publishListeningStory,
  refreshListeningStoryHeartbeat,
  startNativeNowPlayingListener,
  type LocalNowPlayingResult,
} from '@/services/listeningStory.service';

const POLL_INTERVAL_MS = 5000;
const HEARTBEAT_INTERVAL_MS = 60_000;

/**
 * Monitora continuamente a música tocando no aparelho quando o usuário ativa
 * "Ouvindo agora" (Musicpro):
 * - Atualiza o Music Story e adiciona ao histórico de 24h sempre que a faixa mudar;
 * - Mantém o estado "Tocando agora" ativo por 3 minutos após o usuário pausar/parar;
 * - Após 3 minutos sem reprodução, marca como pausado preservando o histórico de 24h.
 */
export function useNowPlayingAutoSync() {
  const { user, session } = useAuth();
  const { settings, updateSetting } = useSettings();

  const isEnabled = Boolean(session && user?.id && settings.isPro && settings.showNowPlaying);
  const lastSyncedSignatureRef = useRef<string>('');
  const lastHeartbeatAtRef = useRef<number>(0);
  const isMarkedStoppedRef = useRef<boolean>(false);
  const stopGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncingRef = useRef(false);

  const clearStopGraceTimer = useCallback(() => {
    if (stopGraceTimerRef.current) {
      clearTimeout(stopGraceTimerRef.current);
      stopGraceTimerRef.current = null;
    }
  }, []);

  const scheduleStopAfterGrace = useCallback(() => {
    if (!user?.id || isMarkedStoppedRef.current || stopGraceTimerRef.current) {
      return;
    }
    const uid = user.id;
    stopGraceTimerRef.current = setTimeout(() => {
      stopGraceTimerRef.current = null;
      isMarkedStoppedRef.current = true;
      void markListeningStoryStopped(uid);
    }, NOW_PLAYING_GRACE_MS);
  }, [user?.id]);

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
      if (!user?.id) return;

      // Se a reprodução parou/pausou ou nenhuma faixa está tocando, inicia a janela de 3 minutos
      if (!res.trackTitle || res.isPlaying === false) {
        if (lastSyncedSignatureRef.current) {
          scheduleStopAfterGrace();
        }
        return;
      }

      // Música está tocando: cancela qualquer contagem regressiva de parada
      clearStopGraceTimer();
      isMarkedStoppedRef.current = false;

      const trackTitle = res.trackTitle.trim();
      const artistName = (res.artistName || '').trim() || 'Artista';
      const signature = `${trackTitle.toLowerCase()}|${artistName.toLowerCase()}`;
      const now = Date.now();

      if (signature === lastSyncedSignatureRef.current) {
        // Mesma faixa ainda tocando: envia heartbeat a cada 60s para manter "Tocando agora" ativo
        if (now - lastHeartbeatAtRef.current >= HEARTBEAT_INTERVAL_MS) {
          lastHeartbeatAtRef.current = now;
          void refreshListeningStoryHeartbeat(user.id);
        }
        return;
      }

      if (syncingRef.current) return;

      syncingRef.current = true;
      try {
        lastSyncedSignatureRef.current = signature;
        lastHeartbeatAtRef.current = now;
        await updateSetting('nowPlayingTrack', trackTitle);
        await updateSetting('nowPlayingArtist', artistName);
        await publishListeningStory({
          userId: user.id,
          trackTitle,
          artistName,
          albumTitle: res.albumTitle,
          albumCover: res.artworkUrl,
          durationSec: res.durationSec,
          sourceApp: res.sourceApp || 'Streaming',
        });
      } catch {
        lastSyncedSignatureRef.current = '';
      } finally {
        syncingRef.current = false;
      }
    },
    [user?.id, updateSetting, clearStopGraceTimer, scheduleStopAfterGrace]
  );

  const pollNowPlaying = useCallback(async () => {
    if (!isEnabled) return;
    const res = await detectLocalNowPlaying();
    if (!res.supported || res.needsPermission) return;
    await applyDetectedTrack(res);
  }, [isEnabled, applyDetectedTrack]);

  useEffect(() => {
    if (!isEnabled) {
      clearStopGraceTimer();
      return;
    }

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
      clearStopGraceTimer();
    };
  }, [isEnabled, pollNowPlaying, applyDetectedTrack, clearStopGraceTimer]);
}
