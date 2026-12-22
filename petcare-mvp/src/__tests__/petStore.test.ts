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

  describe('loadMockDataIfEmpty', () => {
    it('loads mock data when pets list is empty', () => {
      act(() => {
        usePetStore.getState().loadMockDataIfEmpty();
      });
      expect(usePetStore.getState().pets.length).toBeGreaterThan(0);
    });

    it('does not overwrite existing pets', () => {
      const { addPet } = usePetStore.getState();
      act(() => {
        addPet({ ...BASE_PET, name: 'Existing' });
        usePetStore.getState().loadMockDataIfEmpty();
      });
      expect(usePetStore.getState().pets).toHaveLength(1);
      expect(usePetStore.getState().pets[0].name).toBe('Existing');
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

describe('demo data localization', () => {
  const { localizeDemoPet, DEMO_PET_ID } = require('../store/petStore');
  const { translations } = require('../i18n/translations');
  const trT = (k: string) => translations.tr[k];
  const base = {
    id: DEMO_PET_ID, name: 'Max', type: 'dog', breed: 'Lab', gender: 'male', weightKg: 30,
    foodTargetGrams: 300, waterTargetServings: 4, vet: { name: '', clinic: '', phone: '', notes: '' },
    healthEvents: [{ id: 'event-1', type: 'vaccine', title: 'Rabies Booster', date: '2026-01-01' },
      { id: 'event-2', type: 'vet_visit', title: 'My own title', date: '2026-01-01' }],
    careTasks: [{ id: 'ct-3', name: 'Dental', type: 'dental', frequencyDays: 7 }],
    foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [], activityLogs: [],
    expenses: [], photos: [], symptoms: [],
  };
  it('translates untouched sample labels and keeps edited ones', () => {
    const out = localizeDemoPet(base, trT);
    expect(out.healthEvents[0].title).toBe('Kuduz aşısı');
    expect(out.healthEvents[1].title).toBe('My own title');
    expect(out.careTasks[0].name).toBe('Diş Bakımı');
    // switching back to English uses the Turkish label as a known sample value
    const en = localizeDemoPet(out, (k: string) => translations.en[k]);
    expect(en.healthEvents[0].title).toBe('Rabies booster');
  });
  it('leaves other pets alone', () => {
    const other = { ...base, id: 'someone' };
    expect(localizeDemoPet(other, trT)).toBe(other);
  });
});
