import type { RatingScaleOption } from '@/services/settings.service';

export function setActiveRatingScale(_scale: RatingScaleOption): void {
  // Escala padronizada globalmente em 1 a 10 com décimos (ex: 1.2, 3.5, 10)
}

export function getActiveRatingScale(): RatingScaleOption {
  return '10_points';
}

/**
 * Formata uma nota musical na escala padrão de 1 a 10 com casas decimais
 * (ex: 1.2, 3.5, 8.7, 10).
 */
export function formatRating(
  value: number | string | null | undefined,
  _scaleOverride?: RatingScaleOption
): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '0';

  const clamped = Math.min(10, Math.max(1, num));
  const rounded = Math.round(clamped * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
