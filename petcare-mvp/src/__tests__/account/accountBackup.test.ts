jest.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map<string, string>();
  return {
    setItem: jest.fn(async (k: string, v: string) => { data.set(k, v); }),
    getItem: jest.fn(async (k: string) => data.get(k) ?? null),
    removeItem: jest.fn(async (k: string) => { data.delete(k); }),
    clear: jest.fn(async () => { data.clear(); }),
    getAllKeys: jest.fn(async () => [...data.keys()]),
    multiGet: jest.fn(async (ks: string[]) => ks.map((k) => [k, data.get(k) ?? null])),
    multiSet: jest.fn(async (pairs: [string, string][]) => { pairs.forEach(([k, v]) => data.set(k, v)); }),
    multiRemove: jest.fn(async (ks: string[]) => { ks.forEach((k) => data.delete(k)); }),
  };
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearSupabaseSession, signInWithIdToken, currentAccount } from '../../services/SupabaseClient';
import { syncAccountBackup, buildAccountSnapshot, AccountSnapshot, pruneAccountPhotos } from '../../services/AccountBackup';
import { relinkPhotoUri, photoFileName } from '../../services/PetPhotoService';
import { usePetStore } from '../../store/petStore';
import { Pet } from '../../types/PetCare';

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const token = (claims: Record<string, unknown>) => `${b64({ alg: 'HS256' })}.${b64({ role: 'authenticated', ...claims })}.sig`;
const USER = '11111111-1111-4111-8111-111111111111';

const pet = (id: string, name: string, extra: Partial<Pet> = {}): Pet => ({
  id, name, type: 'cat', breed: '', gender: 'female', weightKg: 4, foodTargetGrams: 60, waterTargetServings: 3,
  vet: { name: '', clinic: '', phone: '', notes: '' },
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [], groomingLogs: [], medications: [],
  activityLogs: [], expenses: [], photos: [], careTasks: [], symptoms: [], ...extra,
});

const snapshot = (pets: Pet[], updatedAt = '2026-12-20T10:00:00.000Z'): AccountSnapshot => ({
  version: 1, updatedAt, pets, insurancePolicies: [], savedVetClinics: [], supplies: [],
});

/** Signs this install in as a Google account by storing a session. */
async function signedIn() {
  await AsyncStorage.setItem('petcare-supabase-session', JSON.stringify({
    accessToken: token({ sub: USER, is_anonymous: false, email: 'batu@example.com', app_metadata: { providers: ['google'] } }),
    refreshToken: 'r', expiresAt: Math.floor(Date.now() / 1000) + 3600,
  }));
}

type Call = { url: string; method: string; body?: string };
/** A fake server: one account backup row, save_account_backup with the same rules as the SQL. */
function fakeServer(initial: { payload: AccountSnapshot; updatedAt: string } | null) {
  let row = initial;
  const calls: Call[] = [];
  global.fetch = jest.fn(async (url: string, init: { method?: string; body?: string } = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body });
    if (url.includes('/rest/v1/account_backups')) {
      return { ok: true, status: 200, json: async () => (row ? [{ payload: row.payload, updated_at: row.updatedAt }] : []) };
    }
    if (url.includes('/rpc/save_account_backup')) {
      const b = JSON.parse(init.body ?? '{}');
      const ok = row ? b.p_expected_updated_at === row.updatedAt : b.p_expected_updated_at === null;
      if (ok) row = { payload: b.p_payload, updatedAt: b.p_updated_at };
      return { ok: true, status: 200, json: async () => (ok ? 'ok' : 'conflict') };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  }) as unknown as typeof fetch;
  return { calls, row: () => row, setRow: (r: typeof row) => { row = r; } };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await clearSupabaseSession();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  usePetStore.setState({ pets: [], insurancePolicies: [], savedVetClinics: [], supplies: [] });
});

describe('account backup', () => {
  it('does nothing for an install that is not signed in', async () => {
    await AsyncStorage.setItem('petcare-supabase-session', JSON.stringify({
      accessToken: token({ sub: USER, is_anonymous: true }), refreshToken: 'r', expiresAt: Math.floor(Date.now() / 1000) + 3600,
    }));
    const server = fakeServer(null);
    expect(await syncAccountBackup()).toEqual({ status: 'notSignedIn' });
    expect(server.calls).toHaveLength(0);
  });

  it('saves the phone\'s records when the account has no backup yet', async () => {
    await signedIn();
    usePetStore.setState({ pets: [pet('p1', 'Zeytin')] });
    const server = fakeServer(null);
    expect((await syncAccountBackup()).status).toBe('saved');
    expect(server.row()?.payload.pets.map((p) => p.name)).toEqual(['Zeytin']);
  });

  it('brings the account\'s records onto a new, empty phone', async () => {
    await signedIn();
    fakeServer({ payload: snapshot([pet('p1', 'Zeytin'), pet('p2', 'Mia')]), updatedAt: '2026-12-20T10:00:00.000Z' });
    expect((await syncAccountBackup()).status).toBe('saved');
    expect(usePetStore.getState().pets.map((p) => p.name)).toEqual(['Zeytin', 'Mia']);
  });

  it('asks before touching either side when both have records, then keeps both', async () => {
    await signedIn();
    usePetStore.setState({ pets: [pet('local1', 'Cooper')] });
    const server = fakeServer({ payload: snapshot([pet('p1', 'Zeytin')]), updatedAt: '2026-12-20T10:00:00.000Z' });

    expect(await syncAccountBackup()).toEqual({ status: 'needsChoice', phonePets: ['Cooper'], accountPets: ['Zeytin'] });
    expect(usePetStore.getState().pets.map((p) => p.name)).toEqual(['Cooper']);
    expect(server.row()?.payload.pets.map((p) => p.name)).toEqual(['Zeytin']);

    expect((await syncAccountBackup('merge')).status).toBe('saved');
    expect(usePetStore.getState().pets.map((p) => p.name).sort()).toEqual(['Cooper', 'Zeytin']);
    expect(server.row()?.payload.pets.map((p) => p.name).sort()).toEqual(['Cooper', 'Zeytin']);
  });

  it('uses only the side the person picked', async () => {
    await signedIn();
    usePetStore.setState({ pets: [pet('local1', 'Cooper')] });
    const server = fakeServer({ payload: snapshot([pet('p1', 'Zeytin')]), updatedAt: '2026-12-20T10:00:00.000Z' });
    await syncAccountBackup('useAccount');
    expect(usePetStore.getState().pets.map((p) => p.name)).toEqual(['Zeytin']);

    await AsyncStorage.clear();
    await signedIn();
    usePetStore.setState({ pets: [pet('local1', 'Cooper')] });
    server.setRow({ payload: snapshot([pet('p1', 'Zeytin')]), updatedAt: '2026-12-21T10:00:00.000Z' });
    await syncAccountBackup('usePhone');
    expect(server.row()?.payload.pets.map((p) => p.name)).toEqual(['Cooper']);
  });

  it('keeps changes made on two phones once they share a backup', async () => {
    await signedIn();
    usePetStore.setState({ pets: [pet('p1', 'Zeytin')] });
    const server = fakeServer(null);
    await syncAccountBackup();

    // Another phone adds Mia to the account.
    const other = server.row()!;
    server.setRow({ payload: { ...other.payload, pets: [...other.payload.pets, pet('p2', 'Mia')] }, updatedAt: '2026-12-24T12:00:00.000Z' });
    // This phone changes Zeytin's weight meanwhile.
    usePetStore.setState({ pets: [{ ...usePetStore.getState().pets[0], weightKg: 4.4 }] });

    await syncAccountBackup();
    const names = usePetStore.getState().pets.map((p) => `${p.name}:${p.weightKg}`).sort();
    expect(names).toEqual(['Mia:4', 'Zeytin:4.4']);
    expect(server.row()?.payload.pets).toHaveLength(2);
  });

  it('saves kept photos by file name, so the same record reads the same on every phone', async () => {
    usePetStore.setState({ pets: [pet('p1', 'Zeytin', { avatarUri: 'file:///phoneA/Documents/pet-photos/p1-1.jpg', photos: [{ id: 'ph', date: '2026-01-01', uri: 'file:///phoneA/Documents/pet-photos/p1-2.jpg' }] })] });
    const snap = buildAccountSnapshot();
    expect(snap.pets[0].avatarUri).toBe('petvia-photo:p1-1.jpg');
    expect(snap.pets[0].photos[0].uri).toBe('petvia-photo:p1-2.jpg');
  });
});

describe('removing deleted photos from the cloud', () => {
  it('deletes backed-up photos no record points at, but leaves ones another phone just uploaded', async () => {
    await signedIn();
    usePetStore.setState({ pets: [pet('p1', 'Zeytin', { avatarUri: 'file:///mock-document-directory/pet-photos/keep.jpg' })] });
    const now = Date.parse('2026-12-24T12:00:00.000Z');
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    global.fetch = jest.fn(async (url: string, init: { method?: string; body?: string } = {}) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body });
      if (url.endsWith('/storage/v1/object/list/pet-photos')) {
        return { ok: true, status: 200, json: async () => [
          { name: 'keep.jpg', created_at: '2026-12-01T00:00:00.000Z' },
          { name: 'deleted-in-app.jpg', created_at: '2026-12-01T00:00:00.000Z' },
          { name: 'just-uploaded-elsewhere.jpg', created_at: '2026-12-24T11:50:00.000Z' },
        ] };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as unknown as typeof fetch;

    expect(await pruneAccountPhotos(now)).toBe(1);
    const del = calls.find((c) => c.method === 'DELETE');
    expect(del?.url).toBe('https://demo.supabase.co/storage/v1/object/pet-photos');
    expect(JSON.parse(del!.body!)).toEqual({ prefixes: [`${USER}/deleted-in-app.jpg`] });
  });

  it('does nothing for an install that is not signed in', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    expect(await pruneAccountPhotos()).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('photo paths', () => {
  it('points a kept photo at the app\'s current folder after iOS moved it', () => {
    expect(photoFileName('file:///old-container/Documents/pet-photos/p1-123.jpg')).toBe('p1-123.jpg');
    expect(relinkPhotoUri('file:///old-container/Documents/pet-photos/p1-123.jpg')).toBe('file:///mock-document-directory/pet-photos/p1-123.jpg');
    expect(relinkPhotoUri('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
    expect(relinkPhotoUri('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA');
  });
});

describe('signing in with Google or Apple', () => {
  const anonSession = async () => AsyncStorage.setItem('petcare-supabase-session', JSON.stringify({
    accessToken: token({ sub: USER, is_anonymous: true }), refreshToken: 'r', expiresAt: Math.floor(Date.now() / 1000) + 3600,
  }));

  it('adds the identity to this install, keeping the same user id', async () => {
    await anonSession();
    const fetchMock = jest.fn().mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ access_token: token({ sub: USER, is_anonymous: false, email: 'b@x.com', app_metadata: { providers: ['apple'] } }), refresh_token: 'r2', expires_in: 3600 }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const result = await signInWithIdToken('apple', 'apple-id-token', 'raw-nonce');
    expect(result).toMatchObject({ status: 'linked', account: { userId: USER, anonymous: false, provider: 'apple' } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://demo.supabase.co/auth/v1/token?grant_type=id_token');
    expect(JSON.parse(init.body)).toEqual({ provider: 'apple', id_token: 'apple-id-token', nonce: 'raw-nonce', link_identity: true });
    expect(init.headers.Authorization).toBe(`Bearer ${token({ sub: USER, is_anonymous: true })}`);
    expect((await currentAccount())?.anonymous).toBe(false);
  });

  it('signs in to the existing account when that Google account is already used on another phone', async () => {
    await anonSession();
    const OTHER = '22222222-2222-4222-8222-222222222222';
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 422, json: async () => ({ error_code: 'identity_already_exists' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: token({ sub: OTHER, is_anonymous: false }), refresh_token: 'r3', expires_in: 3600 }) }) as unknown as typeof fetch;
    const result = await signInWithIdToken('google', 'google-id-token');
    expect(result).toMatchObject({ status: 'switched', previousUserId: USER, account: { userId: OTHER } });
  });

  it('fails without switching accounts on any other error', async () => {
    await anonSession();
    global.fetch = jest.fn().mockResolvedValueOnce({ ok: false, status: 422, json: async () => ({ error_code: 'manual_linking_disabled' }) }) as unknown as typeof fetch;
    await expect(signInWithIdToken('google', 't')).rejects.toThrow('manual_linking_disabled');
    expect((await currentAccount())?.userId).toBe(USER);
  });
});
