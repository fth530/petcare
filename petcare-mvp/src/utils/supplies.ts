import { differenceInCalendarDays, parseISO, isValid } from 'date-fns';
import { Medication, Pet, Supply } from '../types/PetCare';
import { foodTargetFor } from './foodTarget';

export const DEFAULT_WARN_DAYS = 5;

function dosesPerDay(med: Medication): number | null {
  const perDay = Math.max(med.reminderTimes?.length ?? 1, 1);
  switch (med.frequency) {
    case 'daily': return perDay;
    case 'weekly': return perDay / 7;
    case 'monthly': return perDay / 30;
    case 'custom': return perDay / Math.max(med.customIntervalDays ?? 1, 1);
    default: return null;
  }
}

/** Average grams a pet ate per day over the last 7 days that have logs; falls back to the daily target. */
export function averageDailyFood(pet: Pet, now: Date = new Date()): number {
  const recent = pet.foodLogs.filter((l) => {
    const d = parseISO(l.date);
    return isValid(d) && differenceInCalendarDays(now, d) < 7 && differenceInCalendarDays(now, d) >= 0;
  });
  if (recent.length === 0) return foodTargetFor(pet);
  const days = new Set(recent.map((l) => l.date.slice(0, 10))).size;
  const total = recent.reduce((s, l) => s + l.amountGrams, 0);
  return Math.round(total / Math.max(days, 1));
}

/** Daily use: the owner's number when set, otherwise estimated from the linked pet or medication. */
export function estimateDailyUse(supply: Supply, pets: Pet[], now: Date = new Date()): number | null {
  if (supply.dailyUse && supply.dailyUse > 0) return supply.dailyUse;
  const pet = supply.petId ? pets.find((p) => p.id === supply.petId) : undefined;
  if (supply.kind === 'food' && supply.unit === 'g' && pet) return averageDailyFood(pet, now) || null;
  if (supply.medicationId && pet) {
    const med = pet.medications.find((m) => m.id === supply.medicationId);
    if (med) return dosesPerDay(med);
  }
  return null;
}

/** Whole days the stock will last, or null when use is unknown. 0 means it has run out. */
export function daysLeft(supply: Supply, pets: Pet[], now: Date = new Date()): number | null {
  if (supply.quantity <= 0) return 0;
  const use = estimateDailyUse(supply, pets, now);
  if (!use || use <= 0) return null;
  return Math.floor(supply.quantity / use);
}

export interface SupplyAlert { supply: Supply; daysLeft: number }

/** Supplies at or under their warning threshold, the most urgent first. */
export function lowSupplies(supplies: Supply[], pets: Pet[], now: Date = new Date()): SupplyAlert[] {
  return supplies
    .map((supply) => ({ supply, daysLeft: daysLeft(supply, pets, now) }))
    .filter((x): x is SupplyAlert => x.daysLeft !== null && x.daysLeft <= x.supply.warnDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
