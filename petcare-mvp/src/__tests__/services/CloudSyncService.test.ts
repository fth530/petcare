import {
  generateInviteCode,
  isCloudSyncConfigured,
  pushHouseholdSnapshot,
  pullHouseholdSnapshot,
} from '../../services/CloudSyncService';

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
});

describe('CloudSyncService', () => {
  it('generates valid PET-XXXXXX invite codes', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^PET-[A-Z0-9]{6}$/);
  });

  it('rejects non-HTTPS Supabase URLs', () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://insecure.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    expect(isCloudSyncConfigured()).toBe(false);
  });

  it('pushes and pulls household snapshots over HTTPS', async () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    expect(isCloudSyncConfigured()).toBe(true);

    const snapshot = {
      version: 1 as const,
      updatedAt: '2026-12-09T12:00:00.000Z',
      householdName: 'Test Family',
      pets: [],
      insurancePolicies: [],
      savedVetClinics: [],
      members: [],
      activityFeed: [],
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ payload: snapshot }],
      }) as unknown as typeof fetch;

    const pushed = await pushHouseholdSnapshot('PET-ABC123', snapshot);
    expect(pushed).toBe(true);

    const pulled = await pullHouseholdSnapshot('PET-ABC123');
    expect(pulled?.householdName).toBe('Test Family');
  });
});
