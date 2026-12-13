import type { AppLanguageOption } from '@/services/settings.service';

const SHORT_MONTHS: Record<AppLanguageOption, string[]> = {
  'pt-BR': ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
  'en-US': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  'es-ES': ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
};

let activeDateLanguage: AppLanguageOption = 'pt-BR';

export function setActiveDateLanguage(lang: AppLanguageOption): void {
  activeDateLanguage = lang;
}

export function getActiveDateLanguage(): AppLanguageOption {
  return activeDateLanguage;
}

/**
 * Formata uma data ISO no padrão compacto utilizado em redes sociais,
 * respeitando o idioma ativo do aplicativo (pt-BR, en-US ou es-ES).
 */
export function formatSocialDate(
  isoDate?: string | null,
  options?: { fallback?: string | null; isEdited?: boolean; language?: AppLanguageOption }
): string {
  const lang = options?.language ?? activeDateLanguage;
  const editedWord =
    lang === 'en-US' ? 'edited' : lang === 'es-ES' ? 'editado' : 'editado';
  const nowWord =
    lang === 'en-US' ? 'now' : lang === 'es-ES' ? 'ahora' : 'agora';
  const weekUnit =
    lang === 'en-US' ? 'w' : lang === 'es-ES' ? 'sem' : 'sem';
  const suffix = options?.isEdited ? ` · ${editedWord}` : '';

  if (isoDate) {
    const parsed = new Date(isoDate);
    if (!Number.isNaN(parsed.getTime())) {
      const now = new Date();
      const diffMs = Math.max(0, now.getTime() - parsed.getTime());
      const diffMin = Math.floor(diffMs / 60000);

      if (diffMin < 1) return `${nowWord}${suffix}`;
      if (diffMin < 60) return `${diffMin} min${suffix}`;

      const diffHours = Math.floor(diffMin / 60);
      if (diffHours < 24) return `${diffHours} h${suffix}`;

      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays} d${suffix}`;

      if (diffDays < 28) {
        const diffWeeks = Math.floor(diffDays / 7);
        return `${diffWeeks} ${weekUnit}${suffix}`;
      }

      const day = parsed.getDate();
      const month = (SHORT_MONTHS[lang] || SHORT_MONTHS['pt-BR'])[parsed.getMonth()];
      const year = parsed.getFullYear();

      if (lang === 'en-US') {
        return year === now.getFullYear()
          ? `${month} ${day}${suffix}`
          : `${month} ${day}, ${year}${suffix}`;
      }

      if (year === now.getFullYear()) {
        return `${day} de ${month}${suffix}`;
      }
      return `${day} de ${month} de ${year}${suffix}`;
    }
  }

  const fallback = options?.fallback?.trim();
  if (fallback) return fallback;
  return `${nowWord}${suffix}`;
}
