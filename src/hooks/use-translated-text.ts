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
export function useTranslatedText(text?: string | null): string {
  const { language } = useSettings();
  const [translated, setTranslated] = useState<string>(() =>
    translateMetadataSync(text, language)
  );

  useEffect(() => {
    const raw = (text || '').trim();
    if (!raw) {
      setTranslated('');
      return;
    }

    const syncVal = translateMetadataSync(raw, language);
    setTranslated(syncVal);

    let alive = true;
    void translateDynamicText(raw, language).then((res) => {
      if (alive && res) {
        setTranslated(res);
      }
    });

    return () => {
      alive = false;
    };
  }, [text, language]);

  return translated;
}
