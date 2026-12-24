import { create } from 'zustand';
import { foodTargetFor, needsCatTargetMigration } from '../utils/foodTarget';
import { addMonths, differenceInCalendarMonths, isValid, parseISO } from 'date-fns';
import { persist, createJSONStorage } from 'zustand/middleware';
import { mapPetPictures } from '../utils/petPhotoRefs';
import { relinkPhotoUri } from '../services/PetPhotoService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Pet, HealthEvent, FoodLog, WaterLog, WeightLog, GroomingLog,
  Medication, ActivityLog, Expense, Photo,
  CareTask, Symptom, InsurancePolicy, SavedVetClinic, Supply,
} from '../types/PetCare';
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

  /** Removes the sample pet that older versions added on first launch, if the user never used it. */
  removeUntouchedDemoPet: () => void;
  /** Moves cats still on the old 300 g default to the calculated target. */
  migrateCatFoodTargets: () => void;
}

/** Id of the sample pet ("Max") that versions before this one added on first launch. */
export const DEMO_PET_ID = 'mock-1';

// Every record id the sample pet shipped with. A sample pet that holds only these was never used.
const DEMO_RECORD_IDS = new Set([
  'event-1', 'event-2', 'food-1', 'water-1', 'w-1', 'w-2', 'w-3', 'w-4', 'g-1', 'g-2',
  'med-1', 'dose-1', 'dose-2', 'act-1', 'act-2', 'act-3', 'exp-1', 'exp-2', 'exp-3', 'ct-1', 'ct-2', 'ct-3',
]);

/** True for the old sample pet when the user added nothing to it. Exported for tests. */
export function isUntouchedDemoPet(pet: Pet): boolean {
  if (pet.id !== DEMO_PET_ID) return false;
  const lists: Array<Array<{ id: string }>> = [
    pet.healthEvents, pet.foodLogs, pet.waterLogs, pet.weightLogs, pet.groomingLogs, pet.medications,
    pet.activityLogs, pet.expenses, pet.photos ?? [], pet.careTasks ?? [], pet.symptoms ?? [],
    ...(pet.medications ?? []).map((m) => m.logs),
  ];
  return lists.every((list) => (list ?? []).every((item) => DEMO_RECORD_IDS.has(item.id)));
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

      migrateCatFoodTargets: () => {
        const pets = get().pets;
        if (pets.some(needsCatTargetMigration)) {
          set({ pets: pets.map((p) => (needsCatTargetMigration(p) ? { ...p, foodTargetAuto: true, foodTargetGrams: foodTargetFor({ ...p, foodTargetAuto: true }) } : p)) });
        }
      },

      removeUntouchedDemoPet: () => {
        const pets = get().pets;
        if (pets.some(isUntouchedDemoPet)) set({ pets: pets.filter((p) => !isUntouchedDemoPet(p)) });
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

      // A deleted pet takes its insurance policies with it. Its supplies stay (the food is still in
      // the house) but no longer point at the pet or at its medicines.
      deletePet: (petId) =>
        set((state) => {
          const medIds = new Set((state.pets.find((p) => p.id === petId)?.medications ?? []).map((m) => m.id));
          return {
            pets: state.pets.filter((pet) => pet.id !== petId),
            insurancePolicies: (state.insurancePolicies ?? []).filter((pol) => pol.petId !== petId),
            supplies: (state.supplies ?? []).map((x) =>
              x.petId === petId || (x.medicationId && medIds.has(x.medicationId))
                ? { ...x, petId: x.petId === petId ? undefined : x.petId, medicationId: x.medicationId && medIds.has(x.medicationId) ? undefined : x.medicationId }
                : x
            ),
          };
        }),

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
      // Saved under the app's earlier name; kept so data on existing phones still loads.
      name: 'petcare-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        pets: state.pets,
        insurancePolicies: state.insurancePolicies,
        savedVetClinics: state.savedVetClinics,
        supplies: state.supplies,
      }),
      onRehydrateStorage: () => (state) => {
        // Point kept photos at the app's current folder (iOS can move it after an update).
        if (state?.pets?.length) {
          const relinked = state.pets.map((pet) => mapPetPictures(pet, (uri) => relinkPhotoUri(uri) ?? uri));
          if (relinked.some((pet, i) => JSON.stringify(pet) !== JSON.stringify(state.pets[i]))) {
            usePetStore.setState({ pets: relinked });
          }
        }
        state?.setHasHydrated(true);
      },
    }
  )
);
