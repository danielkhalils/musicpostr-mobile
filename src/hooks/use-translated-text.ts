import { useEffect, useState } from 'react';
import { useSettings } from '@/context/SettingsContext';
import {
  translateDynamicText,
  translateMetadataSync,
} from '@/services/translation.service';

/**
 * Hook que traduz automaticamente textos dinâmicos (ex: descrição/bio de artista,
 * descrição de gravadora, gêneros e metadados) sempre que o idioma do aplicativo mudar.
 */
export function useTranslatedText(
  text?: string | null,
  options?: { waitForTranslation?: boolean }
): string {
  const { language } = useSettings();
  const waitForTranslation = Boolean(options?.waitForTranslation);
  const [translated, setTranslated] = useState<string>(() =>
    waitForTranslation ? '' : translateMetadataSync(text, language)
  );

  useEffect(() => {
    const raw = (text || '').trim();
    if (!raw) {
      setTranslated('');
      return;
    }

    if (waitForTranslation) {
      setTranslated('');
    } else {
      const syncVal = translateMetadataSync(raw, language);
      setTranslated(syncVal);
    }

    let alive = true;
    void translateDynamicText(raw, language).then((res) => {
      if (alive && res) {
        setTranslated(res);
      }
    });

    return () => {
      alive = false;
    };
  }, [text, language, waitForTranslation]);

  return translated;
}
