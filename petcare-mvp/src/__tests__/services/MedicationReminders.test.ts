import * as Notifications from 'expo-notifications';
import {
  MEDICATION_MAX_PER_MED,
  MEDICATION_MAX_TOTAL,
  parseReminderTime,
  planMedicationReminders,
  planVaccineReminders,
  scheduleMedicationReminders,
} from '../../services/NotificationService';
import { Medication, Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 10, 0, 0); // 22 Dec 2026, 10:00 local

const basePet = (medications: Medication[] = [], extra: Partial<Pet> = {}): Pet => ({
  id: 'p1',
  name: 'Max',
  type: 'dog',
  breed: '',
  gender: 'male',
  weightKg: 30,
  dateOfBirth: '2021-05-10T00:00:00.000Z',
  avatarUri: undefined,
  foodTargetGrams: 300,
  waterTargetServings: 4,
  vet: { name: '', clinic: '', phone: '', notes: '' },
  healthEvents: [],
  foodLogs: [],
  waterLogs: [],
  weightLogs: [],
  groomingLogs: [],
  medications,
  activityLogs: [],
  expenses: [],
  photos: [],
  careTasks: [],
  symptoms: [],
  ...extra,
});

const med = (over: Partial<Medication>): Medication => ({
  id: 'm1',
  name: 'Heartgard',
  dosage: '1 chewable',
  frequency: 'daily',
  startDate: new Date(2026, 10, 1).toISOString(),
  logs: [],
  ...over,
});

beforeEach(() => jest.clearAllMocks());

describe('parseReminderTime', () => {
  it('accepts valid HH:MM times', () => {
    expect(parseReminderTime('08:00')).toEqual({ hour: 8, minute: 0 });
    expect(parseReminderTime(' 7:30 ')).toEqual({ hour: 7, minute: 30 });
    expect(parseReminderTime('23:59')).toEqual({ hour: 23, minute: 59 });
  });

  it('rejects out-of-range or malformed times', () => {
    expect(parseReminderTime('24:00')).toBeNull();
    expect(parseReminderTime('12:60')).toBeNull();
    expect(parseReminderTime('8am')).toBeNull();
    expect(parseReminderTime('')).toBeNull();
  });
});

describe('planMedicationReminders', () => {
  it('uses one repeating daily reminder per dose time', () => {
    const plan = planMedicationReminders([basePet([med({ reminderTimes: ['08:00', '20:00'] })])], NOW);
    expect(plan).toHaveLength(2);
    expect(plan.map((p) => p.trigger)).toEqual([
      { kind: 'daily', hour: 8, minute: 0 },
      { kind: 'daily', hour: 20, minute: 0 },
    ]);
    expect(plan[0].identifier).toBe('med-p1-m1-0800');
    expect(plan[0].title).toContain('Max');
    expect(plan[0].body).toContain('1 chewable');
  });

  it('uses a weekly trigger on the start weekday', () => {
    const start = new Date(2026, 11, 2); // Wednesday
    const plan = planMedicationReminders(
      [basePet([med({ frequency: 'weekly', startDate: start.toISOString(), reminderTimes: ['09:15'] })])],
      NOW
    );
    expect(plan).toEqual([
      expect.objectContaining({ trigger: { kind: 'weekly', weekday: 4, hour: 9, minute: 15 } }),
    ]);
  });

  it('skips as-needed medications, medications without times, and ended medications', () => {
    const plan = planMedicationReminders(
      [
        basePet([
          med({ id: 'a', frequency: 'as_needed', reminderTimes: ['08:00'] }),
          med({ id: 'b', reminderTimes: undefined }),
          med({ id: 'c', reminderTimes: ['08:00'], endDate: new Date(2026, 11, 1).toISOString() }),
          med({ id: 'd', reminderTimes: ['99:99'] }),
        ]),
      ],
      NOW
    );
    expect(plan).toEqual([]);
  });

  it('plans one-off reminders for monthly doses in the window', () => {
    const plan = planMedicationReminders(
      [basePet([med({ frequency: 'monthly', startDate: new Date(2026, 8, 25).toISOString(), reminderTimes: ['08:00'] })])],
      NOW
    );
    expect(plan.map((p) => (p.trigger.kind === 'date' ? p.trigger.date : null))).toEqual([
      new Date(2026, 11, 25, 8, 0),
      new Date(2027, 0, 25, 8, 0),
    ]);
  });

  it('plans custom intervals from the start date and skips past doses', () => {
    const plan = planMedicationReminders(
      [basePet([med({ frequency: 'custom', customIntervalDays: 10, startDate: new Date(2026, 11, 2).toISOString(), reminderTimes: ['18:00'] })])],
      NOW
    );
    // 2 Dec, 12 Dec, 22 Dec (18:00 is still ahead), 1 Jan, 11 Jan, 21 Jan
    expect(plan.map((p) => (p.trigger.kind === 'date' ? p.trigger.date.getDate() : -1))).toEqual([22, 1, 11, 21]);
  });

  it('stops at the end date and drops today\'s dose that already passed', () => {
    const plan = planMedicationReminders(
      [basePet([med({ reminderTimes: ['08:00', '20:00'], endDate: new Date(2026, 11, 24).toISOString() })])],
      NOW
    );
    expect(plan.map((p) => (p.trigger.kind === 'date' ? p.trigger.date : null))).toEqual([
      new Date(2026, 11, 22, 20, 0),
      new Date(2026, 11, 23, 8, 0),
      new Date(2026, 11, 23, 20, 0),
      new Date(2026, 11, 24, 8, 0),
      new Date(2026, 11, 24, 20, 0),
    ]);
  });

  it('waits for a future start date', () => {
    const plan = planMedicationReminders(
      [basePet([med({ startDate: new Date(2027, 0, 10).toISOString(), reminderTimes: ['08:00'] })])],
      NOW
    );
    expect(plan[0].trigger).toEqual({ kind: 'date', date: new Date(2027, 0, 10, 8, 0) });
  });

  it('caps reminders per medication and in total', () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      med({ id: `m${i}`, reminderTimes: ['08:00', '20:00'], endDate: new Date(2027, 1, 1).toISOString() })
    );
    const plan = planMedicationReminders([basePet(many)], NOW);
    expect(plan.length).toBe(MEDICATION_MAX_TOTAL);
    const perMed = plan.filter((p) => p.data.medicationId === 'm0');
    expect(perMed.length).toBeLessThanOrEqual(MEDICATION_MAX_PER_MED);
  });
});

describe('planVaccineReminders', () => {
  it('plans 3 days before and on the due day at 09:00 local time', () => {
    const pet = basePet([], {
      healthEvents: [{ id: 'e1', type: 'vaccine', title: 'Rabies', date: NOW.toISOString(), nextDueDate: new Date(2027, 0, 10).toISOString() }],
    });
    const plan = planVaccineReminders([pet], NOW);
    expect(plan.map((p) => [p.identifier, p.date])).toEqual([
      ['vaccine-p1-e1-pre', new Date(2027, 0, 7, 9, 0)],
      ['vaccine-p1-e1-due', new Date(2027, 0, 10, 9, 0)],
    ]);
  });

  it('keeps only the due-day reminder when the 3-day mark already passed', () => {
    const pet = basePet([], {
      healthEvents: [{ id: 'e1', type: 'vaccine', title: 'Rabies', date: NOW.toISOString(), nextDueDate: new Date(2026, 11, 24).toISOString() }],
    });
    expect(planVaccineReminders([pet], NOW).map((p) => p.identifier)).toEqual(['vaccine-p1-e1-due']);
  });
});

describe('scheduleMedicationReminders', () => {
  it('cancels old medication reminders and schedules with the right trigger types', async () => {
    (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValueOnce([
      { identifier: 'med-p1-old-0800' },
      { identifier: 'vaccine-p1-e1-due' },
    ]);
    await scheduleMedicationReminders([basePet([med({ reminderTimes: ['08:00'] })])]);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('med-p1-old-0800');
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('vaccine-p1-e1-due');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: 'med-p1-m1-0800',
        trigger: { type: 'daily', hour: 8, minute: 0 },
      })
    );
  });
});
