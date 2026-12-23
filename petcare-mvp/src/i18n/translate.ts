import { translations, Language, TranslationKey } from './translations';

/** Looks a key up outside React (for notifications and plain helpers), falling back to English. */
export function translate(language: Language, key: TranslationKey): string {
  return (translations[language] as Record<string, string> | undefined)?.[key] ?? translations.en[key] ?? key;
}

/** Fills {name}-style placeholders. Unknown placeholders are left as they are. */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
