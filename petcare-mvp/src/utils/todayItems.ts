import { addDays, addMonths, differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns';
import { CareTask, HealthEvent, Medication, Pet } from '../types/PetCare';
import { foodTargetFor } from './foodTarget';

/** Local calendar day of an ISO timestamp, as yyyy-MM-dd. */
export function localDayKey(input: string | Date): string {
  const d = typeof input === 'string' ? parseISO(input) : input;
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isSameLocalDay(iso: string, now: Date): boolean {
  return localDayKey(iso) === localDayKey(now);
}

function lastLogDate(med: Medication): Date | null {
  if (!med.logs || med.logs.length === 0) return null;
  return med.logs
    .map((l) => parseISO(l.date))
    .filter(isValid)
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
}

/** Doses a day: a daily medication with several reminder times is given that many times. */
export function dosesPerDay(med: Medication): number {
  if (med.frequency !== 'daily') return 1;
  const times = new Set((med.reminderTimes ?? []).map((t) => t.trim()).filter((t) => /^\d{1,2}:\d{2}$/.test(t)));
  return Math.max(1, times.size);
}

export function dosesGivenToday(med: Medication, now: Date = new Date()): number {
  return (med.logs ?? []).filter((l) => isSameLocalDay(l.date, now)).length;
}

/** Whether a dose of this medication is due today (and not all of today's doses were given). */
export function isMedicationDue(med: Medication, now: Date = new Date()): boolean {
  const start = parseISO(med.startDate);
  if (isValid(start) && startOfDay(start) > startOfDay(now)) return false;
  if (med.endDate) {
    const end = parseISO(med.endDate);
    if (isValid(end) && startOfDay(end) < startOfDay(now)) return false;
  }
  if (med.frequency === 'as_needed') return false;
  const last = lastLogDate(med);
  if (last && localDayKey(last) === localDayKey(now)) return dosesGivenToday(med, now) < dosesPerDay(med);
  if (!last) return true;
  let next: Date;
  switch (med.frequency) {
    case 'daily': next = addDays(startOfDay(last), 1); break;
    case 'weekly': next = addDays(startOfDay(last), 7); break;
    case 'monthly': next = addMonths(startOfDay(last), 1); break;
    case 'custom': next = addDays(startOfDay(last), Math.max(1, med.customIntervalDays ?? 1)); break;
    default: return false;
  }
  return next <= startOfDay(now);
}

/** Whether all of today's doses were given. */
export function medicationGivenToday(med: Medication, now: Date = new Date()): boolean {
  return dosesGivenToday(med, now) >= dosesPerDay(med);
}

/** Whether a care task is due today or overdue. A task never done counts as due. */
export function isCareTaskDue(task: CareTask, now: Date = new Date()): boolean {
  if (!task.lastDone) return true;
  const last = parseISO(task.lastDone);
  if (!isValid(last)) return true;
  if (isSameLocalDay(task.lastDone, now)) return false;
  return differenceInCalendarDays(now, last) >= task.frequencyDays;
}

/** When a vaccine is due: the planned date for a planned dose, otherwise the next due date. */
export function vaccineDueDate(event: HealthEvent): string | null {
  if (event.type !== 'vaccine') return null;
  if (event.status === 'not_needed') return null;
  if (event.status === 'planned') return event.nextDueDate ?? event.date;
  return event.nextDueDate ?? null;
}

export const VACCINE_SOON_DAYS = 7;

export type TodayItemKind = 'food' | 'water' | 'medication' | 'care' | 'vaccine' | 'supply';

export interface TodayItem {
  id: string;
  petId: string;
  petName: string;
  kind: TodayItemKind;
  done: boolean;
  /** medication, care task or health event id */
  refId?: string;
  title?: string;
  /** food grams / water servings so far today */
  progress?: number;
  target?: number;
  /** suggested one-tap amount (grams) for food */
  suggestedGrams?: number;
  /** days until due; negative = overdue (vaccines) */
  daysUntil?: number;
  /** set when several vaccines were folded into one row */
  count?: number;
}

/** Everything a pet needs today, for the home screen's Today card. */
export function buildTodayItems(pet: Pet, now: Date = new Date()): TodayItem[] {
  const items: TodayItem[] = [];
  const foodToday = pet.foodLogs.filter((l) => isSameLocalDay(l.date, now)).reduce((s, l) => s + l.amountGrams, 0);
  const waterToday = pet.waterLogs.filter((l) => isSameLocalDay(l.date, now)).reduce((s, l) => s + l.servings, 0);
  const foodTarget = foodTargetFor(pet, now);
  const waterTarget = pet.waterTargetServings || 4;
  const lastFood = pet.foodLogs.length > 0 ? pet.foodLogs[pet.foodLogs.length - 1].amountGrams : null;
  const remaining = Math.max(foodTarget - foodToday, 0);
  const suggested = lastFood ?? Math.max(Math.round(foodTarget / 2 / 10) * 10, 10);

  items.push({
    id: `food-${pet.id}`, petId: pet.id, petName: pet.name, kind: 'food',
    done: foodToday >= foodTarget, progress: foodToday, target: foodTarget,
    suggestedGrams: remaining > 0 ? Math.min(suggested, remaining) : suggested,
  });
  items.push({
    id: `water-${pet.id}`, petId: pet.id, petName: pet.name, kind: 'water',
    done: waterToday >= waterTarget, progress: waterToday, target: waterTarget,
  });

  for (const med of pet.medications ?? []) {
    const given = medicationGivenToday(med, now);
    if (given || dosesGivenToday(med, now) > 0 || isMedicationDue(med, now)) {
      const perDay = dosesPerDay(med);
      items.push({
        id: `med-${pet.id}-${med.id}`, petId: pet.id, petName: pet.name, kind: 'medication',
        done: given, refId: med.id, title: med.dosage ? `${med.name} · ${med.dosage}` : med.name,
        ...(perDay > 1 ? { progress: Math.min(dosesGivenToday(med, now), perDay), target: perDay } : {}),
      });
    }
  }

  for (const task of pet.careTasks ?? []) {
    const doneToday = Boolean(task.lastDone && isSameLocalDay(task.lastDone, now));
    if (doneToday || isCareTaskDue(task, now)) {
      items.push({
        id: `care-${pet.id}-${task.id}`, petId: pet.id, petName: pet.name, kind: 'care',
        done: doneToday, refId: task.id, title: task.name,
      });
    }
  }

  for (const event of pet.healthEvents ?? []) {
    const due = vaccineDueDate(event);
    if (!due) continue;
    const dueDate = parseISO(due);
    if (!isValid(dueDate)) continue;
    const daysUntil = differenceInCalendarDays(dueDate, now);
    if (daysUntil <= VACCINE_SOON_DAYS) {
      items.push({
        id: `vac-${pet.id}-${event.id}`, petId: pet.id, petName: pet.name, kind: 'vaccine',
        done: false, refId: event.id, title: event.title, daysUntil,
      });
    }
  }
  return items;
}

/**
 * Average grams a day over the last 7 calendar days (today included). Days before the first food
 * log in that window are not counted, so a pet added yesterday isn't shown as under-eating.
 */
export function averageDailyIntake(logs: Array<{ date: string; amountGrams: number }>, now: Date = new Date()): number {
  const windowStart = startOfDay(addDays(now, -6));
  const inWindow = logs.filter((l) => {
    const d = parseISO(l.date);
    return isValid(d) && d >= windowStart && d <= now;
  });
  if (inWindow.length === 0) return 0;
  const first = inWindow.reduce((min, l) => (parseISO(l.date) < min ? parseISO(l.date) : min), parseISO(inWindow[0].date));
  const days = differenceInCalendarDays(startOfDay(now), startOfDay(first)) + 1;
  const total = inWindow.reduce((s, l) => s + l.amountGrams, 0);
  return Math.round(total / Math.min(Math.max(days, 1), 7));
}

/** How full a progress bar for food should be: eaten ÷ target, between 0 and 1. */
export function intakeShare(eaten: number, target: number): number {
  if (!(target > 0) || !(eaten > 0)) return 0;
  return Math.min(eaten / target, 1);
}
