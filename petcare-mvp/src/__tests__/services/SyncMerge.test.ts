import { mergeSnapshots } from '../../services/SyncMerge';

type Log = { id: string; date: string; amountGrams: number };
type Pet = { id: string; name: string; weightKg: number; foodLogs: Log[]; notes?: string };
type Snap = { householdName: string; pets: Pet[] };

const log = (id: string, day: number, amountGrams = 100): Log => ({
  id,
  date: `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`,
  amountGrams,
});
const pet = (over: Partial<Pet> = {}): Pet => ({ id: 'max', name: 'Max', weightKg: 32, foodLogs: [], ...over });
const snap = (pets: Pet[], householdName = 'Family'): Snap => ({ householdName, pets });

describe('mergeSnapshots', () => {
  it('keeps food logs added on both devices', () => {
    const base = snap([pet({ foodLogs: [log('a', 1)] })]);
    const local = snap([pet({ foodLogs: [log('a', 1), log('mine', 3)] })]);
    const remote = snap([pet({ foodLogs: [log('a', 1), log('theirs', 2)] })]);
    const merged = mergeSnapshots(base, local, remote);
    expect(merged.pets[0].foodLogs.map((l) => l.id)).toEqual(['a', 'theirs', 'mine']); // date order
  });

  it('keeps edits to different fields of the same pet', () => {
    const base = snap([pet()]);
    const local = snap([pet({ weightKg: 33 })]);
    const remote = snap([pet({ name: 'Maximus' })]);
    expect(mergeSnapshots(base, local, remote).pets[0]).toMatchObject({ name: 'Maximus', weightKg: 33 });
  });

  it('lets the local edit win when both changed the same field', () => {
    const base = snap([pet()]);
    expect(mergeSnapshots(base, snap([pet({ weightKg: 33 })]), snap([pet({ weightKg: 31 })])).pets[0].weightKg).toBe(33);
  });

  it('keeps a pet added on another device', () => {
    const base = snap([pet()]);
    const remote = snap([pet(), pet({ id: 'luna', name: 'Luna' })]);
    expect(mergeSnapshots(base, snap([pet()]), remote).pets.map((p) => p.id)).toEqual(['max', 'luna']);
  });

  it('applies a deletion made on one side when the other side left the record alone', () => {
    const base = snap([pet(), pet({ id: 'luna', name: 'Luna' })]);
    const local = snap([pet()]); // deleted Luna here
    const remote = snap([pet(), pet({ id: 'luna', name: 'Luna' })]);
    expect(mergeSnapshots(base, local, remote).pets.map((p) => p.id)).toEqual(['max']);
  });

  it('keeps a record deleted on one side if the other side edited it', () => {
    const base = snap([pet(), pet({ id: 'luna', name: 'Luna' })]);
    const local = snap([pet()]);
    const remote = snap([pet(), pet({ id: 'luna', name: 'Luna', weightKg: 4 })]);
    expect(mergeSnapshots(base, local, remote).pets.map((p) => p.id)).toEqual(['max', 'luna']);
  });

  it('removes a log deleted remotely', () => {
    const base = snap([pet({ foodLogs: [log('a', 1), log('b', 2)] })]);
    const local = snap([pet({ foodLogs: [log('a', 1), log('b', 2)] })]);
    const remote = snap([pet({ foodLogs: [log('a', 1)] })]);
    expect(mergeSnapshots(base, local, remote).pets[0].foodLogs.map((l) => l.id)).toEqual(['a']);
  });

  it('without a base, keeps records from both sides and prefers remote on conflicts', () => {
    const local = snap([pet({ weightKg: 33 }), pet({ id: 'mine', name: 'Mine' })], 'Mine');
    const remote = snap([pet({ weightKg: 31, notes: 'from family' })], 'Family');
    const merged = mergeSnapshots(null, local, remote);
    expect(merged.householdName).toBe('Family');
    expect(merged.pets.map((p) => p.id)).toEqual(['max', 'mine']);
    expect(merged.pets[0]).toMatchObject({ weightKg: 31, notes: 'from family' });
  });

  it('takes remote changes when nothing changed locally', () => {
    const base = snap([pet()]);
    const remote = snap([pet({ weightKg: 30 })], 'Renamed');
    expect(mergeSnapshots(base, snap([pet()]), remote)).toEqual(remote);
  });

  it('keeps descending order for newest-first lists', () => {
    type Act = { id: string; timestamp: string };
    const a = (id: string, h: number): Act => ({ id, timestamp: `2026-12-22T${String(h).padStart(2, '0')}:00:00Z` });
    const base = { feed: [a('1', 8)] };
    const local = { feed: [a('3', 10), a('1', 8)] };
    const remote = { feed: [a('2', 9), a('1', 8)] };
    expect(mergeSnapshots(base, local, remote).feed.map((x) => x.id)).toEqual(['3', '2', '1']);
  });
});
