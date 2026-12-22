import { syncHousehold } from '../../services/HouseholdSync';
import * as Cloud from '../../services/CloudSyncService';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../../services/CloudSyncService', () => ({
  pullHouseholdRow: jest.fn(),
  pushHouseholdSnapshot: jest.fn(),
}));

const pull = Cloud.pullHouseholdRow as jest.Mock;
const push = Cloud.pushHouseholdSnapshot as jest.Mock;

const store: Record<string, string> = {};
beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(store)) delete store[k];
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) => store[k] ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => {
    store[k] = v;
  });
});

const snapshot = (petNames: string[]): Cloud.CloudHouseholdSnapshot => ({
  version: 1,
  updatedAt: '2026-12-22T10:00:00.000Z',
  householdName: 'Family',
  pets: petNames.map((name) => ({ id: name, name })) as unknown as Cloud.CloudHouseholdSnapshot['pets'],
  insurancePolicies: [],
  savedVetClinics: [],
  members: [],
  activityFeed: [],
});

it('creates the household when the cloud has none', async () => {
  pull.mockResolvedValueOnce(null);
  push.mockResolvedValueOnce('ok');
  const result = await syncHousehold('PET-X', snapshot(['max']), { push: true });
  expect(result.remoteFound).toBe(false);
  expect(push).toHaveBeenCalledWith('PET-X', expect.anything(), null);
});

it('merges with the remote and saves against its version', async () => {
  pull.mockResolvedValueOnce({ payload: snapshot(['luna']), updatedAt: 'v1' });
  push.mockResolvedValueOnce('ok');
  const { merged } = await syncHousehold('PET-X', snapshot(['max']), { push: true });
  expect(merged.pets.map((p) => p.id).sort()).toEqual(['luna', 'max']);
  expect(push).toHaveBeenCalledWith('PET-X', merged, 'v1');
});

it('pulls and merges again when someone saved in between', async () => {
  pull
    .mockResolvedValueOnce({ payload: snapshot(['luna']), updatedAt: 'v1' })
    .mockResolvedValueOnce({ payload: snapshot(['luna', 'bella']), updatedAt: 'v2' });
  push.mockResolvedValueOnce('conflict').mockResolvedValueOnce('ok');
  const { merged } = await syncHousehold('PET-X', snapshot(['max']), { push: true });
  expect(merged.pets.map((p) => p.id).sort()).toEqual(['bella', 'luna', 'max']);
  expect(push).toHaveBeenLastCalledWith('PET-X', merged, 'v2');
});

it('gives up after repeated conflicts', async () => {
  pull.mockResolvedValue({ payload: snapshot(['luna']), updatedAt: 'v1' });
  push.mockResolvedValue('conflict');
  await expect(syncHousehold('PET-X', snapshot(['max']), { push: true })).rejects.toThrow('SYNC_CONFLICT');
});

it('uses the last synced snapshot as the base, so local deletions stick', async () => {
  pull.mockResolvedValueOnce({ payload: snapshot(['max', 'luna']), updatedAt: 'v1' });
  push.mockResolvedValueOnce('ok');
  await syncHousehold('PET-X', snapshot(['max', 'luna']), { push: true });

  // Luna deleted on this device; the cloud still has her unchanged.
  pull.mockResolvedValueOnce({ payload: snapshot(['max', 'luna']), updatedAt: 'v2' });
  push.mockResolvedValueOnce('ok');
  const { merged } = await syncHousehold('PET-X', snapshot(['max']), { push: true });
  expect(merged.pets.map((p) => p.id)).toEqual(['max']);
});
