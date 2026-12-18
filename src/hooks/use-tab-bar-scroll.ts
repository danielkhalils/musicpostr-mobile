import { useCallback, useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { AppEvents } from '@/services/storage';

const IDLE_EXPAND_DELAY_MS = 450;

/**
 * Detecta a direção do scroll para contrair (rolar para baixo) ou expandir (rolar para cima,
 * topo ou ao parar de rolar) o menu inferior flutuante de forma suave.
 */
export function useTabBarScroll() {
  const lastYRef = useRef(0);
  const isCompactRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearIdleTimer();
    };
  }, [clearIdleTimer]);

  const scheduleExpandOnIdle = useCallback(() => {
    clearIdleTimer();
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      if (isCompactRef.current) {
        isCompactRef.current = false;
        AppEvents.emit('musicpostr:tabbar-expand');
      }
    }, IDLE_EXPAND_DELAY_MS);
  }, [clearIdleTimer]);

  const handleTabBarScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const currentY = Math.max(0, e.nativeEvent.contentOffset.y);
      const dy = currentY - lastYRef.current;

      if (currentY <= 16) {
        clearIdleTimer();
        if (isCompactRef.current) {
          isCompactRef.current = false;
          AppEvents.emit('musicpostr:tabbar-expand');
        }
        lastYRef.current = currentY;
        return;
      }

      if (dy > 10 && currentY > 28) {
        if (!isCompactRef.current) {
          isCompactRef.current = true;
          AppEvents.emit('musicpostr:tabbar-compact');
        }
        lastYRef.current = currentY;
      } else if (dy < -10) {
        clearIdleTimer();
        if (isCompactRef.current) {
          isCompactRef.current = false;
          AppEvents.emit('musicpostr:tabbar-expand');
        }
        lastYRef.current = currentY;
      }

      if (isCompactRef.current) {
        scheduleExpandOnIdle();
      }
    },
    [clearIdleTimer, scheduleExpandOnIdle]
  );

  return handleTabBarScroll;
}
