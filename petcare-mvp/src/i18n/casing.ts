import type { Language } from './translations';

/** BCP 47 tags for locale-aware casing (Turkish "i" → "İ", not "I"). */
const LOCALE_TAGS: Record<Language, string> = {
  en: 'en-US', tr: 'tr-TR', de: 'de-DE', es: 'es-ES', 'pt-BR': 'pt-BR', fr: 'fr-FR', ja: 'ja-JP',
  it: 'it-IT', ko: 'ko-KR', nl: 'nl-NL', 'zh-CN': 'zh-CN', ar: 'ar', pl: 'pl-PL', ru: 'ru-RU',
};

/** Upper-cases text with the language's own rules. Falls back to plain toUpperCase if Intl is missing. */
export function upperLocalized(text: string, language: Language): string {
  try {
    return text.toLocaleUpperCase(LOCALE_TAGS[language] ?? 'en-US');
  } catch {
    return text.toUpperCase();
  }
}
