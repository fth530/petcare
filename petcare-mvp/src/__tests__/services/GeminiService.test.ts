import { clearSupabaseSession } from '../../services/SupabaseClient';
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
});
