import { averageDailyFood, daysLeft, estimateDailyUse, lowSupplies } from '../../utils/supplies';
import { usePetStore } from '../../store/petStore';
import { Pet, Supply } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 12);
const VET = { name: '', clinic: '', phone: '', notes: '' };
const pet = (over: Partial<Pet> = {}): Pet => ({
  id: 'p1', name: 'Max', type: 'dog', breed: '', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET,
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [], activityLogs: [],
  expenses: [], photos: [], careTasks: [], symptoms: [], ...over,
});
const supply = (over: Partial<Supply>): Supply => ({
  id: 's1', name: 'Kibble', kind: 'food', unit: 'g', quantity: 3000, warnDays: 5, updatedAt: NOW.toISOString(), ...over,
});
const day = (n: number, h = 9) => new Date(2026, 11, 22 - n, h).toISOString();

describe('supply estimates', () => {
  it('averages food per logged day over the last week, else uses the target', () => {
    const p = pet({ foodLogs: [
      { id: 'a', date: day(0), amountGrams: 200 }, { id: 'b', date: day(1), amountGrams: 150 }, { id: 'c', date: day(1, 18), amountGrams: 150 },
      { id: 'old', date: day(10), amountGrams: 900 },
    ] });
    expect(averageDailyFood(p, NOW)).toBe(250);
    expect(averageDailyFood(pet(), NOW)).toBe(300);
  });
  it('uses the owner number first, then the pet, then the medication schedule', () => {
    const med = { id: 'm1', name: 'Pill', dosage: '', frequency: 'daily' as const, reminderTimes: ['08:00', '20:00'], startDate: day(5), logs: [] };
    const pets = [pet({ medications: [med] })];
    expect(estimateDailyUse(supply({ dailyUse: 100, petId: 'p1' }), pets, NOW)).toBe(100);
    expect(estimateDailyUse(supply({ petId: 'p1' }), pets, NOW)).toBe(300);
    expect(estimateDailyUse(supply({ kind: 'medicine', unit: 'pcs', petId: 'p1', medicationId: 'm1' }), pets, NOW)).toBe(2);
    expect(estimateDailyUse(supply({ kind: 'litter' }), pets, NOW)).toBeNull();
  });
  it('counts days left and lists low items, most urgent first', () => {
    const pets = [pet()];
    expect(daysLeft(supply({ petId: 'p1', quantity: 1000 }), pets, NOW)).toBe(3);
    expect(daysLeft(supply({ quantity: 0 }), pets, NOW)).toBe(0);
    expect(daysLeft(supply({ kind: 'litter' }), pets, NOW)).toBeNull();
    const low = lowSupplies([
      supply({ id: 'ok', petId: 'p1', quantity: 9000 }),
      supply({ id: 'soon', petId: 'p1', quantity: 1000 }),
      supply({ id: 'out', kind: 'litter', unit: 'g', quantity: 0 }),
    ], pets, NOW);
    expect(low.map((l) => l.supply.id)).toEqual(['out', 'soon']);
  });
});

describe('supply store', () => {
  beforeEach(() => usePetStore.setState({ pets: [pet({ medications: [{ id: 'm1', name: 'Pill', dosage: '', frequency: 'daily', startDate: day(3), logs: [] }] })], supplies: [] }));
  const supplies = () => usePetStore.getState().supplies;

  it('food logs and doses use up linked stock, never below zero, and restock adds back', () => {
    const s = usePetStore.getState();
    s.addSupply({ name: 'Kibble', kind: 'food', unit: 'g', quantity: 500, warnDays: 5, petId: 'p1' });
    s.addSupply({ name: 'Pills', kind: 'medicine', unit: 'pcs', quantity: 1, warnDays: 3, petId: 'p1', medicationId: 'm1' });
    s.addSupply({ name: 'Other pet food', kind: 'food', unit: 'g', quantity: 500, warnDays: 5, petId: 'p2' });
    usePetStore.getState().addFoodLog('p1', { date: NOW.toISOString(), amountGrams: 200 });
    expect(supplies()[0].quantity).toBe(300);
    expect(supplies()[2].quantity).toBe(500);
    usePetStore.getState().logMedicationDose('p1', 'm1');
    usePetStore.getState().logMedicationDose('p1', 'm1');
    expect(supplies()[1].quantity).toBe(0);
    usePetStore.getState().restockSupply(supplies()[1].id, 30);
    expect(supplies()[1].quantity).toBe(30);
    usePetStore.getState().deleteSupply(supplies()[2].id);
    expect(supplies()).toHaveLength(2);
  });
});
