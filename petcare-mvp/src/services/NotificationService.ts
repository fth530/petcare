import Constants from 'expo-constants';
import { Medication, Pet } from '../types/PetCare';
import type { Language } from '../i18n/translations';
import { fill, translate } from '../i18n/translate';
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  endOfDay,
  isValid,
  parseISO,
  setHours,
  setMinutes,
  startOfDay,
  subDays,
} from 'date-fns';

// expo-notifications push token support was removed from Expo Go in SDK 53.
// We load the module lazily so Expo Go never triggers the push registration.
const isExpoGo = Constants.appOwnership === 'expo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let N: any = null;

function getNotifications() {
  if (isExpoGo) return null;
  if (!N) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      N = require('expo-notifications');
      N.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {
      N = null;
    }
  }
  return N;
}

export async function requestNotificationPermission(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications) return false;
  try {
    const existing = (await Notifications.getPermissionsAsync()) as { granted: boolean; status: string };
    if (existing.granted || existing.status === 'granted') return true;
    const newPerm = (await Notifications.requestPermissionsAsync()) as { granted: boolean; status: string };
    return newPerm.granted || newPerm.status === 'granted';
  } catch {
    return false;
  }
}

export async function cancelRemindersByPrefix(prefix: string): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    if (typeof Notifications.getAllScheduledNotificationsAsync === 'function') {
      const all = (await Notifications.getAllScheduledNotificationsAsync()) as Array<{ identifier: string }>;
      for (const item of all) {
        if (item.identifier?.startsWith(prefix)) {
          await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
        }
      }
    }
  } catch {
    // Ignore cancellation errors on unsupported environments
  }
}

/** Local hour at which date-based reminders (vaccines) fire. */
export const VACCINE_REMINDER_HOUR = 9;

export interface VaccineReminderPlanItem {
  identifier: string;
  title: string;
  body: string;
  date: Date;
  data: { petId: string; eventId: string };
}

/**
 * Plans two reminders per upcoming vaccine: 3 days before and on the due day,
 * both at VACCINE_REMINDER_HOUR local time. Reminders already in the past are skipped.
 */
export function planVaccineReminders(pets: Pet[], now: Date = new Date(), language: Language = 'en'): VaccineReminderPlanItem[] {
  const tr = (k: Parameters<typeof translate>[1], v: Record<string, string | number>) => fill(translate(language, k), v);
  const items: VaccineReminderPlanItem[] = [];
  for (const pet of pets) {
    for (const event of pet.healthEvents) {
      if (event.type !== 'vaccine' || !event.nextDueDate || event.status === 'not_needed') continue;
      const due = parseISO(event.nextDueDate);
      if (!isValid(due)) continue;
      const dueDay = setMinutes(setHours(startOfDay(due), VACCINE_REMINDER_HOUR), 0);
      const candidates: Array<{ suffix: string; date: Date; body: string }> = [
        { suffix: 'pre', date: subDays(dueDay, 3), body: tr('notifVaccineIn3', { title: event.title }) },
        { suffix: 'due', date: dueDay, body: tr('notifVaccineToday', { title: event.title }) },
      ];
      for (const c of candidates) {
        if (c.date.getTime() <= now.getTime()) continue;
        items.push({
          identifier: `vaccine-${pet.id}-${event.id}-${c.suffix}`,
          title: `🐾 ${tr(c.suffix === 'due' ? 'notifVaccineTodayTitle' : 'notifVaccineSoonTitle', { name: pet.name })}`,
          body: c.body,
          date: c.date,
          data: { petId: pet.id, eventId: event.id },
        });
      }
    }
  }
  return items;
}

export async function scheduleVaccineReminders(pets: Pet[], language: Language = 'en'): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await cancelRemindersByPrefix('vaccine-');
    for (const item of planVaccineReminders(pets, new Date(), language)) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: { title: item.title, body: item.body, data: item.data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.date },
      });
    }
  } catch {
    // Ignore scheduling errors
  }
}

// ─── Medication reminders ──────────────────────────────────────────────────────

/** How far ahead one-off (date) medication reminders are planned. Re-planned on every app open. */
export const MEDICATION_WINDOW_DAYS = 35;
/** Max one-off reminders per medication, so one medication can't use up the OS limit. */
export const MEDICATION_MAX_PER_MED = 10;
/** Max medication reminders overall. iOS keeps at most 64 pending notifications per app. */
export const MEDICATION_MAX_TOTAL = 40;

export type MedicationReminderTrigger =
  | { kind: 'daily'; hour: number; minute: number }
  | { kind: 'weekly'; weekday: number; hour: number; minute: number }
  | { kind: 'date'; date: Date };

export interface MedicationReminderPlanItem {
  identifier: string;
  title: string;
  body: string;
  trigger: MedicationReminderTrigger;
  data: { petId: string; medicationId: string };
}

/** Parses "HH:MM" (0-23 / 0-59). Returns null for anything else. */
export function parseReminderTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

interface DoseStep {
  /** Date of the n-th dose day counted from the start day. */
  at: (startDay: Date, n: number) => Date;
  /** Index of a dose day at or just before `now`, so planning can skip past doses. */
  firstIndex: (startDay: Date, now: Date) => number;
}

function stepFor(med: Medication): DoseStep | null {
  const everyDays = (days: number): DoseStep => ({
    at: (d, n) => addDays(d, n * days),
    firstIndex: (d, now) => Math.max(0, Math.floor(differenceInCalendarDays(now, d) / days) - 1),
  });
  switch (med.frequency) {
    case 'daily':
      return everyDays(1);
    case 'weekly':
      return everyDays(7);
    case 'monthly':
      return {
        at: (d, n) => addMonths(d, n),
        firstIndex: (d, now) => Math.max(0, differenceInCalendarMonths(now, d) - 1),
      };
    case 'custom':
      return med.customIntervalDays && med.customIntervalDays >= 1 ? everyDays(med.customIntervalDays) : null;
    default:
      return null;
  }
}

/**
 * Turns each medication's dose times into notifications.
 * - daily / weekly with no end date that already started → one repeating notification per dose time
 * - everything else (monthly, custom interval, an end date or a future start) → one-off
 *   notifications for the doses in the next MEDICATION_WINDOW_DAYS days
 * "As needed" medications and those without dose times get no reminders.
 */
export function planMedicationReminders(pets: Pet[], now: Date = new Date(), language: Language = 'en'): MedicationReminderPlanItem[] {
  const repeating: MedicationReminderPlanItem[] = [];
  const oneOff: MedicationReminderPlanItem[] = [];
  const windowEnd = addDays(now, MEDICATION_WINDOW_DAYS);

  for (const pet of pets) {
    for (const med of pet.medications ?? []) {
      if (med.frequency === 'as_needed' || !med.reminderTimes?.length) continue;
      const step = stepFor(med);
      if (!step) continue;
      const start = parseISO(med.startDate);
      if (!isValid(start)) continue;
      const end = med.endDate ? endOfDay(parseISO(med.endDate)) : null;
      if (end && (!isValid(end) || end.getTime() < now.getTime())) continue;

      const times = [...new Set(med.reminderTimes)]
        .map((raw) => ({ raw, parsed: parseReminderTime(raw) }))
        .filter((t): t is { raw: string; parsed: { hour: number; minute: number } } => t.parsed !== null);
      if (!times.length) continue;

      const title = `💊 ${pet.name} — ${med.name}`;
      const body = med.dosage
        ? fill(translate(language, 'notifMedBody'), { dose: med.dosage, med: med.name })
        : fill(translate(language, 'notifMedBodyNoDose'), { med: med.name });
      const data = { petId: pet.id, medicationId: med.id };
      const startedAlready = start.getTime() <= now.getTime();

      if (!end && startedAlready && (med.frequency === 'daily' || med.frequency === 'weekly')) {
        for (const { parsed } of times) {
          const hhmm = `${String(parsed.hour).padStart(2, '0')}${String(parsed.minute).padStart(2, '0')}`;
          repeating.push({
            identifier: `med-${pet.id}-${med.id}-${hhmm}`,
            title,
            body,
            data,
            trigger:
              med.frequency === 'daily'
                ? { kind: 'daily', hour: parsed.hour, minute: parsed.minute }
                // expo-notifications weekday: 1 = Sunday … 7 = Saturday
                : { kind: 'weekly', weekday: start.getDay() + 1, hour: parsed.hour, minute: parsed.minute },
          });
        }
        continue;
      }

      const medItems: MedicationReminderPlanItem[] = [];
      const startDay = startOfDay(start);
      // Bounded: the window is at most MEDICATION_WINDOW_DAYS long, so this runs ~36 times at most.
      for (let n = step.firstIndex(startDay, now); medItems.length < MEDICATION_MAX_PER_MED; n++) {
        const day = step.at(startDay, n);
        if (day.getTime() > windowEnd.getTime()) break;
        if (end && day.getTime() > end.getTime()) break;
        for (const { parsed } of times) {
          const at = setMinutes(setHours(day, parsed.hour), parsed.minute);
          if (at.getTime() <= now.getTime() || at.getTime() > windowEnd.getTime()) continue;
          if (end && at.getTime() > end.getTime()) continue;
          medItems.push({
            identifier: `med-${pet.id}-${med.id}-${at.getTime()}`,
            title,
            body,
            data,
            trigger: { kind: 'date', date: at },
          });
        }
      }
      medItems.sort((a, b) => dateOf(a) - dateOf(b));
      oneOff.push(...medItems.slice(0, MEDICATION_MAX_PER_MED));
    }
  }

  oneOff.sort((a, b) => dateOf(a) - dateOf(b));
  return [...repeating, ...oneOff].slice(0, MEDICATION_MAX_TOTAL);
}

function dateOf(item: MedicationReminderPlanItem): number {
  return item.trigger.kind === 'date' ? item.trigger.date.getTime() : 0;
}

export async function scheduleMedicationReminders(pets: Pet[], language: Language = 'en'): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await cancelRemindersByPrefix('med-');
    const types = Notifications.SchedulableTriggerInputTypes;
    for (const item of planMedicationReminders(pets, new Date(), language)) {
      const t = item.trigger;
      const trigger =
        t.kind === 'daily'
          ? { type: types.DAILY, hour: t.hour, minute: t.minute }
          : t.kind === 'weekly'
            ? { type: types.WEEKLY, weekday: t.weekday, hour: t.hour, minute: t.minute }
            : { type: types.DATE, date: t.date };
      await Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: { title: item.title, body: item.body, data: item.data },
        trigger,
      });
    }
  } catch {
    // Ignore scheduling errors
  }
}

export async function scheduleDailyFeedingReminder(hour: number, minute: number, language: Language = 'en'): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    const id = 'daily-feeding';
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title: `🍖 ${translate(language, 'notifFeedTitle')}`,
        body: translate(language, 'notifFeedBody'),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
    });
  } catch {
    // Ignore scheduling errors
  }
}

export async function cancelDailyFeedingReminder(): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await Notifications.cancelScheduledNotificationAsync('daily-feeding').catch(() => {});
  } catch {
    // Ignore cancellation errors
  }
}

export async function cancelAllReminders(): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore cancellation errors
  }
}

export interface BirthdayReminderPlanItem {
  identifier: string;
  title: string;
  body: string;
  date: Date;
  data: { petId: string };
}

/**
 * The next birthday of each pet with a birth date, at VACCINE_REMINDER_HOUR local time.
 * Before, the reminder was set for midnight, so it arrived while people slept.
 */
export function planBirthdayReminders(pets: Pet[], now: Date = new Date(), language: Language = 'en'): BirthdayReminderPlanItem[] {
  const items: BirthdayReminderPlanItem[] = [];
  for (const pet of pets) {
    if (!pet.dateOfBirth) continue;
    const dob = parseISO(pet.dateOfBirth);
    if (!isValid(dob)) continue;
    const at = (year: number) => new Date(year, dob.getMonth(), dob.getDate(), VACCINE_REMINDER_HOUR, 0, 0);
    let next = at(now.getFullYear());
    if (next.getTime() <= now.getTime()) next = at(now.getFullYear() + 1);
    items.push({
      identifier: `birthday-${pet.id}`,
      title: `🎂 ${fill(translate(language, 'notifBirthdayTitle'), { name: pet.name })}`,
      body: fill(translate(language, 'notifBirthdayBody'), { name: pet.name }),
      date: next,
      data: { petId: pet.id },
    });
  }
  return items;
}

export async function scheduleBirthdayReminders(pets: Pet[], language: Language = 'en'): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await cancelRemindersByPrefix('birthday-');
    for (const item of planBirthdayReminders(pets, new Date(), language)) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: { title: item.title, body: item.body, data: item.data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.date },
      });
    }
  } catch {
    // Ignore scheduling errors
  }
}
