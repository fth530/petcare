import { act } from 'react';
import { usePetStore } from '../store/petStore';

const DEFAULT_VET = { name: '', clinic: '', phone: '', notes: '' };
const BASE_PET = {
  type: 'dog' as const,
  breed: '',
  dateOfBirth: '',
  gender: 'male' as const,
  weightKg: 0,
  foodTargetGrams: 300,
  waterTargetServings: 4,
  vet: DEFAULT_VET,
};

// Reset store between tests
beforeEach(() => {
  usePetStore.setState({
    pets: [],
    insurancePolicies: [],
    savedVetClinics: [],
    hasHydrated: true,
    isLoading: false,
  });
});

describe('petStore', () => {
  describe('addPet', () => {
    it('adds a pet with generated id and empty logs', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Buddy' });
      });
      const pets = usePetStore.getState().pets;
      expect(pets).toHaveLength(1);
      expect(pets[0].name).toBe('Buddy');
      expect(pets[0].id).toBeTruthy();
      expect(pets[0].healthEvents).toEqual([]);
      expect(pets[0].foodLogs).toEqual([]);
      expect(pets[0].waterLogs).toEqual([]);
      expect(pets[0].medications).toEqual([]);
      expect(pets[0].activityLogs).toEqual([]);
    });

    it('generates unique ids for each pet', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Pet1' });
        addPet({ ...BASE_PET, name: 'Pet2' });
      });
      const pets = usePetStore.getState().pets;
      expect(pets[0].id).not.toBe(pets[1].id);
    });
  });

  describe('updatePet', () => {
    it('updates only the matching pet', () => {
      const { addPet } = usePetStore.getState();
      const base = { ...BASE_PET, type: 'cat' as const, gender: 'female' as const, weightKg: 4 };
      act(() => {
        addPet({ ...base, name: 'Whiskers' });
        addPet({ ...base, name: 'Luna' });
      });
      const [pet1] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().updatePet(pet1.id, { name: 'Mittens' });
      });
      const pets = usePetStore.getState().pets;
      expect(pets.find((p) => p.id === pet1.id)?.name).toBe('Mittens');
      expect(pets.find((p) => p.name === 'Luna')).toBeTruthy();
    });
  });

  describe('deletePet', () => {
    it('removes the correct pet', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Rex' });
        addPet({ ...BASE_PET, name: 'Max' });
      });
      const [pet1] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().deletePet(pet1.id);
      });
      const pets = usePetStore.getState().pets;
      expect(pets).toHaveLength(1);
      expect(pets[0].name).toBe('Max');
    });
  });

  describe('addHealthEvent', () => {
    it('adds event to correct pet', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Dog' });
      });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addHealthEvent(pet.id, {
          type: 'vaccine',
          title: 'Rabies',
          date: new Date().toISOString(),
        });
      });
      const updatedPet = usePetStore.getState().pets.find((p) => p.id === pet.id)!;
      expect(updatedPet.healthEvents).toHaveLength(1);
      expect(updatedPet.healthEvents[0].title).toBe('Rabies');
      expect(updatedPet.healthEvents[0].id).toBeTruthy();
    });
  });

  describe('updateHealthEvent', () => {
    it('updates the correct event', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Cat', type: 'cat', gender: 'female' });
      });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addHealthEvent(pet.id, { type: 'vaccine', title: 'Old Title', date: new Date().toISOString() });
      });
      const event = usePetStore.getState().pets.find((p) => p.id === pet.id)!.healthEvents[0];
      act(() => {
        usePetStore.getState().updateHealthEvent(pet.id, event.id, { title: 'New Title' });
      });
      const updated = usePetStore.getState().pets.find((p) => p.id === pet.id)!.healthEvents[0];
      expect(updated.title).toBe('New Title');
    });
  });

  describe('deleteHealthEvent', () => {
    it('removes event from correct pet', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Dog' });
      });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addHealthEvent(pet.id, { type: 'vaccine', title: 'Jab', date: new Date().toISOString() });
      });
      const event = usePetStore.getState().pets.find((p) => p.id === pet.id)!.healthEvents[0];
      act(() => {
        usePetStore.getState().deleteHealthEvent(pet.id, event.id);
      });
      expect(usePetStore.getState().pets.find((p) => p.id === pet.id)!.healthEvents).toHaveLength(0);
    });
  });

  describe('addFoodLog', () => {
    it('appends food log with generated id', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Dog' });
      });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addFoodLog(pet.id, { date: new Date().toISOString(), amountGrams: 150 });
      });
      const logs = usePetStore.getState().pets.find((p) => p.id === pet.id)!.foodLogs;
      expect(logs).toHaveLength(1);
      expect(logs[0].amountGrams).toBe(150);
      expect(logs[0].id).toBeTruthy();
    });
  });

  describe('addWaterLog', () => {
    it('appends water log with generated id', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Dog' });
      });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addWaterLog(pet.id, { date: new Date().toISOString(), servings: 2 });
      });
      const logs = usePetStore.getState().pets.find((p) => p.id === pet.id)!.waterLogs;
      expect(logs).toHaveLength(1);
      expect(logs[0].servings).toBe(2);
    });
  });

  describe('medications', () => {
    it('adds and logs dose for a medication', () => {
      const { addPet } = usePetStore.getState();
      act(() => { addPet({ ...BASE_PET, name: 'Dog' }); });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addMedication(pet.id, {
          name: 'Heartgard', dosage: '1 chewable', frequency: 'monthly',
          startDate: new Date().toISOString(),
        });
      });
      const meds = usePetStore.getState().pets.find((p) => p.id === pet.id)!.medications;
      expect(meds).toHaveLength(1);
      act(() => { usePetStore.getState().logMedicationDose(pet.id, meds[0].id); });
      const updated = usePetStore.getState().pets.find((p) => p.id === pet.id)!.medications[0];
      expect(updated.logs).toHaveLength(1);
    });
  });

  describe('activityLogs', () => {
    it('adds and deletes activity logs', () => {
      const { addPet } = usePetStore.getState();
      act(() => { addPet({ ...BASE_PET, name: 'Dog' }); });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addActivityLog(pet.id, {
          date: new Date().toISOString(), type: 'walk', durationMinutes: 30,
        });
      });
      const logs = usePetStore.getState().pets.find((p) => p.id === pet.id)!.activityLogs;
      expect(logs).toHaveLength(1);
      act(() => { usePetStore.getState().deleteActivityLog(pet.id, logs[0].id); });
      expect(usePetStore.getState().pets.find((p) => p.id === pet.id)!.activityLogs).toHaveLength(0);
    });
  });

  describe('no sample data', () => {
    it('starts empty and never adds a sample pet', () => {
      expect(usePetStore.getState().pets).toHaveLength(0);
      act(() => { usePetStore.getState().removeUntouchedDemoPet(); });
      expect(usePetStore.getState().pets).toHaveLength(0);
    });
  });

  describe('weightLogs sync', () => {
    it('updates pet weightKg when a newer weight log is added', () => {
      act(() => {
        usePetStore.getState().addPet({ ...BASE_PET, name: 'Max', weightKg: 30 });
      });
      const [pet] = usePetStore.getState().pets;
      act(() => {
        usePetStore.getState().addWeightLog(pet.id, { date: new Date().toISOString(), weightKg: 32.5 });
      });
      const updated = usePetStore.getState().pets.find((p) => p.id === pet.id)!;
      expect(updated.weightLogs).toHaveLength(1);
      expect(updated.weightKg).toBe(32.5);
    });
  });

  describe('insurancePolicies', () => {
    it('supports add, update, and delete insurance policy', () => {
      act(() => {
        usePetStore.getState().addInsurancePolicy({
          provider: 'Healthy Paws',
          policyNumber: 'HP-123',
          monthlyPremium: 45,
          startDate: '2026-01-01T00:00:00.000Z',
        });
      });
      const [pol] = usePetStore.getState().insurancePolicies;
      expect(pol.provider).toBe('Healthy Paws');

      act(() => {
        usePetStore.getState().updateInsurancePolicy(pol.id, { monthlyPremium: 50 });
      });
      expect(usePetStore.getState().insurancePolicies[0].monthlyPremium).toBe(50);

      act(() => {
        usePetStore.getState().deleteInsurancePolicy(pol.id);
      });
      expect(usePetStore.getState().insurancePolicies).toHaveLength(0);
    });
  });

  describe('savedVetClinics', () => {
    it('supports add, update, and delete vet clinic', () => {
      act(() => {
        usePetStore.getState().addVetClinic({
          name: 'City Animal Hospital',
          address: '123 Main St',
          phone: '+1 555 0100',
          isEmergency24h: true,
        });
      });
      const [clinic] = usePetStore.getState().savedVetClinics;
      expect(clinic.name).toBe('City Animal Hospital');

      act(() => {
        usePetStore.getState().updateVetClinic(clinic.id, { name: 'Downtown Vet' });
      });
      expect(usePetStore.getState().savedVetClinics[0].name).toBe('Downtown Vet');

      act(() => {
        usePetStore.getState().deleteVetClinic(clinic.id);
      });
      expect(usePetStore.getState().savedVetClinics).toHaveLength(0);
    });
  });

  describe('importPets', () => {
    it('replaces pets list with imported pets', () => {
      act(() => {
        usePetStore.getState().importPets([
          {
            ...BASE_PET,
            id: 'imp-1',
            name: 'ImportedPet',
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
        ]);
      });
      expect(usePetStore.getState().pets).toHaveLength(1);
      expect(usePetStore.getState().pets[0].name).toBe('ImportedPet');
    });
  });
});

describe('old sample pet clean-up', () => {
  const { isUntouchedDemoPet, DEMO_PET_ID } = require('../store/petStore');
  const VET = { name: '', clinic: '', phone: '', notes: '' };
  const demo = () => ({
    id: DEMO_PET_ID, name: 'Max', type: 'dog', breed: 'Golden Retriever', gender: 'male', weightKg: 32,
    foodTargetGrams: 320, waterTargetServings: 4, vet: VET,
    healthEvents: [{ id: 'event-1', type: 'vaccine', title: 'Rabies Booster', date: '2026-01-01' }],
    foodLogs: [{ id: 'food-1', date: '2026-01-01', amountGrams: 150 }], waterLogs: [], weightLogs: [{ id: 'w-1', date: '2026-01-01', weightKg: 30 }],
    groomingLogs: [], medications: [{ id: 'med-1', name: 'Heartgard Plus', dosage: '1', frequency: 'monthly', startDate: '2026-01-01', logs: [{ id: 'dose-1', date: '2026-01-01' }] }],
    activityLogs: [], expenses: [], photos: [], careTasks: [{ id: 'ct-1', name: 'Bath', type: 'bath', frequencyDays: 14 }], symptoms: [],
  });

  it('removes the sample pet when nothing was added to it', () => {
    expect(isUntouchedDemoPet(demo())).toBe(true);
    usePetStore.setState({ pets: [demo(), { ...demo(), id: 'real', name: 'Pamuk' }] as any });
    usePetStore.getState().removeUntouchedDemoPet();
    expect(usePetStore.getState().pets.map((p) => p.name)).toEqual(['Pamuk']);
  });

  it('keeps the sample pet once the user logged something for it', () => {
    const used = demo();
    used.foodLogs.push({ id: 'user-log', date: '2026-02-01', amountGrams: 100 });
    expect(isUntouchedDemoPet(used)).toBe(false);
    const dosed = demo();
    dosed.medications[0].logs.push({ id: 'new-dose', date: '2026-02-01' });
    expect(isUntouchedDemoPet(dosed)).toBe(false);
    expect(isUntouchedDemoPet({ ...demo(), id: 'other' })).toBe(false);
  });
});

describe('deleting a pet', () => {
  it('removes its insurance policies and unlinks its supplies', () => {
    act(() => {
      usePetStore.setState({ supplies: [] } as any);
      usePetStore.getState().addPet({ ...BASE_PET, name: 'Zeytin' });
      usePetStore.getState().addPet({ ...BASE_PET, name: 'Pamuk' });
    });
    const [zeytin, pamuk] = usePetStore.getState().pets;
    act(() => {
      usePetStore.getState().addMedication(pamuk.id, { name: 'Pill', dosage: '1', frequency: 'daily', startDate: '2026-12-01T00:00:00.000Z' } as any);
    });
    const medId = usePetStore.getState().pets[1].medications[0].id;
    act(() => {
      usePetStore.getState().addInsurancePolicy({ provider: 'A', policyNumber: '1', monthlyPremium: 10, startDate: '2026-01-01', petId: pamuk.id } as any);
      usePetStore.getState().addInsurancePolicy({ provider: 'B', policyNumber: '2', monthlyPremium: 10, startDate: '2026-01-01', petId: zeytin.id } as any);
      usePetStore.getState().addSupply({ name: 'Cat food', kind: 'food', unit: 'g', quantity: 1000, warnDays: 5, petId: pamuk.id } as any);
      usePetStore.getState().addSupply({ name: 'Pills', kind: 'medicine', unit: 'pcs', quantity: 10, warnDays: 5, medicationId: medId } as any);
    });
    act(() => usePetStore.getState().deletePet(pamuk.id));
    const s = usePetStore.getState();
    expect(s.pets.map((p) => p.name)).toEqual(['Zeytin']);
    expect(s.insurancePolicies.map((p) => p.provider)).toEqual(['B']);
    expect(s.supplies).toHaveLength(2);
    expect(s.supplies.every((x) => !x.petId && !x.medicationId)).toBe(true);
  });
});
