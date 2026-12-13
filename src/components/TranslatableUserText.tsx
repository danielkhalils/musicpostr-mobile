import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { Languages } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import {
  isDifferentLanguageFromUser,
  translateUserContent,
} from '@/services/translation.service';

interface TranslatableUserTextProps {
  text: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  quote?: boolean;
  compact?: boolean;
  /** Renderizador customizado opcional (ex: destaque de @menções) */
  renderContent?: (displayText: string) => React.ReactNode;
}

/**
 * Exibe sempre o texto original escrito pelo usuário (review, comentário, etc.).
 * Quando o usuário está logado e o idioma do texto é diferente do idioma configurado,
 * exibe o botão discreto "Traduzir" para tradução sob demanda.
 */
export function TranslatableUserText({
  text,
  style,
  numberOfLines,
  quote = false,
  compact = false,
  renderContent,
}: TranslatableUserTextProps) {
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const { language, tr, triggerHaptic } = useSettings();

  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  // Reseta a tradução se o texto ou o idioma do usuário mudar
  useEffect(() => {
    setTranslatedText(null);
    setShowTranslated(false);
    setIsTranslating(false);
  }, [text, language]);

  const canTranslate = useMemo(() => {
    if (!user) return false;
    return isDifferentLanguageFromUser(text, language);
  }, [user, text, language]);

  const handleToggleTranslate = async () => {
    if (isTranslating) return;
    triggerHaptic(8);

    if (showTranslated) {
      setShowTranslated(false);
      return;
    }

    if (translatedText) {
      setShowTranslated(true);
      return;
    }

    setIsTranslating(true);
    try {
      const result = await translateUserContent(text, language);
      setTranslatedText(result);
      setShowTranslated(true);
    } finally {
      setIsTranslating(false);
    }
  };

  const displayText = showTranslated && translatedText ? translatedText : text;

  return (
    <View style={styles.container}>
      {renderContent ? (
        renderContent(displayText)
      ) : (
        <Text style={style} numberOfLines={numberOfLines}>
          {quote ? `“${displayText}”` : displayText}
        </Text>
      )}

      {canTranslate && (
        <TouchableOpacity
          onPress={() => void handleToggleTranslate()}
          disabled={isTranslating}
          activeOpacity={0.72}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={styles.translateBtn}
        >
          {isTranslating ? (
            <ActivityIndicator size={11} color={colors.primary} />
          ) : (
            <Languages size={compact ? 11 : 12} color={colors.primary} />
          )}
          <Text
            style={[
              styles.translateBtnText,
              {
                color: colors.primary,
                fontSize: compact ? 10.5 : 11,
              },
            ]}
          >
            {isTranslating
              ? tr('Traduzindo...')
              : showTranslated
                ? tr('Ver original')
                : tr('Traduzir')}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  translateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 2,
  },
  translateBtnText: {
    fontWeight: '700',
  },
});
