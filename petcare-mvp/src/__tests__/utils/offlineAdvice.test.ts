import { buildOfflineAdvice } from '../../utils/offlineAdvice';
import { breedTipKey } from '../../utils/breedTips';
import { averageDailyIntake } from '../../utils/todayItems';
import { translations } from '../../i18n/translations';
import { translate } from '../../i18n/translate';
import { Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 1, 30); // 01:30 in the night, local time
const pet = (over: Partial<Pet> = {}): Pet => ({
  id: 'p', name: 'Zeytin', type: 'dog', breed: 'Labrador', gender: 'female', weightKg: 36, foodTargetGrams: 300, waterTargetServings: 4,
  vet: { name: '', clinic: '', phone: '', notes: '' }, healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [],
  groomingLogs: [], medications: [], activityLogs: [], expenses: [], photos: [], careTasks: [], symptoms: [], ...over,
});
const tr = (key: keyof typeof translations.en) => translate('tr', key);

describe('offline advice', () => {
  it('is written in the app language and has no tip based on weight alone', () => {
    const items = buildOfflineAdvice(pet(), tr, NOW);
    expect(items.find((i) => i.id === 'breed-tip')!.title).toBe('Labrador için ipucu');
    expect(items.some((i) => i.id.startsWith('weight'))).toBe(false);
    expect(items.map((i) => i.title).join(' ')).not.toMatch(/Reminder|Alert|Overdue/);
  });

  it('counts water by the local day, so water given after midnight counts for today', () => {
    const justNow = new Date(2026, 11, 22, 0, 45).toISOString(); // still 21 Dec in UTC for UTC+ zones
    const p = pet({ waterLogs: [{ id: 'w', date: justNow, servings: 3 }] });
    expect(buildOfflineAdvice(p, tr, NOW).some((i) => i.id === 'water-1')).toBe(false);
  });

  it('flags a care task only once its due day has passed', () => {
    const lastDone = new Date(2026, 11, 15, 20).toISOString();
    const due = pet({ careTasks: [{ id: 'c', name: 'Banyo', type: 'bath', frequencyDays: 7, lastDone }] });
    expect(buildOfflineAdvice(due, tr, NOW).some((i) => i.id === 'care-overdue')).toBe(false); // due today, not overdue
    const later = new Date(2026, 11, 23, 9);
    expect(buildOfflineAdvice(due, tr, later).some((i) => i.id === 'care-overdue')).toBe(true);
  });

  it('includes planned vaccine doses as upcoming', () => {
    const planned = { id: 'v', type: 'vaccine' as const, title: 'Kuduz', status: 'planned' as const, date: new Date(2026, 11, 30).toISOString() };
    const item = buildOfflineAdvice(pet({ healthEvents: [planned] }), tr, NOW).find((i) => i.id === 'vaccine-v');
    expect(item?.body).toBe('Kuduz 8 gün sonra. Veteriner ziyaretini planla.');
  });
});

describe('breed tips', () => {
  it('matches English and Turkish breed names and falls back to a general tip', () => {
    expect(breedTipKey('Golden Retriever')).toBe('tipRetriever');
    expect(breedTipKey('İngiliz Buldog')).toBe('tipBulldog');
    expect(breedTipKey('Tekir')).toBe('tipDefault');
    expect(breedTipKey('')).toBe('tipDefault');
  });
});

describe('average daily intake', () => {
  const at = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString();
  it('divides by the days since the first log, not always by 7', () => {
    const now = new Date(2026, 11, 22, 20);
    expect(averageDailyIntake([{ date: at(22), amountGrams: 300 }], now)).toBe(300);
    expect(averageDailyIntake([{ date: at(21), amountGrams: 300 }, { date: at(22), amountGrams: 300 }], now)).toBe(300);
  });

  it('uses at most the last 7 calendar days', () => {
    const now = new Date(2026, 11, 22, 20);
    const logs = [10, 16, 17, 18, 19, 20, 21, 22].map((d) => ({ date: at(d), amountGrams: 200 }));
    expect(averageDailyIntake(logs, now)).toBe(200);
    expect(averageDailyIntake([], now)).toBe(0);
  });
});
