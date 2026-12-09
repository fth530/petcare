import {
  differenceInYears,
  differenceInMonths,
  differenceInDays,
  parseISO,
  format,
  Locale,
} from 'date-fns';
import {
  enUS,
  tr,
  de,
  es,
  ptBR,
  fr,
  ja,
  it,
  ko,
  nl,
  zhCN,
  ar,
  pl,
  ru,
} from 'date-fns/locale';
import type { Language, TranslationKey } from '../i18n/translations';

const DATE_LOCALES: Record<Language, Locale> = {
  en: enUS,
  tr,
  de,
  es,
  'pt-BR': ptBR,
  fr,
  ja,
  it,
  ko,
  nl,
  'zh-CN': zhCN,
  ar,
  pl,
  ru,
};

export function getDateLocale(language: Language): Locale {
  return DATE_LOCALES[language] ?? enUS;
}

export function formatLocalizedDate(
  input: string | Date,
  pattern: string,
  language: Language
): string {
  try {
    const date = typeof input === 'string' ? parseISO(input) : input;
    return format(date, pattern, { locale: getDateLocale(language) });
  } catch {
    return typeof input === 'string' ? input : '';
  }
}

export function calculateAge(dateOfBirth: string): { years: number; months: number; days: number } {
  const dob = parseISO(dateOfBirth);
  const now = new Date();
  const years = differenceInYears(now, dob);
  const months = differenceInMonths(now, dob) % 12;
  const days = differenceInDays(now, dob) % 30;
  return { years, months, days };
}

export function formatAge(dateOfBirth: string, t: (key: TranslationKey) => string): string {
  const { years, months, days } = calculateAge(dateOfBirth);
  if (years > 0) {
    return months > 0
      ? `${years} ${t('year')} ${months} ${t('month')}`
      : `${years} ${t('year')}`;
  }
  if (months > 0) return `${months} ${t('month')}`;
  return `${days} ${t('day')}`;
}

export function todayPrefix(): string {
  return new Date().toISOString().split('T')[0];
}
