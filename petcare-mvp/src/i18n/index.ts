import React, { createContext, useContext, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { translations, Language, TranslationKey } from './translations';
import { upperLocalized } from './casing';

export { upperLocalized };

export type { Language, TranslationKey };

const LANG_KEY = 'petcare-language';

const ALL_LANGS: Language[] = [
  'en', 'tr', 'de', 'es', 'pt-BR', 'fr', 'ja', 'it',
  'ko', 'nl', 'zh-CN', 'ar', 'pl', 'ru',
];

interface I18nContextValue {
  language: Language;
  isRTL: boolean;
  t: (key: TranslationKey) => string;
  /** Locale-aware upper case, for section labels. Use this instead of String.toUpperCase(). */
  upper: (text: string) => string;
  setLanguage: (lang: Language) => void;
}

const I18nContext = createContext<I18nContextValue>({
  language: 'en',
  isRTL: false,
  t: (key) => key,
  upper: (text) => text.toUpperCase(),
  setLanguage: () => {},
});

function detectLanguage(): Language {
  try {
    const code = (getLocales()[0]?.languageCode ?? 'en').toLowerCase();
    const map: Record<string, Language> = {
      tr: 'tr', de: 'de', es: 'es', fr: 'fr', ja: 'ja', it: 'it', pt: 'pt-BR',
      ko: 'ko', nl: 'nl', zh: 'zh-CN', ar: 'ar', pl: 'pl', ru: 'ru',
    };
    return map[code] ?? 'en';
  } catch {
    return 'en';
  }
}

/** The language last shown, for code that runs outside the provider (like the error screen). */
let activeLanguage: Language | null = null;
export function currentLanguage(): Language {
  return activeLanguage ?? detectLanguage();
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLang] = useState<Language>(detectLanguage());
  activeLanguage = language;

  React.useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(LANG_KEY)
      .then((saved) => {
        if (mounted && saved && ALL_LANGS.includes(saved as Language)) {
          setLang(saved as Language);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    if (!ALL_LANGS.includes(lang)) return;
    setLang(lang);
    AsyncStorage.setItem(LANG_KEY, lang).catch(() => {});
  }, []);

  const t = useCallback(
    (key: TranslationKey): string =>
      (translations[language] as Record<TranslationKey, string>)?.[key] ??
      translations.en[key] ??
      key,
    [language]
  );

  const upper = useCallback((text: string) => upperLocalized(text, language), [language]);

  const isRTL = language === 'ar';

  return React.createElement(
    I18nContext.Provider,
    { value: { language, isRTL, t, upper, setLanguage } },
    children
  );
};

export const useTranslation = () => useContext(I18nContext);
