import { planBirthdayReminders, planMedicationReminders, planVaccineReminders } from '../../services/NotificationService';
import { Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 10, 0, 0);
const pet = (over: Partial<Pet>): Pet => ({
  id: 'p', name: 'Zeytin', type: 'dog', breed: '', gender: 'female', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4,
  vet: { name: '', clinic: '', phone: '', notes: '' }, healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [],
  groomingLogs: [], medications: [], activityLogs: [], expenses: [], photos: [], careTasks: [], symptoms: [], ...over,
});

describe('reminder texts follow the app language', () => {
  it('writes vaccine reminders in Turkish', () => {
    const p = pet({ healthEvents: [{ id: 'v', type: 'vaccine', title: 'Kuduz', date: NOW.toISOString(), nextDueDate: new Date(2027, 0, 10).toISOString() }] });
    const [pre, due] = planVaccineReminders([p], NOW, 'tr');
    expect(pre.title).toBe('🐾 Zeytin: aşı yaklaşıyor');
    expect(pre.body).toBe('Kuduz 3 gün sonra');
    expect(due.body).toBe('Kuduz bugün');
  });

  it('writes medication reminders in Turkish and keeps English as the default', () => {
    const med = { id: 'm', name: 'Apoquel', dosage: '1 tablet', frequency: 'daily' as const, startDate: NOW.toISOString(), reminderTimes: ['20:00'], logs: [] };
    expect(planMedicationReminders([pet({ medications: [med] })], NOW, 'tr')[0].body).toBe('Apoquel zamanı: 1 tablet');
    expect(planMedicationReminders([pet({ medications: [med] })], NOW)[0].body).toBe('Time to give 1 tablet of Apoquel');
  });
});

describe('birthday reminders', () => {
  it('arrive in the morning on the birthday, not at midnight', () => {
    const [item] = planBirthdayReminders([pet({ dateOfBirth: new Date(2022, 2, 1).toISOString() })], NOW, 'tr');
    expect(item.date).toEqual(new Date(2027, 2, 1, 9, 0, 0));
    expect(item.title).toBe('🎂 İyi ki doğdun Zeytin!');
  });

  it('still reminds later today when the birthday is today and the morning has not come', () => {
    const early = new Date(2026, 11, 22, 7, 0, 0);
    const [item] = planBirthdayReminders([pet({ dateOfBirth: new Date(2020, 11, 22).toISOString() })], early);
    expect(item.date).toEqual(new Date(2026, 11, 22, 9, 0, 0));
  });

  it('skips pets without a valid birth date', () => {
    expect(planBirthdayReminders([pet({}), pet({ dateOfBirth: 'not a date' })], NOW)).toHaveLength(0);
  });
});
