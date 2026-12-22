import { formatLocalizedDate, localizePattern } from '../../utils/dateUtils';
import { upperLocalized } from '../../i18n';

describe('upperLocalized', () => {
  it('keeps the Turkish dotted İ', () => {
    expect(upperLocalized('Bildirimler', 'tr')).toBe('BİLDİRİMLER');
    expect(upperLocalized('Veri & Yedekleme', 'tr')).toBe('VERİ & YEDEKLEME');
  });

  it('uses normal rules for English', () => {
    expect(upperLocalized('Notifications', 'en')).toBe('NOTIFICATIONS');
  });
});

describe('localizePattern', () => {
  it('leaves English patterns alone', () => {
    expect(localizePattern('MMM d', 'en')).toBe('MMM d');
    expect(localizePattern('h:mm a', 'en')).toBe('h:mm a');
  });

  it('puts the day first and uses a 24-hour clock in Turkish', () => {
    expect(localizePattern('MMM d', 'tr')).toBe('d MMM');
    expect(localizePattern('MMM d, yyyy', 'tr')).toBe('d MMM yyyy');
    expect(localizePattern('MMM d, yyyy · HH:mm', 'tr')).toBe('d MMM yyyy · HH:mm');
    expect(localizePattern('h:mm a', 'tr')).toBe('HH:mm');
    expect(localizePattern('MM/dd', 'tr')).toBe('dd.MM');
  });

  it('keeps month-first order for Japanese', () => {
    expect(localizePattern('MMM d', 'ja')).toBe('MMM d');
  });
});

describe('formatLocalizedDate', () => {
  const date = new Date(2026, 10, 22, 20, 6);

  it('formats Turkish dates and times naturally', () => {
    expect(formatLocalizedDate(date, 'MMM d', 'tr')).toBe('22 Kas');
    expect(formatLocalizedDate(date, 'h:mm a', 'tr')).toBe('20:06');
  });

  it('formats English the same as before', () => {
    expect(formatLocalizedDate(date, 'MMM d', 'en')).toBe('Nov 22');
    expect(formatLocalizedDate(date, 'h:mm a', 'en')).toBe('8:06 PM');
  });
});
