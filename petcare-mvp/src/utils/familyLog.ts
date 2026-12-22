import { differenceInMinutes, isValid, parseISO } from 'date-fns';
import { FoodLog, Pet } from '../types/PetCare';
import { localDayKey } from './todayItems';

export type FamilyLogKind = 'food' | 'water' | 'medication' | 'care' | 'vaccine';

export interface FamilyLogEntry {
  id: string;
  at: string;
  dayKey: string;
  petId: string;
  petName: string;
  kind: FamilyLogKind;
  by?: string;
  /** grams, servings */
  amount?: number;
  /** medication, care task or vaccine name */
  name?: string;
}

/**
 * One feed of what was done for every pet over the last `days` days, newest first, with who did it
 * when the entry was logged inside a household.
 */
export function buildFamilyLog(pets: Pet[], { days = 7, now = new Date() }: { days?: number; now?: Date } = {}): FamilyLogEntry[] {
  const since = now.getTime() - days * 86400000;
  const entries: FamilyLogEntry[] = [];
  const push = (e: Omit<FamilyLogEntry, 'dayKey'>) => {
    const d = parseISO(e.at);
    if (!isValid(d) || d.getTime() < since || d.getTime() > now.getTime() + 60000) return;
    entries.push({ ...e, dayKey: localDayKey(d) });
  };
  for (const pet of pets) {
    const base = { petId: pet.id, petName: pet.name };
    for (const l of pet.foodLogs) push({ ...base, id: `f-${l.id}`, at: l.date, kind: 'food', by: l.by, amount: l.amountGrams });
    for (const l of pet.waterLogs) push({ ...base, id: `w-${l.id}`, at: l.date, kind: 'water', by: l.by, amount: l.servings });
    for (const m of pet.medications ?? []) {
      for (const l of m.logs) push({ ...base, id: `m-${l.id}`, at: l.date, kind: 'medication', by: l.by, name: m.name });
    }
    for (const c of pet.careTasks ?? []) {
      if (c.lastDone) push({ ...base, id: `c-${c.id}-${c.lastDone}`, at: c.lastDone, kind: 'care', by: c.lastDoneBy, name: c.name });
    }
    for (const e of pet.healthEvents ?? []) {
      if (e.type === 'vaccine' && e.status === 'done') push({ ...base, id: `v-${e.id}`, at: e.date, kind: 'vaccine', by: e.doneBy, name: e.seriesTitle ?? e.title });
    }
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}

/** How long after a meal a new one counts as a possible double feeding. */
export const DOUBLE_FEED_WINDOW_MINUTES = 120;

export interface RecentFeeding { log: FoodLog; minutesAgo: number }

/** The latest meal in the window, if any, so the app can ask before logging another. */
export function findRecentFeeding(pet: Pet, now: Date = new Date(), windowMinutes = DOUBLE_FEED_WINDOW_MINUTES): RecentFeeding | null {
  let best: RecentFeeding | null = null;
  for (const log of pet.foodLogs) {
    const d = parseISO(log.date);
    if (!isValid(d)) continue;
    const minutesAgo = differenceInMinutes(now, d);
    if (minutesAgo < 0 || minutesAgo > windowMinutes) continue;
    if (!best || minutesAgo < best.minutesAgo) best = { log, minutesAgo };
  }
  return best;
}
