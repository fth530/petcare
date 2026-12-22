import { addDays, addMonths, differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns';
import { CareTask, HealthEvent, Medication, Pet } from '../types/PetCare';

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

/** Whether a dose of this medication is due today (and not given yet today). */
export function isMedicationDue(med: Medication, now: Date = new Date()): boolean {
  const start = parseISO(med.startDate);
  if (isValid(start) && startOfDay(start) > startOfDay(now)) return false;
  if (med.endDate) {
    const end = parseISO(med.endDate);
    if (isValid(end) && startOfDay(end) < startOfDay(now)) return false;
  }
  if (med.frequency === 'as_needed') return false;
  const last = lastLogDate(med);
  if (last && localDayKey(last) === localDayKey(now)) return false;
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

export function medicationGivenToday(med: Medication, now: Date = new Date()): boolean {
  return (med.logs ?? []).some((l) => isSameLocalDay(l.date, now));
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
  const foodTarget = pet.foodTargetGrams || 300;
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
    if (given || isMedicationDue(med, now)) {
      items.push({
        id: `med-${pet.id}-${med.id}`, petId: pet.id, petName: pet.name, kind: 'medication',
        done: given, refId: med.id, title: med.dosage ? `${med.name} · ${med.dosage}` : med.name,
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
