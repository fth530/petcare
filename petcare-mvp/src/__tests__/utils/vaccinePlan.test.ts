import { buildVaccinePlan, VACCINE_TEMPLATES, templateForPet, CATCH_UP_DAYS } from '../../constants/vaccineTemplates';
import { usePetStore } from '../../store/petStore';
import { planVaccineReminders } from '../../services/NotificationService';
import { Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 10);
const VET = { name: '', clinic: '', phone: '', notes: '' };
const pet = (over: Partial<Pet>): Pet => ({
  id: 'p', name: 'Max', type: 'dog', breed: '', gender: 'male', weightKg: 5, foodTargetGrams: 200, waterTargetServings: 3, vet: VET,
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [], activityLogs: [],
  expenses: [], photos: [], careTasks: [], symptoms: [], ...over,
});
const dog = VACCINE_TEMPLATES.find((t) => t.id === 'dog-core')!;
const cat = VACCINE_TEMPLATES.find((t) => t.id === 'cat-core')!;

describe('buildVaccinePlan', () => {
  it('gives a 9-week-old puppy the rest of the core series, rabies and its booster', () => {
    const dob = new Date(2026, 9, 20); // ~9 weeks before NOW
    const firstDose = { id: 'd1', type: 'vaccine' as const, title: 'DHPP', date: new Date(2026, 11, 15).toISOString() };
    const plan = buildVaccinePlan(pet({ dateOfBirth: dob.toISOString(), healthEvents: [firstDose] }), dog, { includeOptional: false }, NOW);
    const ids = plan.map((d) => d.planId);
    expect(ids).toEqual(expect.arrayContaining(['dog-core-dhpp-2', 'dog-core-dhpp-3', 'dog-core-dhpp-4', 'dog-core-rabies-1', 'dog-core-rabies-booster']));
    expect(ids).not.toContain('dog-core-dhpp-1'); // 8 weeks has passed
    expect(ids.some((id) => id.includes('lepto'))).toBe(false);
    // last dose of each series carries the repeat
    expect(plan.find((d) => d.planId === 'dog-core-dhpp-4')!.repeatMonths).toBe(36);
    expect(plan.find((d) => d.planId === 'dog-core-rabies-booster')!.repeatMonths).toBe(12);
    expect(plan.find((d) => d.planId === 'dog-core-dhpp-2')!.repeatMonths).toBeUndefined();
    // sorted by date
    expect([...plan].sort((a, b) => a.date.localeCompare(b.date))).toEqual(plan);
  });

  it('gives an adult or a pet with no birth date one catch-up dose per series', () => {
    const plan = buildVaccinePlan(pet({ dateOfBirth: undefined }), dog, { includeOptional: true }, NOW);
    expect(plan.map((d) => d.kind)).toEqual(['catchup', 'catchup', 'catchup', 'catchup']);
    const days = (new Date(plan[0].date).getTime() - new Date(2026, 11, 22).getTime()) / 86400000;
    expect(Math.round(days)).toBe(CATCH_UP_DAYS);
  });

  it('includes FeLV for kittens only when optional vaccines are on', () => {
    const kitten = pet({ type: 'cat', dateOfBirth: new Date(2026, 10, 1).toISOString() });
    expect(templateForPet(kitten)!.id).toBe('cat-core');
    expect(buildVaccinePlan(kitten, cat, { includeOptional: false }, NOW).some((d) => d.seriesId === 'felv')).toBe(false);
    expect(buildVaccinePlan(kitten, cat, { includeOptional: true }, NOW).some((d) => d.seriesId === 'felv')).toBe(true);
  });

  it('has no template for "other" pets', () => {
    expect(templateForPet(pet({ type: 'other' }))).toBeNull();
  });
});

describe('vaccine plan store actions', () => {
  beforeEach(() => {
    usePetStore.setState({ pets: [pet({ id: 'p1' })] });
  });
  const events = () => usePetStore.getState().pets[0].healthEvents;

  it('adds planned doses once, marks done with a planned repeat, and not-needed can be undone', () => {
    const s = usePetStore.getState();
    const dose = { title: 'Rabies · Booster', seriesTitle: 'Rabies', date: new Date(2027, 0, 5).toISOString(), planId: 'dog-core-rabies-booster', repeatMonths: 12 };
    s.addPlannedVaccines('p1', [dose]);
    s.addPlannedVaccines('p1', [dose]);
    expect(events()).toHaveLength(1);
    expect(events()[0]).toMatchObject({ status: 'planned', nextDueDate: dose.date });

    usePetStore.getState().markVaccineDone('p1', events()[0].id, NOW);
    expect(events()).toHaveLength(2);
    expect(events()[0]).toMatchObject({ status: 'done', nextDueDate: undefined, date: NOW.toISOString() });
    expect(events()[1]).toMatchObject({ status: 'planned', title: 'Rabies', repeatMonths: 12 });
    expect(new Date(events()[1].date).getFullYear()).toBe(2027);

    usePetStore.getState().markVaccineNotNeeded('p1', events()[1].id);
    expect(events()[1]).toMatchObject({ status: 'not_needed', nextDueDate: undefined });
    usePetStore.getState().restoreVaccine('p1', events()[1].id);
    expect(events()[1]).toMatchObject({ status: 'planned', nextDueDate: events()[1].date });
  });

  it('records a new dose for an old-style vaccine and keeps its interval', () => {
    usePetStore.getState().addHealthEvent('p1', { type: 'vaccine', title: 'Rabies', date: new Date(2025, 11, 1).toISOString(), nextDueDate: new Date(2026, 11, 1).toISOString() });
    usePetStore.getState().markVaccineDone('p1', events()[0].id, NOW);
    expect(events()[0].nextDueDate).toBeUndefined();
    expect(events()[1]).toMatchObject({ status: 'done', title: 'Rabies', date: NOW.toISOString() });
    expect(new Date(events()[1].nextDueDate!).getMonth()).toBe(11);
    expect(new Date(events()[1].nextDueDate!).getFullYear()).toBe(2027);
  });

  it('does not schedule reminders for doses marked not needed', () => {
    const due = new Date(NOW.getTime() + 20 * 86400000).toISOString();
    usePetStore.getState().addPlannedVaccines('p1', [{ title: 'Lepto', seriesTitle: 'Lepto', date: due, planId: 'x', repeatMonths: 12 }]);
    expect(planVaccineReminders(usePetStore.getState().pets, NOW)).toHaveLength(2);
    usePetStore.getState().markVaccineNotNeeded('p1', events()[0].id);
    expect(planVaccineReminders(usePetStore.getState().pets, NOW)).toHaveLength(0);
  });
});

describe('young pet with missed first doses', () => {
  it('starts with a catch-up dose and keeps two weeks before the next one when nothing is on record', () => {
    const dob = new Date(2026, 9, 13); // 10 weeks old: the 8-week dose has passed
    const plan = buildVaccinePlan(pet({ type: 'cat', dateOfBirth: dob.toISOString() }), cat, { includeOptional: false }, NOW);
    const fvrcp = plan.filter((d) => d.seriesId === plan.find((p) => p.kind === 'catchup')!.seriesId);
    expect(fvrcp[0].kind).toBe('catchup');
    const catchUp = new Date(fvrcp[0].date).getTime();
    expect(Math.round((catchUp - new Date(2026, 11, 22).getTime()) / 86400000)).toBe(CATCH_UP_DAYS);
    for (const next of fvrcp.slice(1)) {
      expect((new Date(next.date).getTime() - catchUp) / 86400000).toBeGreaterThanOrEqual(14);
    }
    // rabies starts later (12+ weeks), so it keeps its normal first dose
    expect(plan.some((d) => d.planId === 'cat-core-rabies-1')).toBe(true);
  });
});

describe('existing records', () => {
  it('skips the catch-up for a vaccine already on record and still covered', () => {
    const adult = pet({ healthEvents: [
      { id: 'r', type: 'vaccine', title: 'Kuduz aşısı', date: new Date(2026, 10, 22).toISOString(), nextDueDate: new Date(2027, 10, 22).toISOString() },
      { id: 'd', type: 'vaccine', title: 'DHPP booster', date: new Date(2022, 0, 1).toISOString() },
    ] });
    const plan = buildVaccinePlan(adult, dog, { includeOptional: false }, NOW);
    expect(plan.map((d) => d.seriesId)).toEqual(['dhpp']); // rabies covered; DHPP from 2022 is past 36 months
  });
});

describe('Today card vaccine rows', () => {
  it('folds several vaccines for one pet into one row', () => {
    const { groupVaccines } = require('../../components/TodayCard');
    const rows = groupVaccines([
      { id: 'f', petId: 'p', petName: 'Max', kind: 'food', done: false },
      { id: 'v1', petId: 'p', petName: 'Max', kind: 'vaccine', done: false, daysUntil: 7, refId: 'a' },
      { id: 'v2', petId: 'p', petName: 'Max', kind: 'vaccine', done: false, daysUntil: -2, refId: 'b' },
    ]);
    expect(rows.map((r: any) => r.kind)).toEqual(['food', 'vaccine']);
    expect(rows[1]).toMatchObject({ count: 2, daysUntil: -2 });
  });
});
