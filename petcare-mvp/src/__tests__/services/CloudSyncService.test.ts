import { clearSupabaseSession } from '../../services/SupabaseClient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  generateInviteCode,
  INVITE_CODE_LENGTH,
  isCloudSyncConfigured,
  pushHouseholdSnapshot,
  pullHouseholdSnapshot,
} from '../../services/CloudSyncService';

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

const authOk = {
  ok: true,
  json: async () => ({ access_token: 'user-token', refresh_token: 'refresh', expires_in: 3600 }),
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await clearSupabaseSession();
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
});

describe('CloudSyncService', () => {
  it('generates long, unguessable invite codes', () => {
    const code = generateInviteCode();
    expect(code).toMatch(new RegExp(`^PET-[A-HJ-NP-Z2-9]{${INVITE_CODE_LENGTH}}$`));
    expect(generateInviteCode()).not.toBe(code);
  });

  it('rejects non-HTTPS Supabase URLs', () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://insecure.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    expect(isCloudSyncConfigured()).toBe(false);
  });

  it('signs in anonymously and pushes through save_household with the user token', async () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(authOk)
      .mockResolvedValueOnce({ ok: true, json: async () => 'ok' });
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(pushHouseholdSnapshot('pet-abc123', snapshot)).resolves.toBe('ok');

    expect(fetchMock.mock.calls[0][0]).toBe('https://demo.supabase.co/auth/v1/signup');
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://demo.supabase.co/rest/v1/rpc/save_household');
    expect(init.headers.Authorization).toBe('Bearer user-token');
    expect(JSON.parse(init.body).p_code).toBe('PET-ABC123');
  });

  it('refuses to overwrite a household the user has not joined', async () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(authOk)
      .mockResolvedValueOnce({ ok: true, json: async () => 'forbidden' }) as unknown as typeof fetch;

    await expect(pushHouseholdSnapshot('PET-ABC123', snapshot)).rejects.toThrow('NOT_A_MEMBER');
  });

  it('joins before pulling and reuses the stored session', async () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(authOk)
      .mockResolvedValueOnce({ ok: true, json: async () => true })
      .mockResolvedValueOnce({ ok: true, json: async () => [{ payload: snapshot }] });
    global.fetch = fetchMock as unknown as typeof fetch;

    const pulled = await pullHouseholdSnapshot('PET-ABC123');
    expect(pulled?.householdName).toBe('Test Family');
    expect(fetchMock.mock.calls[1][0]).toBe('https://demo.supabase.co/rest/v1/rpc/join_household');
    expect(fetchMock).toHaveBeenCalledTimes(3); // one sign-in, then join + read with the same token
  });

  it('returns null when no household has the code', async () => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(authOk)
      .mockResolvedValueOnce({ ok: true, json: async () => false }) as unknown as typeof fetch;
    await expect(pullHouseholdSnapshot('PET-NOPE000000')).resolves.toBeNull();
  });
});
