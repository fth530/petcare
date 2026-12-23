import { dailyKcal, foodTargetFor, lifeStageFactor, needsCatTargetMigration, suggestedFoodGrams } from '../../utils/foodTarget';
import { usePetStore } from '../../store/petStore';
import { buildTodayItems } from '../../utils/todayItems';
import { Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 23, 12);
const monthsAgo = (m: number) => new Date(2026, 11 - m, 23).toISOString();
const VET = { name: '', clinic: '', phone: '', notes: '' };
const pet = (over: Partial<Pet>): Pet => ({
  id: 'p', name: 'Pamuk', type: 'cat', breed: '', gender: 'male', weightKg: 4, foodTargetGrams: 300, waterTargetServings: 4, vet: VET,
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [], activityLogs: [], expenses: [],
  photos: [], careTasks: [], symptoms: [], ...over,
});

describe('daily food from AAHA 2021 (RER = 70 × kg^0.75 × life-stage factor)', () => {
  it('uses the guideline factors for each life stage', () => {
    expect(lifeStageFactor(pet({ isNeutered: true, dateOfBirth: monthsAgo(36) }), NOW)).toBe(1.2);
    expect(lifeStageFactor(pet({ dateOfBirth: monthsAgo(36) }), NOW)).toBe(1.4);
    expect(lifeStageFactor(pet({ dateOfBirth: monthsAgo(3) }), NOW)).toBe(2.5);
    expect(lifeStageFactor(pet({ type: 'dog', dateOfBirth: monthsAgo(2) }), NOW)).toBe(3.0);
    expect(lifeStageFactor(pet({ type: 'dog', dateOfBirth: monthsAgo(6) }), NOW)).toBe(2.0);
    expect(lifeStageFactor(pet({ type: 'dog', isNeutered: true, dateOfBirth: monthsAgo(48) }), NOW)).toBe(1.6);
    expect(lifeStageFactor(pet({ type: 'dog' }), NOW)).toBe(1.8); // no birth date: adult
    expect(lifeStageFactor(pet({ type: 'other' }), NOW)).toBeNull();
  });

  it('gives sensible grams for a cat, a kitten and a dog', () => {
    expect(Math.round(dailyKcal(pet({ isNeutered: true }), NOW)!)).toBe(238);
    expect(suggestedFoodGrams(pet({ isNeutered: true }), NOW)).toBe(70);              // 4 kg neutered cat
    expect(suggestedFoodGrams(pet({ weightKg: 1.5, dateOfBirth: monthsAgo(3) }), NOW)).toBe(70); // 3-month kitten
    expect(suggestedFoodGrams(pet({ type: 'dog', weightKg: 24, isNeutered: true }), NOW)).toBe(345);
    expect(suggestedFoodGrams(pet({ type: 'dog', weightKg: 5, dateOfBirth: monthsAgo(3) }), NOW)).toBe(200); // puppy
  });

  it('works nothing out without a weight or for other animals', () => {
    expect(suggestedFoodGrams(pet({ weightKg: 0 }), NOW)).toBeNull();
    expect(suggestedFoodGrams(pet({ type: 'other' }), NOW)).toBeNull();
  });
});

describe('which target a pet uses', () => {
  it('keeps a typed target and follows weight and age when left to the app', () => {
    expect(foodTargetFor(pet({ foodTargetGrams: 90, foodTargetAuto: false }), NOW)).toBe(90);
    const kitten = pet({ weightKg: 1.5, dateOfBirth: monthsAgo(3), foodTargetGrams: 70, foodTargetAuto: true });
    expect(foodTargetFor({ ...kitten, weightKg: 3, dateOfBirth: monthsAgo(8) }, NOW)).toBe(115);
    expect(foodTargetFor(pet({ foodTargetAuto: true, weightKg: 0, foodTargetGrams: 60 }), NOW)).toBe(60);
  });

  it('feeds the Today card the same target', () => {
    const [food] = buildTodayItems(pet({ isNeutered: true, foodTargetAuto: true }), NOW);
    expect(food.target).toBe(70);
  });
});

describe('cats saved with the old 300 g default', () => {
  it('moves only cats still at exactly 300 g with no choice recorded', () => {
    expect(needsCatTargetMigration(pet({}))).toBe(true);
    expect(needsCatTargetMigration(pet({ foodTargetGrams: 80 }))).toBe(false);
    expect(needsCatTargetMigration(pet({ foodTargetAuto: false }))).toBe(false);
    expect(needsCatTargetMigration(pet({ type: 'dog' }))).toBe(false);
  });

  it('updates them in the store and leaves dogs and typed targets alone', () => {
    usePetStore.setState({ pets: [
      pet({ id: 'a', isNeutered: true }),
      pet({ id: 'b', foodTargetGrams: 80 }),
      pet({ id: 'c', type: 'dog', weightKg: 24 }),
    ] });
    usePetStore.getState().migrateCatFoodTargets();
    const [a, b, c] = usePetStore.getState().pets;
    expect(a).toMatchObject({ foodTargetAuto: true, foodTargetGrams: 70 });
    expect(b).toMatchObject({ foodTargetGrams: 80 });
    expect(b.foodTargetAuto).toBeUndefined();
    expect(c).toMatchObject({ foodTargetGrams: 300 });
    expect(c.foodTargetAuto).toBeUndefined();
  });
});
