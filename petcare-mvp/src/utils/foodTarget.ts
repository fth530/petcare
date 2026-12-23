import { differenceInCalendarMonths, isValid, parseISO } from 'date-fns';
import { FOOD_TARGET_GRAMS } from '../constants';
import { Pet } from '../types/PetCare';

/**
 * Daily food for dogs and cats, from the AAHA 2021 Nutrition and Weight Management Guidelines
 * (Box 1): resting energy RER = 70 × kg^0.75, and daily energy = RER × a life-stage factor.
 *
 *   cat, neutered adult 1.2 · cat, intact adult 1.4 · kitten (under 12 months) 2.5
 *   dog, neutered adult 1.6 · dog, intact adult 1.8 · puppy under 4 months 3.0 · 4–12 months 2.0
 *
 * The guideline gives ranges (neutered cat 1.2–1.4, neutered dog 1.4–1.6, intact cat 1.4–1.6,
 * intact dog 1.6–1.8) and says to adjust by weight and body condition. "Not neutered" in the app
 * also means "unknown", so it uses the intact figure. Grams assume dry food at 3.5 kcal per gram.
 */
export const KCAL_PER_GRAM = 3.5;

type FoodInputs = Pick<Pet, 'type' | 'weightKg' | 'dateOfBirth' | 'isNeutered'>;

export function lifeStageFactor(pet: FoodInputs, now: Date = new Date()): number | null {
  if (pet.type !== 'dog' && pet.type !== 'cat') return null;
  const dob = pet.dateOfBirth ? parseISO(pet.dateOfBirth) : null;
  const months = dob && isValid(dob) ? differenceInCalendarMonths(now, dob) : null;
  if (pet.type === 'cat') {
    if (months !== null && months < 12) return 2.5;
    return pet.isNeutered ? 1.2 : 1.4;
  }
  if (months !== null && months < 4) return 3.0;
  if (months !== null && months < 12) return 2.0;
  return pet.isNeutered ? 1.6 : 1.8;
}

/** Daily energy in kcal, or null when it can't be worked out (no weight, or not a dog or cat). */
export function dailyKcal(pet: FoodInputs, now: Date = new Date()): number | null {
  const factor = lifeStageFactor(pet, now);
  if (factor === null || !(pet.weightKg > 0)) return null;
  return 70 * Math.pow(pet.weightKg, 0.75) * factor;
}

/** Suggested grams of dry food a day, rounded to 5 g, or null when it can't be worked out. */
export function suggestedFoodGrams(pet: FoodInputs, now: Date = new Date()): number | null {
  const kcal = dailyKcal(pet, now);
  if (kcal === null) return null;
  return Math.max(5, Math.round(kcal / KCAL_PER_GRAM / 5) * 5);
}

/**
 * The target the app uses for a pet. A target the owner typed stays as typed. One they left to
 * the app follows the pet's weight and age, so a kitten's target grows with it.
 */
export function foodTargetFor(pet: Pet, now: Date = new Date()): number {
  if (pet.foodTargetAuto) {
    const suggested = suggestedFoodGrams(pet, now);
    if (suggested !== null) return suggested;
  }
  return pet.foodTargetGrams > 0 ? pet.foodTargetGrams : FOOD_TARGET_GRAMS;
}

/**
 * Earlier versions gave every pet a 300 g target unless the owner typed one. For a cat that is
 * about three times too much, and nobody would have typed it, so a cat still at exactly 300 g is
 * moved to the calculated target. A dog's 300 g is a plausible amount someone may have chosen,
 * so dogs keep it.
 */
export function needsCatTargetMigration(pet: Pet): boolean {
  return pet.type === 'cat' && pet.foodTargetAuto === undefined && pet.foodTargetGrams === FOOD_TARGET_GRAMS;
}
