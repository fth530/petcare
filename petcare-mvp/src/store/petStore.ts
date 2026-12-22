import { create } from 'zustand';
import { addMonths, differenceInCalendarMonths, isValid, parseISO } from 'date-fns';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Pet, HealthEvent, FoodLog, WaterLog, WeightLog, GroomingLog,
  Medication, ActivityLog, Expense, Photo,
  CareTask, Symptom, InsurancePolicy, SavedVetClinic, Supply,
} from '../types/PetCare';
import { translations, TranslationKey } from '../i18n/translations';
import { useHouseholdStore } from './householdStore';

interface PetStore {
  pets: Pet[];
  insurancePolicies: InsurancePolicy[];
  savedVetClinics: SavedVetClinic[];
  supplies: Supply[];
  isLoading: boolean;
  hasHydrated: boolean;

  setHasHydrated: (value: boolean) => void;

  addPet: (pet: Omit<Pet, 'id' | 'healthEvents' | 'foodLogs' | 'waterLogs' | 'weightLogs' | 'groomingLogs' | 'medications' | 'activityLogs' | 'expenses' | 'photos' | 'careTasks' | 'symptoms'>) => void;
  updatePet: (petId: string, updates: Partial<Pet>) => void;
  deletePet: (petId: string) => void;

  addHealthEvent: (petId: string, event: Omit<HealthEvent, 'id'>) => void;
  updateHealthEvent: (petId: string, eventId: string, updates: Partial<Omit<HealthEvent, 'id'>>) => void;
  deleteHealthEvent: (petId: string, eventId: string) => void;
  /** Adds planned vaccine doses; a planId already on the pet is skipped. */
  addPlannedVaccines: (petId: string, doses: Array<{ title: string; seriesTitle: string; date: string; planId: string; repeatMonths?: number }>) => void;
  /** Marks a vaccine given now and plans the repeat when the dose has one. */
  markVaccineDone: (petId: string, eventId: string, at?: Date) => void;
  markVaccineNotNeeded: (petId: string, eventId: string) => void;
  restoreVaccine: (petId: string, eventId: string) => void;

  addFoodLog: (petId: string, log: Omit<FoodLog, 'id'>) => void;
  addWaterLog: (petId: string, log: Omit<WaterLog, 'id'>) => void;

  addWeightLog: (petId: string, log: Omit<WeightLog, 'id'>) => void;
  deleteWeightLog: (petId: string, logId: string) => void;

  addGroomingLog: (petId: string, log: Omit<GroomingLog, 'id'>) => void;
  deleteGroomingLog: (petId: string, logId: string) => void;

  addMedication: (petId: string, med: Omit<Medication, 'id' | 'logs'>) => void;
  updateMedication: (petId: string, medId: string, updates: Partial<Omit<Medication, 'id' | 'logs'>>) => void;
  deleteMedication: (petId: string, medId: string) => void;
  logMedicationDose: (petId: string, medId: string) => void;

  addActivityLog: (petId: string, log: Omit<ActivityLog, 'id'>) => void;
  deleteActivityLog: (petId: string, logId: string) => void;

  addExpense: (petId: string, expense: Omit<Expense, 'id'>) => void;
  deleteExpense: (petId: string, expenseId: string) => void;

  addPhoto: (petId: string, photo: Omit<Photo, 'id'>) => void;
  deletePhoto: (petId: string, photoId: string) => void;

  addCareTask: (petId: string, task: Omit<CareTask, 'id'>) => void;
  updateCareTask: (petId: string, taskId: string, updates: Partial<Omit<CareTask, 'id'>>) => void;
  deleteCareTask: (petId: string, taskId: string) => void;
  markCareTaskDone: (petId: string, taskId: string) => void;

  addSymptom: (petId: string, symptom: Omit<Symptom, 'id'>) => void;
  deleteSymptom: (petId: string, symptomId: string) => void;

  addInsurancePolicy: (policy: Omit<InsurancePolicy, 'id'>) => void;
  updateInsurancePolicy: (policyId: string, updates: Partial<Omit<InsurancePolicy, 'id'>>) => void;
  deleteInsurancePolicy: (policyId: string) => void;

  addVetClinic: (clinic: Omit<SavedVetClinic, 'id'>) => void;
  updateVetClinic: (clinicId: string, updates: Partial<Omit<SavedVetClinic, 'id'>>) => void;
  deleteVetClinic: (clinicId: string) => void;

  importPets: (pets: Pet[]) => void;

  addSupply: (supply: Omit<Supply, 'id' | 'updatedAt'>) => void;
  updateSupply: (supplyId: string, updates: Partial<Omit<Supply, 'id'>>) => void;
  deleteSupply: (supplyId: string) => void;
  /** Adds what was bought to the amount left. */
  restockSupply: (supplyId: string, amount: number) => void;

  loadMockDataIfEmpty: () => void;
  /** Re-label the untouched demo pet's sample entries in the current language. */
  localizeDemoData: (t: (key: TranslationKey) => string) => void;
}

const mockPet: Pet = {
  id: 'mock-1',
  name: 'Max',
  type: 'dog',
  breed: 'Golden Retriever',
  dateOfBirth: '2021-05-10T00:00:00.000Z',
  gender: 'male',
  weightKg: 32,
  foodTargetGrams: 320,
  waterTargetServings: 4,
  vet: { name: 'Dr. Smith', clinic: 'City Vet Clinic', phone: '+1 555 0123', notes: '' },
  healthEvents: [
    {
      id: 'event-1',
      type: 'vaccine',
      title: 'Rabies Booster',
      date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      nextDueDate: new Date(Date.now() + 335 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'event-2',
      type: 'vet_visit',
      title: 'Annual Checkup',
      date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ],
  foodLogs: [
    { id: 'food-1', date: new Date().toISOString(), amountGrams: 150 },
  ],
  waterLogs: [
    { id: 'water-1', date: new Date().toISOString(), servings: 2 },
  ],
  weightLogs: [
    { id: 'w-1', date: new Date(Date.now() - 90 * 86400000).toISOString(), weightKg: 30 },
    { id: 'w-2', date: new Date(Date.now() - 60 * 86400000).toISOString(), weightKg: 31 },
    { id: 'w-3', date: new Date(Date.now() - 30 * 86400000).toISOString(), weightKg: 31.5 },
    { id: 'w-4', date: new Date().toISOString(), weightKg: 32 },
  ],
  groomingLogs: [
    { id: 'g-1', date: new Date(Date.now() - 14 * 86400000).toISOString(), type: 'bath' },
    { id: 'g-2', date: new Date(Date.now() - 7 * 86400000).toISOString(), type: 'nails' },
  ],
  medications: [
    {
      id: 'med-1',
      name: 'Heartgard Plus',
      dosage: '1 chewable',
      frequency: 'monthly',
      startDate: new Date(Date.now() - 90 * 86400000).toISOString(),
      notes: 'Give with food',
      logs: [
        { id: 'dose-1', date: new Date(Date.now() - 60 * 86400000).toISOString() },
        { id: 'dose-2', date: new Date(Date.now() - 30 * 86400000).toISOString() },
      ],
    },
  ],
  activityLogs: [
    { id: 'act-1', date: new Date(Date.now() - 2 * 86400000).toISOString(), type: 'walk', durationMinutes: 30, distanceKm: 2.5 },
    { id: 'act-2', date: new Date(Date.now() - 1 * 86400000).toISOString(), type: 'play', durationMinutes: 20 },
    { id: 'act-3', date: new Date().toISOString(), type: 'walk', durationMinutes: 45, distanceKm: 3.2 },
  ],
  expenses: [
    { id: 'exp-1', date: new Date(Date.now() - 30 * 86400000).toISOString(), category: 'vet', amount: 120, description: 'Annual Checkup' },
    { id: 'exp-2', date: new Date(Date.now() - 15 * 86400000).toISOString(), category: 'food', amount: 45, description: 'Dry food 10kg' },
    { id: 'exp-3', date: new Date(Date.now() - 7 * 86400000).toISOString(), category: 'medicine', amount: 28, description: 'Heartgard Plus' },
  ],
  photos: [],
  careTasks: [
    { id: 'ct-1', name: 'Bath', type: 'bath', frequencyDays: 14, lastDone: new Date(Date.now() - 12 * 86400000).toISOString() },
    { id: 'ct-2', name: 'Nail Trim', type: 'nails', frequencyDays: 21, lastDone: new Date(Date.now() - 18 * 86400000).toISOString() },
    { id: 'ct-3', name: 'Dental', type: 'dental', frequencyDays: 7 },
  ],
  symptoms: [],
};

export const DEMO_PET_ID = 'mock-1';

/** Which sample entry carries which translated label. */
const DEMO_LABELS: Array<{ list: 'healthEvents' | 'careTasks' | 'expenses' | 'medications'; id: string; field: string; key: TranslationKey }> = [
  { list: 'healthEvents', id: 'event-1', field: 'title', key: 'demoRabies' },
  { list: 'healthEvents', id: 'event-2', field: 'title', key: 'demoAnnualCheckup' },
  { list: 'careTasks', id: 'ct-1', field: 'name', key: 'bath' },
  { list: 'careTasks', id: 'ct-2', field: 'name', key: 'demoNailTrim' },
  { list: 'careTasks', id: 'ct-3', field: 'name', key: 'dental' },
  { list: 'expenses', id: 'exp-1', field: 'description', key: 'demoAnnualCheckup' },
  { list: 'expenses', id: 'exp-2', field: 'description', key: 'demoDryFood' },
  { list: 'medications', id: 'med-1', field: 'dosage', key: 'demoChewable' },
  { list: 'medications', id: 'med-1', field: 'notes', key: 'demoGiveWithFood' },
];

// Labels the demo data shipped with before it was translated.
const LEGACY_DEMO_VALUES: Partial<Record<TranslationKey, string[]>> = {
  demoRabies: ['Rabies Booster'], demoAnnualCheckup: ['Annual Checkup'], demoNailTrim: ['Nail Trim'],
  demoDryFood: ['Dry food 10kg'], demoGiveWithFood: ['Give with food'], demoChewable: ['1 chewable'],
};

function knownDemoValues(key: TranslationKey): Set<string> {
  const values = new Set<string>(LEGACY_DEMO_VALUES[key] ?? []);
  for (const lang of Object.values(translations)) values.add((lang as Record<string, string>)[key]);
  return values;
}

/** Relabels demo entries the user hasn't edited. Pure, exported for tests. */
export function localizeDemoPet(pet: Pet, t: (key: TranslationKey) => string): Pet {
  if (pet.id !== DEMO_PET_ID) return pet;
  let next: Pet = pet;
  for (const label of DEMO_LABELS) {
    const list = (next[label.list] ?? []) as unknown as Array<Record<string, unknown>>;
    const idx = list.findIndex((item) => item.id === label.id);
    if (idx < 0) continue;
    const current = list[idx][label.field];
    const wanted = t(label.key);
    if (typeof current !== 'string' || current === wanted || !knownDemoValues(label.key).has(current)) continue;
    const copy = [...list];
    copy[idx] = { ...copy[idx], [label.field]: wanted };
    next = { ...next, [label.list]: copy };
  }
  return next;
}

/** Lowers matching supplies by an amount, never below zero. */
function consumeSupplies(supplies: Supply[] | undefined, match: (s: Supply) => boolean, amount: number): Supply[] {
  const list = supplies ?? [];
  if (!list.some(match)) return list;
  const now = new Date().toISOString();
  return list.map((x) => (match(x) ? { ...x, quantity: Math.max(x.quantity - amount, 0), updatedAt: now } : x));
}

/** Name stamped on logs while this device is in a household, so the family log shows who did it. */
function currentActor(): string | undefined {
  const { householdCode, memberName } = useHouseholdStore.getState();
  return householdCode && memberName ? memberName : undefined;
}

const withActor = <T extends object>(log: T): T & { by?: string } => {
  const by = (log as { by?: string }).by ?? currentActor();
  return by ? { ...log, by } : log;
};

const generateId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const patchPet = (pets: Pet[], petId: string, fn: (pet: Pet) => Partial<Pet>): Pet[] =>
  pets.map((p) => (p.id === petId ? { ...p, ...fn(p) } : p));

export const usePetStore = create<PetStore>()(
  persist(
    (set, get) => ({
      pets: [],
      insurancePolicies: [],
      savedVetClinics: [],
      supplies: [],
      isLoading: false,
      hasHydrated: false,

      setHasHydrated: (value) => set({ hasHydrated: value }),

      loadMockDataIfEmpty: () => {
        if (get().pets.length === 0) {
          set({ pets: [mockPet] });
        }
      },

      localizeDemoData: (t) => {
        const pets = get().pets;
        const next = pets.map((p) => localizeDemoPet(p, t));
        if (next.some((p, i) => p !== pets[i])) set({ pets: next });
      },

      addPet: (petData) =>
        set((state) => ({
          pets: [
            ...state.pets,
            {
              ...petData,
              id: generateId(),
              healthEvents: [],
              foodLogs: [],
              waterLogs: [],
              weightLogs: [],
              groomingLogs: [],
              medications: [],
              activityLogs: [],
              expenses: [],
              photos: [],
              careTasks: [],
              symptoms: [],
            },
          ],
        })),

      updatePet: (petId, updates) =>
        set((state) => ({ pets: patchPet(state.pets, petId, () => updates) })),

      deletePet: (petId) =>
        set((state) => ({ pets: state.pets.filter((pet) => pet.id !== petId) })),

      addHealthEvent: (petId, eventData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            healthEvents: [...p.healthEvents, { ...eventData, id: generateId() }],
          })),
        })),

      updateHealthEvent: (petId, eventId, updates) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            healthEvents: p.healthEvents.map((e) => (e.id === eventId ? { ...e, ...updates } : e)),
          })),
        })),

      deleteHealthEvent: (petId, eventId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            healthEvents: p.healthEvents.filter((e) => e.id !== eventId),
          })),
        })),

      addPlannedVaccines: (petId, doses) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => {
            const existing = new Set(p.healthEvents.map((e) => e.planId).filter(Boolean));
            const added: HealthEvent[] = doses
              .filter((d) => !existing.has(d.planId))
              .map((d) => ({
                id: generateId(), type: 'vaccine', title: d.title, seriesTitle: d.seriesTitle,
                date: d.date, nextDueDate: d.date, status: 'planned', planId: d.planId,
                repeatMonths: d.repeatMonths,
              }));
            return { healthEvents: [...p.healthEvents, ...added] };
          }),
        })),

      markVaccineDone: (petId, eventId, at = new Date()) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => {
            const ev = p.healthEvents.find((e) => e.id === eventId);
            if (!ev || ev.type !== 'vaccine' || (ev.status === 'done' && !ev.nextDueDate)) return {};
            const nowIso = at.toISOString();
            if (ev.status === 'planned' || ev.status === 'not_needed') {
              const done: HealthEvent = { ...ev, status: 'done', date: nowIso, nextDueDate: undefined, doneBy: currentActor() };
              const next: HealthEvent[] = ev.repeatMonths
                ? [{
                    id: generateId(), type: 'vaccine', title: ev.seriesTitle ?? ev.title, seriesTitle: ev.seriesTitle,
                    date: addMonths(at, ev.repeatMonths).toISOString(),
                    nextDueDate: addMonths(at, ev.repeatMonths).toISOString(),
                    status: 'planned', planId: `${ev.planId ?? ev.id}+${ev.repeatMonths}m`, repeatMonths: ev.repeatMonths,
                  }]
                : [];
              return { healthEvents: [...p.healthEvents.map((e) => (e.id === eventId ? done : e)), ...next] };
            }
            // A recorded vaccine whose next due date has come: record today's dose with the same interval.
            const last = parseISO(ev.date);
            const due = ev.nextDueDate ? parseISO(ev.nextDueDate) : null;
            const months = due && isValid(due) && isValid(last) ? Math.max(differenceInCalendarMonths(due, last), 1) : 12;
            const record: HealthEvent = {
              id: generateId(), type: 'vaccine', title: ev.title, date: nowIso,
              nextDueDate: addMonths(at, months).toISOString(), status: 'done', doneBy: currentActor(),
            };
            return { healthEvents: [...p.healthEvents.map((e) => (e.id === eventId ? { ...e, nextDueDate: undefined } : e)), record] };
          }),
        })),

      markVaccineNotNeeded: (petId, eventId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            healthEvents: p.healthEvents.map((e) =>
              e.id === eventId ? { ...e, status: 'not_needed' as const, nextDueDate: undefined } : e),
          })),
        })),

      restoreVaccine: (petId, eventId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            healthEvents: p.healthEvents.map((e) =>
              e.id === eventId && e.status === 'not_needed' ? { ...e, status: 'planned' as const, nextDueDate: e.date } : e),
          })),
        })),

      addFoodLog: (petId, logData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            foodLogs: [...p.foodLogs, withActor({ ...logData, id: generateId() })],
          })),
          supplies: consumeSupplies(state.supplies, (x) => x.kind === 'food' && x.unit === 'g' && x.petId === petId, logData.amountGrams),
        })),

      addWaterLog: (petId, logData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            waterLogs: [...p.waterLogs, withActor({ ...logData, id: generateId() })],
          })),
        })),

      addWeightLog: (petId, logData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => {
            const nextLogs = [...(p.weightLogs ?? []), { ...logData, id: generateId() }];
            const latest = [...nextLogs].sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
            )[0];
            return {
              weightLogs: nextLogs,
              weightKg: latest ? latest.weightKg : p.weightKg,
            };
          }),
        })),

      deleteWeightLog: (petId, logId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            weightLogs: (p.weightLogs ?? []).filter((l) => l.id !== logId),
          })),
        })),

      addGroomingLog: (petId, logData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            groomingLogs: [...(p.groomingLogs ?? []), { ...logData, id: generateId() }],
          })),
        })),

      deleteGroomingLog: (petId, logId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            groomingLogs: (p.groomingLogs ?? []).filter((l) => l.id !== logId),
          })),
        })),

      addMedication: (petId, medData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            medications: [...(p.medications ?? []), { ...medData, id: generateId(), logs: [] }],
          })),
        })),

      updateMedication: (petId, medId, updates) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            medications: (p.medications ?? []).map((m) =>
              m.id === medId ? { ...m, ...updates } : m
            ),
          })),
        })),

      deleteMedication: (petId, medId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            medications: (p.medications ?? []).filter((m) => m.id !== medId),
          })),
        })),

      logMedicationDose: (petId, medId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            medications: (p.medications ?? []).map((m) =>
              m.id === medId
                ? { ...m, logs: [...m.logs, withActor({ id: generateId(), date: new Date().toISOString() })] }
                : m
            ),
          })),
          supplies: consumeSupplies(state.supplies, (x) => x.medicationId === medId && x.unit === 'pcs', 1),
        })),

      addActivityLog: (petId, logData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            activityLogs: [...(p.activityLogs ?? []), { ...logData, id: generateId() }],
          })),
        })),

      deleteActivityLog: (petId, logId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            activityLogs: (p.activityLogs ?? []).filter((l) => l.id !== logId),
          })),
        })),

      addExpense: (petId, expenseData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            expenses: [...(p.expenses ?? []), { ...expenseData, id: generateId() }],
          })),
        })),

      deleteExpense: (petId, expenseId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            expenses: (p.expenses ?? []).filter((e) => e.id !== expenseId),
          })),
        })),

      addPhoto: (petId, photoData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            photos: [...(p.photos ?? []), { ...photoData, id: generateId() }],
          })),
        })),

      deletePhoto: (petId, photoId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            photos: (p.photos ?? []).filter((ph) => ph.id !== photoId),
          })),
        })),

      addCareTask: (petId, taskData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            careTasks: [...(p.careTasks ?? []), { ...taskData, id: generateId() }],
          })),
        })),

      updateCareTask: (petId, taskId, updates) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            careTasks: (p.careTasks ?? []).map((t) => (t.id === taskId ? { ...t, ...updates } : t)),
          })),
        })),

      deleteCareTask: (petId, taskId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            careTasks: (p.careTasks ?? []).filter((t) => t.id !== taskId),
          })),
        })),

      markCareTaskDone: (petId, taskId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            careTasks: (p.careTasks ?? []).map((t) =>
              t.id === taskId ? { ...t, lastDone: new Date().toISOString(), lastDoneBy: currentActor() } : t
            ),
          })),
        })),

      addSymptom: (petId, symptomData) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            symptoms: [...(p.symptoms ?? []), { ...symptomData, id: generateId() }],
          })),
        })),

      deleteSymptom: (petId, symptomId) =>
        set((state) => ({
          pets: patchPet(state.pets, petId, (p) => ({
            symptoms: (p.symptoms ?? []).filter((s) => s.id !== symptomId),
          })),
        })),

      addInsurancePolicy: (policyData) =>
        set((state) => ({
          insurancePolicies: [
            ...(state.insurancePolicies ?? []),
            { ...policyData, id: generateId() },
          ],
        })),

      updateInsurancePolicy: (policyId, updates) =>
        set((state) => ({
          insurancePolicies: (state.insurancePolicies ?? []).map((pol) =>
            pol.id === policyId ? { ...pol, ...updates } : pol
          ),
        })),

      deleteInsurancePolicy: (policyId) =>
        set((state) => ({
          insurancePolicies: (state.insurancePolicies ?? []).filter((pol) => pol.id !== policyId),
        })),

      addVetClinic: (clinicData) =>
        set((state) => ({
          savedVetClinics: [
            ...(state.savedVetClinics ?? []),
            { ...clinicData, id: generateId() },
          ],
        })),

      updateVetClinic: (clinicId, updates) =>
        set((state) => ({
          savedVetClinics: (state.savedVetClinics ?? []).map((c) =>
            c.id === clinicId ? { ...c, ...updates } : c
          ),
        })),

      deleteVetClinic: (clinicId) =>
        set((state) => ({
          savedVetClinics: (state.savedVetClinics ?? []).filter((c) => c.id !== clinicId),
        })),

      importPets: (importedPets) =>
        set({
          pets: importedPets,
        }),

      addSupply: (supplyData) =>
        set((state) => ({
          supplies: [...(state.supplies ?? []), { ...supplyData, id: generateId(), updatedAt: new Date().toISOString() }],
        })),

      updateSupply: (supplyId, updates) =>
        set((state) => ({
          supplies: (state.supplies ?? []).map((x) =>
            x.id === supplyId ? { ...x, ...updates, updatedAt: new Date().toISOString() } : x),
        })),

      deleteSupply: (supplyId) =>
        set((state) => ({ supplies: (state.supplies ?? []).filter((x) => x.id !== supplyId) })),

      restockSupply: (supplyId, amount) =>
        set((state) => ({
          supplies: (state.supplies ?? []).map((x) =>
            x.id === supplyId && amount > 0
              ? { ...x, quantity: x.quantity + amount, updatedAt: new Date().toISOString() }
              : x),
        })),
    }),
    {
      name: 'petcare-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        pets: state.pets,
        insurancePolicies: state.insurancePolicies,
        savedVetClinics: state.savedVetClinics,
        supplies: state.supplies,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
