import { useCallback, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { AppEvents } from '@/services/storage';

/**
 * Detecta a direção do scroll para contrair (rolar para baixo) ou expandir (rolar para cima / topo)
 * o menu inferior flutuante de forma suave.
 */
export function useTabBarScroll() {
  const lastYRef = useRef(0);
  const isCompactRef = useRef(false);

  const handleTabBarScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const currentY = Math.max(0, e.nativeEvent.contentOffset.y);
      const dy = currentY - lastYRef.current;

      if (currentY <= 16) {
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
        if (isCompactRef.current) {
          isCompactRef.current = false;
          AppEvents.emit('musicpostr:tabbar-expand');
        }
        lastYRef.current = currentY;
      }
    },
    []
  );

  return handleTabBarScroll;
}
