import { buildTodayItems, isCareTaskDue, isMedicationDue, vaccineDueDate } from '../../utils/todayItems';
import { formatDueDate } from '../../utils/dateUtils';
import { Medication, Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 10, 0, 0); // 22 Dec 2026, 10:00 local
const iso = (d: Date) => d.toISOString();
const daysAgo = (n: number) => iso(new Date(NOW.getTime() - n * 86400000));
const daysAhead = (n: number) => iso(new Date(NOW.getTime() + n * 86400000));

const med = (over: Partial<Medication>): Medication => ({
  id: 'm1', name: 'Pill', dosage: '1 tab', frequency: 'daily', startDate: daysAgo(30), logs: [], ...over,
});

const pet = (over: Partial<Pet> = {}): Pet => ({
  id: 'p1', name: 'Max', type: 'dog', breed: 'Lab', gender: 'male', weightKg: 20,
  foodTargetGrams: 300, waterTargetServings: 4, vet: { name: '', clinic: '', phone: '', notes: '' },
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [],
  activityLogs: [], expenses: [], photos: [], careTasks: [], symptoms: [], ...over,
});

describe('isMedicationDue', () => {
  it('daily: due when not given today, not due once given', () => {
    expect(isMedicationDue(med({ logs: [{ id: 'l', date: daysAgo(1) }] }), NOW)).toBe(true);
    expect(isMedicationDue(med({ logs: [{ id: 'l', date: iso(NOW) }] }), NOW)).toBe(false);
  });
  it('weekly and monthly follow the last dose', () => {
    expect(isMedicationDue(med({ frequency: 'weekly', logs: [{ id: 'l', date: daysAgo(3) }] }), NOW)).toBe(false);
    expect(isMedicationDue(med({ frequency: 'weekly', logs: [{ id: 'l', date: daysAgo(7) }] }), NOW)).toBe(true);
    expect(isMedicationDue(med({ frequency: 'monthly', logs: [{ id: 'l', date: daysAgo(20) }] }), NOW)).toBe(false);
    expect(isMedicationDue(med({ frequency: 'monthly', logs: [{ id: 'l', date: daysAgo(32) }] }), NOW)).toBe(true);
  });
  it('custom interval, as-needed, not started and ended courses', () => {
    expect(isMedicationDue(med({ frequency: 'custom', customIntervalDays: 3, logs: [{ id: 'l', date: daysAgo(2) }] }), NOW)).toBe(false);
    expect(isMedicationDue(med({ frequency: 'custom', customIntervalDays: 3, logs: [{ id: 'l', date: daysAgo(3) }] }), NOW)).toBe(true);
    expect(isMedicationDue(med({ frequency: 'as_needed' }), NOW)).toBe(false);
    expect(isMedicationDue(med({ startDate: daysAhead(2) }), NOW)).toBe(false);
    expect(isMedicationDue(med({ endDate: daysAgo(1) }), NOW)).toBe(false);
  });
});

describe('isCareTaskDue', () => {
  it('uses frequency from last done', () => {
    expect(isCareTaskDue({ id: 'c', name: 'Bath', type: 'bath', frequencyDays: 14, lastDone: daysAgo(10) }, NOW)).toBe(false);
    expect(isCareTaskDue({ id: 'c', name: 'Bath', type: 'bath', frequencyDays: 14, lastDone: daysAgo(14) }, NOW)).toBe(true);
    expect(isCareTaskDue({ id: 'c', name: 'Bath', type: 'bath', frequencyDays: 14 }, NOW)).toBe(true);
  });
});

describe('vaccineDueDate', () => {
  it('skips not-needed doses and reads planned dates', () => {
    expect(vaccineDueDate({ id: 'e', type: 'vaccine', title: 'X', date: daysAhead(3), status: 'not_needed' })).toBeNull();
    expect(vaccineDueDate({ id: 'e', type: 'vaccine', title: 'X', date: daysAhead(3), status: 'planned' })).toBe(daysAhead(3));
    expect(vaccineDueDate({ id: 'e', type: 'vet_visit', title: 'X', date: daysAhead(3) })).toBeNull();
  });
});

describe('buildTodayItems', () => {
  it('lists food, water, due medication, due care and soon vaccines with suggestions', () => {
    const items = buildTodayItems(pet({
      foodLogs: [{ id: 'f', date: iso(NOW), amountGrams: 120 }],
      medications: [med({ logs: [{ id: 'l', date: daysAgo(1) }] }), med({ id: 'm2', frequency: 'as_needed' })],
      careTasks: [{ id: 'c', name: 'Bath', type: 'bath', frequencyDays: 7, lastDone: daysAgo(8) }],
      healthEvents: [
        { id: 'v1', type: 'vaccine', title: 'Rabies', date: daysAgo(360), nextDueDate: daysAhead(5) },
        { id: 'v2', type: 'vaccine', title: 'Later', date: daysAgo(10), nextDueDate: daysAhead(200) },
        { id: 'v3', type: 'vaccine', title: 'Skip', date: daysAhead(1), status: 'not_needed' },
      ],
    }), NOW);
    const kinds = items.map((i) => `${i.kind}:${i.refId ?? ''}`);
    expect(kinds).toEqual(['food:', 'water:', 'medication:m1', 'care:c', 'vaccine:v1']);
    const food = items[0];
    expect(food.progress).toBe(120);
    expect(food.suggestedGrams).toBe(120); // last amount, within what's left (180)
    expect(items[4].daysUntil).toBe(5);
  });
  it('caps the suggestion at what is left and marks food done at target', () => {
    const items = buildTodayItems(pet({ foodLogs: [{ id: 'f', date: iso(NOW), amountGrams: 250 }] }), NOW);
    expect(items[0].suggestedGrams).toBe(50);
    const full = buildTodayItems(pet({ foodLogs: [{ id: 'f', date: iso(NOW), amountGrams: 300 }] }), NOW);
    expect(full[0].done).toBe(true);
  });
});

describe('formatDueDate', () => {
  it('adds the year only outside the current year', () => {
    expect(formatDueDate(new Date(2026, 11, 30), 'tr', NOW)).toBe('30 Ara');
    expect(formatDueDate(new Date(2027, 10, 22), 'tr', NOW)).toBe('22 Kas 2027');
    expect(formatDueDate(new Date(2027, 10, 22), 'en', NOW)).toBe('Nov 22, 2027');
  });
});

describe('medication taken several times a day', () => {
  const twice = (logs: string[]) => med({ reminderTimes: ['08:00', '20:00'], logs: logs.map((d, i) => ({ id: `l${i}`, date: d })) });
  const morning = iso(new Date(2026, 11, 22, 8, 5));

  it('stays due after the first of two daily doses', () => {
    expect(isMedicationDue(twice([morning]), NOW)).toBe(true);
    expect(isMedicationDue(twice([morning, iso(NOW)]), NOW)).toBe(false);
  });

  it('shows dose progress on the Today card and marks done only after all doses', () => {
    const first = buildTodayItems(pet({ medications: [twice([morning])] }), NOW).find((i) => i.kind === 'medication');
    expect(first).toMatchObject({ done: false, progress: 1, target: 2 });
    const both = buildTodayItems(pet({ medications: [twice([morning, iso(NOW)])] }), NOW).find((i) => i.kind === 'medication');
    expect(both).toMatchObject({ done: true, progress: 2, target: 2 });
  });

  it('keeps one dose a day when there is a single reminder time or none', () => {
    const once = med({ reminderTimes: ['08:00'], logs: [{ id: 'l', date: morning }] });
    expect(isMedicationDue(once, NOW)).toBe(false);
    const item = buildTodayItems(pet({ medications: [once] }), NOW).find((i) => i.kind === 'medication');
    expect(item?.target).toBeUndefined();
    expect(item?.done).toBe(true);
  });
});
