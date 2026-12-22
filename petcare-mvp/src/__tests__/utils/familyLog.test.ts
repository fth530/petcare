import { buildFamilyLog, findRecentFeeding } from '../../utils/familyLog';
import { usePetStore } from '../../store/petStore';
import { useHouseholdStore } from '../../store/householdStore';
import { mergeSnapshots } from '../../services/SyncMerge';
import { applyMergedSnapshot, buildLocalSnapshot } from '../../services/HouseholdSnapshot';
import { Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 12, 0);
const VET = { name: '', clinic: '', phone: '', notes: '' };
const mk = (over: Partial<Pet>): Pet => ({
  id: 'p1', name: 'Max', type: 'dog', breed: '', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET,
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [], activityLogs: [],
  expenses: [], photos: [], careTasks: [], symptoms: [], ...over,
});
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 11, 22 + dayOffset, h, m).toISOString();

describe('buildFamilyLog', () => {
  it('merges every kind of entry across pets, newest first, within the window', () => {
    const pets = [
      mk({ foodLogs: [{ id: 'f1', date: at(8), amountGrams: 150, by: 'Ayşe' }, { id: 'old', date: at(8, 0, -9), amountGrams: 1 }],
        medications: [{ id: 'm', name: 'Pill', dosage: '', frequency: 'daily', startDate: at(1, 0, -5), logs: [{ id: 'd1', date: at(9), by: 'Batu' }] }],
        healthEvents: [{ id: 'v', type: 'vaccine', title: 'Rabies · Booster', seriesTitle: 'Rabies', date: at(10), status: 'done', doneBy: 'Batu' }] }),
      mk({ id: 'p2', name: 'Pamuk', waterLogs: [{ id: 'w1', date: at(11), servings: 1 }],
        careTasks: [{ id: 'c', name: 'Brush', type: 'other', frequencyDays: 3, lastDone: at(7, 30), lastDoneBy: 'Ayşe' }] }),
    ];
    const log = buildFamilyLog(pets, { now: NOW });
    expect(log.map((e) => `${e.petName}:${e.kind}:${e.by ?? '-'}`)).toEqual([
      'Pamuk:water:-', 'Max:vaccine:Batu', 'Max:medication:Batu', 'Max:food:Ayşe', 'Pamuk:care:Ayşe',
    ]);
    expect(log[1].name).toBe('Rabies');
  });
});

describe('findRecentFeeding', () => {
  it('finds the latest meal in the last two hours only', () => {
    const pet = mk({ foodLogs: [{ id: 'a', date: at(9), amountGrams: 100 }, { id: 'b', date: at(11, 20), amountGrams: 120, by: 'Ayşe' }] });
    expect(findRecentFeeding(pet, NOW)).toMatchObject({ minutesAgo: 40, log: { id: 'b' } });
    expect(findRecentFeeding(mk({ foodLogs: [{ id: 'a', date: at(9), amountGrams: 100 }] }), NOW)).toBeNull();
  });
});

describe('who did it', () => {
  beforeEach(() => {
    usePetStore.setState({ pets: [mk({ careTasks: [{ id: 'c', name: 'Bath', type: 'bath', frequencyDays: 7 }] })], supplies: [] });
  });
  afterEach(() => useHouseholdStore.getState().leaveHousehold());

  it('stamps the member name on logs only inside a household', () => {
    usePetStore.getState().addFoodLog('p1', { date: NOW.toISOString(), amountGrams: 50 });
    expect(usePetStore.getState().pets[0].foodLogs[0].by).toBeUndefined();
    useHouseholdStore.getState().createHousehold('Home', 'Batu', 'ABCDEFGHJK');
    usePetStore.getState().addFoodLog('p1', { date: NOW.toISOString(), amountGrams: 60 });
    usePetStore.getState().addWaterLog('p1', { date: NOW.toISOString(), servings: 1 });
    usePetStore.getState().markCareTaskDone('p1', 'c');
    const pet = usePetStore.getState().pets[0];
    expect(pet.foodLogs[1].by).toBe('Batu');
    expect(pet.waterLogs[0].by).toBe('Batu');
    expect(pet.careTasks[0].lastDoneBy).toBe('Batu');
  });

  it('keeps both members\' meals when two phones log at once', () => {
    const base = { version: 1, updatedAt: '', householdName: 'H', pets: [mk({})], insurancePolicies: [], savedVetClinics: [], members: [], activityFeed: [] };
    const phoneA = { ...base, pets: [mk({ foodLogs: [{ id: 'a', date: at(8), amountGrams: 100, by: 'Ayşe' }] })] };
    const phoneB = { ...base, pets: [mk({ foodLogs: [{ id: 'b', date: at(8, 5), amountGrams: 100, by: 'Batu' }] })] };
    const merged = mergeSnapshots(base, phoneA, phoneB);
    expect(merged.pets[0].foodLogs.map((l) => l.by)).toEqual(['Ayşe', 'Batu']);
  });

  it('sends supplies with the household and keeps local ones when an old snapshot has none', () => {
    usePetStore.getState().addSupply({ name: 'Kibble', kind: 'food', unit: 'g', quantity: 1000, warnDays: 5 });
    const snap = buildLocalSnapshot();
    expect(snap.supplies).toHaveLength(1);
    applyMergedSnapshot({ ...snap, supplies: undefined });
    expect(usePetStore.getState().supplies).toHaveLength(1);
    applyMergedSnapshot({ ...snap, supplies: [] });
    expect(usePetStore.getState().supplies).toHaveLength(0);
  });
});
