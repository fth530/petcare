import {
  differenceInYears,
  differenceInMonths,
  differenceInDays,
  parseISO,
  format,
  isValid,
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

/** Languages that write the day after the month name ("Dec 22"). */
const MONTH_FIRST: Language[] = ['en', 'ja', 'ko', 'zh-CN'];

/**
 * Adapts an English-style pattern to the language: 24-hour clock everywhere but English,
 * and day-before-month ("22 Ara") for languages that write dates that way.
 */
export function localizePattern(pattern: string, language: Language): string {
  if (language === 'en') return pattern;
  let p = pattern.replace(/h:mm a/g, 'HH:mm');
  if (!MONTH_FIRST.includes(language)) {
    p = p
      .replace(/MMM d, yyyy/g, 'd MMM yyyy')
      .replace(/MMM d yyyy/g, 'd MMM yyyy')
      .replace(/^MMM d$/, 'd MMM')
      .replace(/^MMM d(\W)/, 'd MMM$1')
      .replace(/^MM\/dd$/, 'dd.MM');
  }
  return p;
}

export function formatLocalizedDate(
  input: string | Date,
  pattern: string,
  language: Language
): string {
  try {
    const date = typeof input === 'string' ? parseISO(input) : input;
    return format(date, localizePattern(pattern, language), { locale: getDateLocale(language) });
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

/** Short due date: day and month, plus the year when it isn't the current year. */
export function formatDueDate(input: string | Date, language: Language, now: Date = new Date()): string {
  const date = typeof input === 'string' ? parseISO(input) : input;
  if (!isValid(date)) return typeof input === 'string' ? input : '';
  const pattern = date.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, yyyy';
  return formatLocalizedDate(date, pattern, language);
}

/**
 * How far away a due date is, in words that stay short: days up to 30, then months, then years
 * ("in 13 months" rather than "in 386 days"). Overdue dates stay in days.
 */
export function relativeDue(days: number, t: (key: TranslationKey) => string): string {
  if (days === 0) return t('dueToday');
  if (days < 0) return t('overdueDays').replace('{n}', String(-days));
  if (days <= 30) return t('dueInDays').replace('{n}', String(days));
  const months = Math.round(days / 30.44);
  if (months < 12) return months <= 1 ? t('dueInAMonth') : t('dueInMonths').replace('{n}', String(months));
  const years = Math.round(days / 365.25);
  if (years <= 1 && months < 18) return months === 12 ? t('dueInAYear') : t('dueInMonths').replace('{n}', String(months));
  return t('dueInYears').replace('{n}', String(Math.max(2, years)));
}
