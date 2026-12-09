import {
  buildPetContext,
  isGeminiConfigured,
  getGeminiPetAdvice,
  getGeminiSymptomTriage,
  scanHealthDocumentWithGemini,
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

const originalEnv = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
});

afterAll(() => {
  if (originalEnv !== undefined) process.env.EXPO_PUBLIC_GEMINI_API_KEY = originalEnv;
  else delete process.env.EXPO_PUBLIC_GEMINI_API_KEY;
});

describe('GeminiService', () => {
  it('detects when API key is missing vs configured', () => {
    expect(isGeminiConfigured()).toBe(false);
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-key';
    expect(isGeminiConfigured()).toBe(true);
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
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-key';
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    { title: 'Hydration', body: 'Encourage fountain water.', priority: 'high', icon: 'water-outline' },
                  ]),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const result = await getGeminiPetAdvice(MOCK_PET, 'tr');
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Hydration');
    expect(result[0].priority).toBe('high');
  });

  it('parses symptom triage response', async () => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-key';
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    urgency: 'low',
                    summary: 'Mild sneezing — monitor for 24h.',
                    vetQuestions: ['Is there nasal discharge?'],
                    homeCareTips: ['Keep room dust-free.'],
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const triage = await getGeminiSymptomTriage(MOCK_PET, 'en');
    expect(triage.urgency).toBe('low');
    expect(triage.vetQuestions).toHaveLength(1);
  });

  it('extracts health event fields from document OCR', async () => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-key';
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: 'Rabies Vaccine',
                    type: 'vaccine',
                    date: '2026-05-01',
                    nextDueDate: '2027-05-01',
                    notes: 'Batch #99',
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const scanned = await scanHealthDocumentWithGemini('file:///mock-card.jpg');
    expect(scanned?.title).toBe('Rabies Vaccine');
    expect(scanned?.type).toBe('vaccine');
    expect(scanned?.nextDueDate).toBe('2027-05-01');
  });
});
