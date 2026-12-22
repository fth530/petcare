import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearSupabaseSession } from '../../services/SupabaseClient';
import {
  buildSharePayload, createPetShare, generateShareToken, isPetShareConfigured, revokePetShare, shareLink,
} from '../../services/PetShareService';
import { qrMatrix } from '../../components/QRCode';
import { toBase64Url } from '../../utils/random';
import { Pet } from '../../types/PetCare';

const NOW = new Date(2026, 11, 22, 12);
const pet: Pet = {
  id: 'p1', name: 'Max', type: 'dog', breed: 'Lab', gender: 'male', weightKg: 30, dateOfBirth: '2021-05-10T00:00:00.000Z',
  microchipId: '900123', isNeutered: true, allergies: 'Chicken', chronicConditions: '', emergencyContact: 'Batu 0555',
  foodTargetGrams: 300, waterTargetServings: 4, vet: { name: 'Dr. Ay', clinic: 'Clinic', phone: '0212', notes: 'private note' },
  healthEvents: [
    { id: 'e1', type: 'vaccine', title: 'Rabies', date: '2026-01-01T00:00:00.000Z', nextDueDate: '2027-01-01T00:00:00.000Z' },
    { id: 'e2', type: 'vaccine', title: 'Lepto · Dose 1', seriesTitle: 'Lepto', date: '2027-02-01T00:00:00.000Z', status: 'not_needed' },
    { id: 'e3', type: 'vet_visit', title: 'Checkup', date: '2026-02-01T00:00:00.000Z', notes: 'secret' },
  ],
  medications: [{ id: 'm', name: 'Pill', dosage: '1 tab', frequency: 'daily', startDate: '2026-01-01T00:00:00.000Z', logs: [], notes: 'with food' }],
  foodLogs: [{ id: 'f', date: NOW.toISOString(), amountGrams: 100, by: 'Ayşe' }], waterLogs: [], weightLogs: [], groomingLogs: [],
  activityLogs: [], expenses: [{ id: 'x', date: NOW.toISOString(), category: 'vet', amount: 100, description: 'bill' }], photos: [], careTasks: [], symptoms: [],
};

describe('buildSharePayload', () => {
  it('copies only the chosen sections', () => {
    const p = buildSharePayload(pet, ['basics', 'vaccines', 'medications', 'health'], NOW);
    expect(p.pet).toMatchObject({ name: 'Max', breed: 'Lab', microchipId: '900123', neutered: true, ageText: '5y 7m' });
    expect(p.vaccines).toEqual([{ name: 'Rabies', lastDone: '2026-01-01T00:00:00.000Z', nextDue: '2027-01-01T00:00:00.000Z' }]);
    expect(p.medications).toEqual([{ name: 'Pill', dosage: '1 tab', frequency: 'daily' }]);
    expect(p.health).toEqual({ allergies: 'Chicken', conditions: undefined });
    expect(p.vet).toBeUndefined();
    expect(p.emergencyContact).toBeUndefined();
    const text = JSON.stringify(p);
    for (const secret of ['private note', 'secret', 'bill', 'Ayşe', 'with food', 'Checkup']) expect(text).not.toContain(secret);
  });
  it('keeps just the name when basics are off, and adds contacts only when picked', () => {
    const p = buildSharePayload(pet, ['vet', 'emergency'], NOW);
    expect(p.pet).toEqual({ name: 'Max' });
    expect(p.vet).toEqual({ name: 'Dr. Ay', clinic: 'Clinic', phone: '0212' });
    expect(p.emergencyContact).toBe('Batu 0555');
    expect(p.vaccines).toBeUndefined();
  });
});

describe('tokens, links and QR', () => {
  it('makes 43-character base64url tokens that differ', () => {
    const a = generateShareToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateShareToken()).not.toBe(a);
    expect(toBase64Url(new Uint8Array([255, 239, 0]))).toBe('_-8A');
  });
  it('puts the token after # and needs an https viewer address', () => {
    delete process.env.EXPO_PUBLIC_SHARE_VIEWER_URL;
    expect(shareLink('abc')).toBeNull();
    process.env.EXPO_PUBLIC_SHARE_VIEWER_URL = 'http://insecure.example';
    expect(shareLink('abc')).toBeNull();
    process.env.EXPO_PUBLIC_SHARE_VIEWER_URL = 'https://cards.example/petcare/';
    expect(shareLink('abc')).toBe('https://cards.example/petcare/#abc');
    delete process.env.EXPO_PUBLIC_SHARE_VIEWER_URL;
  });
  it('encodes a link into a square QR matrix', () => {
    const m = qrMatrix(`https://cards.example/petcare/#${generateShareToken()}`);
    expect(m.length).toBeGreaterThanOrEqual(25);
    expect(m.every((row) => row.length === m.length)).toBe(true);
    expect(m[0][0]).toBe(true); // finder pattern corner
  });
});

describe('create and revoke', () => {
  const authOk = { ok: true, json: async () => ({ access_token: 'user-token', refresh_token: 'r', expires_in: 3600 }) };
  beforeEach(async () => {
    await AsyncStorage.clear();
    await clearSupabaseSession();
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    process.env.EXPO_PUBLIC_SHARE_VIEWER_URL = 'https://cards.example/';
  });
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_SUPABASE_URL; delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY; delete process.env.EXPO_PUBLIC_SHARE_VIEWER_URL;
    (global as any).fetch = undefined;
  });

  it('sends the token, payload and expiry with the user token, and revokes by token', async () => {
    expect(isPetShareConfigured()).toBe(true);
    const fetchMock = jest.fn()
      .mockResolvedValueOnce(authOk)
      .mockResolvedValueOnce({ ok: true, json: async () => 'ok' })
      .mockResolvedValueOnce({ ok: true, json: async () => true });
    (global as any).fetch = fetchMock;
    const payload = buildSharePayload(pet, ['basics'], NOW);
    const res = await createPetShare(payload, 24, NOW);
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://proj.supabase.co/rest/v1/rpc/create_pet_share');
    expect(init.headers.Authorization).toBe('Bearer user-token');
    const body = JSON.parse(init.body);
    expect(body.p_token).toBe((res as any).token);
    expect(body.p_expires_at).toBe(new Date(NOW.getTime() + 24 * 3600000).toISOString());
    expect(body.p_payload.pet.name).toBe('Max');
    expect(await revokePetShare((res as any).token)).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ p_token: (res as any).token });
  });

  it('caps the lifetime at 30 days and reports too many open cards', async () => {
    const fetchMock = jest.fn().mockResolvedValueOnce(authOk).mockResolvedValueOnce({ ok: true, json: async () => 'too_many' });
    (global as any).fetch = fetchMock;
    const res = await createPetShare(buildSharePayload(pet, ['basics'], NOW), 24 * 365, NOW);
    expect(res).toEqual({ ok: false, reason: 'too_many' });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).p_expires_at).toBe(new Date(NOW.getTime() + 30 * 86400000).toISOString());
  });
});
