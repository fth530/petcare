import { clearSupabaseSession, userIdFromToken } from '../../services/SupabaseClient';
import { useSettingsStore, AI_CONSENT_VERSION } from '../../store/settingsStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildPetContext,
  isGeminiConfigured,
  getGeminiPetAdvice,
  getGeminiSymptomTriage,
  scanHealthDocumentWithGemini,
  checkGeminiReady,
  extractJsonText,
  __resetGeminiReadyForTests,
  AiLimitError,
  fetchAiUsedThisMonth,
} from '../../services/GeminiService';
import { Pet } from '../../types/PetCare';

const MOCK_PET: Pet = {
  id: 'p1',
  name: 'Luna',
  type: 'cat',
  breed: 'British Shorthair',
  gender: 'female',
  weightKg: 4.5,
  isNeutered: true,
  allergies: 'Salmon',
  foodTargetGrams: 70,
  waterTargetServings: 3,
  vet: { name: 'Dr. Kaya', clinic: 'VetPlus', phone: '+90555', notes: '' },
  healthEvents: [],
  foodLogs: [],
  waterLogs: [],
  weightLogs: [],
  groomingLogs: [],
  medications: [
    {
      id: 'm1',
      name: 'Broadline',
      dosage: '1 pipette',
      frequency: 'custom',
      customIntervalDays: 90,
      startDate: '2026-01-01T00:00:00.000Z',
      logs: [],
    },
  ],
  activityLogs: [],
  expenses: [],
  photos: [],
  careTasks: [],
  symptoms: [
    {
      id: 's1',
      date: new Date().toISOString(),
      description: 'Sneezing',
      severity: 'mild',
    },
  ],
};

const configureBackend = () => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
};

const authOk = {
  ok: true,
  json: async () => ({ access_token: 'user-token', refresh_token: 'refresh', expires_in: 3600 }),
};

/** Sign-in response, then the proxy's { text } response. */
const mockProxy = (payload: unknown) =>
  jest
    .fn()
    .mockResolvedValueOnce(authOk)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ text: JSON.stringify(payload) }) });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await clearSupabaseSession();
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  process.env.EXPO_PUBLIC_DOCUMENT_AI = 'on';
  useSettingsStore.setState({ aiConsent: { version: AI_CONSENT_VERSION, at: '2026-12-24T00:00:00.000Z' } });
});

describe('GeminiService', () => {
  it('is configured only through the backend, never a client-side key', () => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'leaked-key';
    expect(isGeminiConfigured()).toBe(false);
    configureBackend();
    expect(isGeminiConfigured()).toBe(true);
  });

  it('calls the gemini-proxy function with the user token and no API key', async () => {
    configureBackend();
    const fetchMock = mockProxy([{ title: 'Hydration', body: 'Water', priority: 'low', icon: 'water-outline' }]);
    global.fetch = fetchMock as unknown as typeof fetch;
    await getGeminiPetAdvice(MOCK_PET, 'en');
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://demo.supabase.co/functions/v1/gemini-proxy');
    expect(init.headers.Authorization).toBe('Bearer user-token');
    expect(url).not.toContain('key=');
    expect(Array.isArray(JSON.parse(init.body).parts)).toBe(true);
  });

  it('builds rich context string including allergies, meds and symptoms', () => {
    const ctx = buildPetContext(MOCK_PET);
    expect(ctx).toContain('Luna');
    expect(ctx).toContain('Salmon');
    expect(ctx).toContain('Broadline');
    expect(ctx).toContain('every 90d');
    expect(ctx).toContain('Sneezing');
  });

  it('parses structured advice from Gemini API', async () => {
    configureBackend();
    global.fetch = mockProxy([
                    { title: 'Hydration', body: 'Encourage fountain water.', priority: 'high', icon: 'water-outline' },
                  ]) as unknown as typeof fetch;

    const result = await getGeminiPetAdvice(MOCK_PET, 'tr');
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Hydration');
    expect(result[0].priority).toBe('high');
  });

  it('parses symptom triage response', async () => {
    configureBackend();
    global.fetch = mockProxy({
                    urgency: 'low',
                    summary: 'Mild sneezing — monitor for 24h.',
                    vetQuestions: ['Is there nasal discharge?'],
                    homeCareTips: ['Keep room dust-free.'],
                  }) as unknown as typeof fetch;

    const triage = await getGeminiSymptomTriage(MOCK_PET, 'en');
    expect(triage.urgency).toBe('low');
    expect(triage.vetQuestions).toHaveLength(1);
  });

  it('extracts health event fields from document OCR', async () => {
    configureBackend();
    global.fetch = mockProxy({
                    title: 'Rabies Vaccine',
                    type: 'vaccine',
                    date: '2026-05-01',
                    nextDueDate: '2027-05-01',
                    notes: 'Batch #99',
                  }) as unknown as typeof fetch;

    const scanned = await scanHealthDocumentWithGemini('file:///mock-card.jpg');
    expect(scanned?.title).toBe('Rabies Vaccine');
    expect(scanned?.type).toBe('vaccine');
    expect(scanned?.nextDueDate).toBe('2027-05-01');
  });

  it('keeps AI hidden until the server has its Gemini key', async () => {
    expect(await checkGeminiReady()).toBe(false); // no backend at all
    configureBackend();
    __resetGeminiReadyForTests();
    global.fetch = jest.fn().mockResolvedValueOnce(authOk).mockResolvedValueOnce({ ok: false, status: 503 }) as unknown as typeof fetch;
    expect(await checkGeminiReady()).toBe(false);
    __resetGeminiReadyForTests();
    await clearSupabaseSession();
    global.fetch = jest.fn().mockResolvedValueOnce(authOk).mockResolvedValueOnce({ ok: false, status: 400 }) as unknown as typeof fetch;
    expect(await checkGeminiReady()).toBe(true);
  });

  it('asks again a minute after a "not set up" answer, so a newly added key is picked up', async () => {
    configureBackend();
    __resetGeminiReadyForTests();
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    global.fetch = jest.fn().mockResolvedValueOnce(authOk).mockResolvedValueOnce({ ok: false, status: 503 }) as unknown as typeof fetch;
    expect(await checkGeminiReady()).toBe(false);
    now.mockReturnValue(1_030_000); // 30 s later: still the cached answer, no request
    expect(await checkGeminiReady()).toBe(false);
    expect((global.fetch as jest.Mock).mock.calls.length).toBe(2);
    now.mockReturnValue(1_070_000);
    global.fetch = jest.fn().mockResolvedValueOnce({ ok: false, status: 400 }) as unknown as typeof fetch;
    expect(await checkGeminiReady()).toBe(true);
    now.mockRestore();
  });

  it('pulls the JSON out of a reply with a fence or a sentence around it', () => {
    expect(extractJsonText('```json\n[1,2]\n```')).toBe('[1,2]');
    expect(extractJsonText('Here you go: {"a":1} hope it helps')).toBe('{"a":1}');
    expect(extractJsonText('[{"x":1}]')).toBe('[{"x":1}]');
  });

  it('turns the server\'s plan answers into limit errors the screens can act on', async () => {
    configureBackend();
    const refused = (status: number, body: unknown) =>
      jest.fn().mockResolvedValueOnce(authOk).mockResolvedValueOnce({ ok: false, status, json: async () => body });

    global.fetch = refused(429, { error: 'quota', reason: 'month', pro: false }) as unknown as typeof fetch;
    const monthly = await getGeminiPetAdvice(MOCK_PET, 'en').catch((e) => e);
    expect(monthly).toBeInstanceOf(AiLimitError);
    expect(monthly).toMatchObject({ kind: 'quota', reason: 'month', pro: false });

    await clearSupabaseSession();
    global.fetch = refused(429, { error: 'quota', reason: 'day', pro: true }) as unknown as typeof fetch;
    expect(await getGeminiPetAdvice(MOCK_PET, 'en').catch((e) => e)).toMatchObject({ kind: 'quota', reason: 'day', pro: true });

    await clearSupabaseSession();
    global.fetch = refused(403, { error: 'pro_required' }) as unknown as typeof fetch;
    expect(await scanHealthDocumentWithGemini('data:image/jpeg;base64,AAAA').catch((e) => e)).toMatchObject({ kind: 'pro_required' });

    await clearSupabaseSession();
    global.fetch = refused(502, { error: 'upstream_error' }) as unknown as typeof fetch;
    const other = await getGeminiPetAdvice(MOCK_PET, 'en').catch((e) => e);
    expect(other).not.toBeInstanceOf(AiLimitError);
  });

  it('a busy quota store doesn\'t hide AI as "not set up"', async () => {
    configureBackend();
    __resetGeminiReadyForTests();
    global.fetch = jest.fn()
      .mockResolvedValueOnce(authOk)
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: 'quota_unavailable' }) }) as unknown as typeof fetch;
    await getGeminiPetAdvice(MOCK_PET, 'en').catch(() => null);
    global.fetch = jest.fn().mockResolvedValueOnce({ ok: false, status: 400 }) as unknown as typeof fetch;
    expect(await checkGeminiReady()).toBe(true);
  });

  it('reads this month\'s count for the signed-in user', async () => {
    configureBackend();
    const fetchMock = jest.fn().mockResolvedValueOnce(authOk).mockResolvedValueOnce({ ok: true, json: async () => ({ used: 2 }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    expect(await fetchAiUsedThisMonth()).toBe(2);
    expect(fetchMock.mock.calls[1][0]).toBe('https://demo.supabase.co/rest/v1/rpc/my_ai_usage');
    global.fetch = jest.fn().mockRejectedValueOnce(new Error('offline')) as unknown as typeof fetch;
    expect(await fetchAiUsedThisMonth()).toBeNull();
  });

  it('reads the user id from an access token', () => {
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    expect(userIdFromToken(`${b64({ alg: 'HS256' })}.${b64({ sub: '0f5c-uuid', role: 'authenticated' })}.sig`)).toBe('0f5c-uuid');
    expect(userIdFromToken('not-a-token')).toBeNull();
  });

  it('sends nothing to Gemini until the person has agreed to the notice', async () => {
    configureBackend();
    useSettingsStore.setState({ aiConsent: null });
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    await expect(getGeminiPetAdvice(MOCK_PET, 'en')).rejects.toThrow('AI_CONSENT_REQUIRED');
    useSettingsStore.setState({ aiConsent: { version: AI_CONSENT_VERSION - 1, at: '2026-01-01T00:00:00.000Z' } });
    await expect(getGeminiPetAdvice(MOCK_PET, 'en')).rejects.toThrow('AI_CONSENT_REQUIRED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends no document while document reading is switched off', async () => {
    configureBackend();
    delete process.env.EXPO_PUBLIC_DOCUMENT_AI;
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    await expect(scanHealthDocumentWithGemini('file:///doc.jpg')).rejects.toThrow('DOCUMENT_AI_OFF');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
