import * as FileSystem from 'expo-file-system/legacy';
import { hasAiConsent } from '../store/settingsStore';
import { isDocumentAiEnabled } from '../config/features';
import { subDays, parseISO } from 'date-fns';
import { HealthEvent, Pet } from '../types/PetCare';

import { authHeaders, isSupabaseConfigured, supabaseUrl } from './SupabaseClient';
import { foodTargetFor } from '../utils/foodTarget';

/**
 * Gemini is called through the `gemini-proxy` Supabase Edge Function, which keeps the API key on
 * the server. Anything prefixed EXPO_PUBLIC_ is compiled into the app and readable by anyone who
 * downloads it, so the key must never be shipped to the client.
 */
const GEMINI_PROXY_PATH = '/functions/v1/gemini-proxy';

export interface GeminiAdviceItem {
  id: string;
  icon: string;
  title: string;
  body: string;
  priority: 'low' | 'medium' | 'high';
}

export interface SymptomTriageResult {
  urgency: 'low' | 'moderate' | 'urgent';
  summary: string;
  vetQuestions: string[];
  homeCareTips: string[];
}

export interface ScannedHealthEvent {
  title?: string;
  type?: HealthEvent['type'];
  date?: string;
  nextDueDate?: string;
  notes?: string;
}

/** Free AI requests a month; the server enforces it (supabase/ai_quota.sql). */
export const FREE_AI_PER_MONTH = 3;

/** The server refused an AI request because of the plan: the allowance is used up, or it needs Pro. */
export class AiLimitError extends Error {
  constructor(
    public readonly kind: 'quota' | 'pro_required',
    public readonly reason?: 'month' | 'day' | 'busy',
    public readonly pro = false,
  ) {
    super(kind === 'quota' ? 'AI_QUOTA' : 'AI_PRO_REQUIRED');
    this.name = 'AiLimitError';
  }
}

export function isAiLimitError(e: unknown): e is AiLimitError {
  return e instanceof AiLimitError;
}

/** How many AI requests this user made this month, or null when it can't be read. */
export async function fetchAiUsedThisMonth(): Promise<number | null> {
  if (!isGeminiConfigured()) return null;
  try {
    const res = await fetch(supabaseUrl('/rest/v1/rpc/my_ai_usage'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: '{}',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { used?: unknown };
    return typeof data.used === 'number' ? data.used : null;
  } catch {
    return null;
  }
}

export function isGeminiConfigured(): boolean {
  return isSupabaseConfigured();
}

/**
 * Whether the server side of AI is actually set up. The proxy answers 503 "not_configured" until
 * its GEMINI_API_KEY secret is added, so the app asks once and keeps AI out of sight until then.
 * null = not checked yet.
 */
let aiReady: boolean | null = null;
let checkedAt = 0;
let probe: Promise<boolean> | null = null;
/** A "not set up yet" answer is asked again after this long, so a key added later shows up. */
const RECHECK_MS = 60 * 1000;

export function geminiReadyCached(): boolean | null {
  return isGeminiConfigured() ? aiReady : false;
}

export function checkGeminiReady(): Promise<boolean> {
  if (!isGeminiConfigured()) return Promise.resolve(false);
  if (aiReady === true) return Promise.resolve(true);
  if (aiReady === false && Date.now() - checkedAt < RECHECK_MS) return Promise.resolve(false);
  if (!probe) {
    probe = (async () => {
      try {
        // An empty request is rejected with 400 when the key is set, and 503 when it isn't.
        const res = await fetch(supabaseUrl(GEMINI_PROXY_PATH), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
          body: JSON.stringify({ parts: [] }),
        });
        aiReady = res.status !== 503 && res.status !== 404;
        checkedAt = Date.now();
      } catch {
        // Offline or unreachable: hide AI for now and ask again next time.
        probe = null;
        return false;
      }
      probe = null;
      return aiReady;
    })();
  }
  return probe;
}

/** For tests only. */
export function __resetGeminiReadyForTests(): void {
  aiReady = null;
  checkedAt = 0;
  probe = null;
}

export function buildPetContext(pet: Pet): string {
  const cutoff30 = subDays(new Date(), 30);
  const recentSymptoms = (pet.symptoms ?? [])
    .filter((s) => parseISO(s.date) >= cutoff30)
    .map((s) => `${s.date.split('T')[0]}: ${s.description} (${s.severity})${s.notes ? ` - ${s.notes}` : ''}`);

  const meds = (pet.medications ?? []).map(
    (m) =>
      `${m.name} (${m.dosage}, ${
        m.frequency === 'custom' && m.customIntervalDays ? `every ${m.customIntervalDays}d` : m.frequency
      })`
  );

  const recentVaccines = pet.healthEvents
    .filter((e) => e.type === 'vaccine')
    .slice(0, 5)
    .map((v) => `${v.title} on ${v.date.split('T')[0]}${v.nextDueDate ? ` (next: ${v.nextDueDate.split('T')[0]})` : ''}`);

  return [
    `Pet: ${pet.name} (${pet.type}, breed: ${pet.breed || 'unknown'}, gender: ${pet.gender})`,
    `DOB: ${pet.dateOfBirth ? pet.dateOfBirth.split('T')[0] : 'unknown'} | Weight: ${pet.weightKg} kg | Neutered: ${pet.isNeutered ? 'yes' : 'unknown/no'}`,
    `Allergies: ${pet.allergies || 'none'} | Chronic conditions: ${pet.chronicConditions || 'none'}`,
    `Food target: ${foodTargetFor(pet)} g/day | Water target: ${pet.waterTargetServings} servings/day`,
    `Active medications: ${meds.length ? meds.join('; ') : 'none'}`,
    `Recent vaccines: ${recentVaccines.length ? recentVaccines.join('; ') : 'none'}`,
    `Recent symptoms (30d): ${recentSymptoms.length ? recentSymptoms.join('; ') : 'none'}`,
  ].join('\n');
}

/** The model is asked for JSON only; this also copes with a code fence or a sentence around it. */
export function extractJsonText(raw: string): string {
  const cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenceMatch ? fenceMatch[1].trim() : cleaned;
  if (body.startsWith('{') || body.startsWith('[')) return body;
  const start = body.search(/[[{]/);
  const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'));
  return start >= 0 && end > start ? body.slice(start, end + 1) : body;
}

async function callGemini(parts: Array<Record<string, unknown>>): Promise<string> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }
  // Nothing leaves the phone for Gemini until the person has agreed to the notice.
  if (!hasAiConsent()) throw new Error('AI_CONSENT_REQUIRED');
  if (parts.some((p) => 'inline_data' in p) && !isDocumentAiEnabled()) throw new Error('DOCUMENT_AI_OFF');

  const response = await fetch(supabaseUrl(GEMINI_PROXY_PATH), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ parts }),
  });

  if (!response.ok) {
    let body: { error?: string; reason?: string; pro?: boolean } = {};
    try { body = (await response.json()) as typeof body; } catch { body = {}; }
    if (response.status === 429 && body.error === 'quota') {
      const reason = body.reason === 'day' || body.reason === 'busy' ? body.reason : 'month';
      throw new AiLimitError('quota', reason, body.pro === true);
    }
    if (response.status === 403 && body.error === 'pro_required') throw new AiLimitError('pro_required');
    if (response.status === 503 && body.error === 'not_configured') { aiReady = false; checkedAt = Date.now(); }
    throw new Error(`Gemini API error: ${response.status}`);
  }

  const data = (await response.json()) as { text?: string };
  const text = data.text;
  if (!text) throw new Error('Empty response from Gemini API');
  return extractJsonText(text);
}

export async function getGeminiPetAdvice(
  pet: Pet,
  language: string
): Promise<GeminiAdviceItem[]> {
  const prompt = `You are a helpful veterinary wellness assistant. Analyze the pet profile below and return strictly a JSON array of 4 to 6 concise, practical care recommendations written in language code "${language}".
Each item must have: {"title": string, "body": string, "priority": "high" | "medium" | "low", "icon": "scale-outline" | "walk-outline" | "medical-outline" | "paw-outline" | "water-outline" | "warning-outline"}.
Never diagnose diseases; recommend a veterinarian for medical concerns.

${buildPetContext(pet)}`;

  const jsonText = await callGemini([{ text: prompt }]);
  const parsed = JSON.parse(jsonText) as Array<Partial<GeminiAdviceItem>>;
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter((item) => typeof item.title === 'string' && typeof item.body === 'string')
    .map((item, index) => ({
      id: `gemini-adv-${index}`,
      title: item.title!,
      body: item.body!,
      priority:
        item.priority === 'high' || item.priority === 'medium' || item.priority === 'low'
          ? item.priority
          : 'medium',
      icon: typeof item.icon === 'string' ? item.icon : 'sparkles-outline',
    }));
}

export async function getGeminiSymptomTriage(
  pet: Pet,
  language: string
): Promise<SymptomTriageResult> {
  const prompt = `You are a cautious veterinary triage assistant (NOT a replacement for a licensed vet). Review this pet's profile and symptoms, and respond strictly in JSON written in language code "${language}":
{"urgency": "low" | "moderate" | "urgent", "summary": string, "vetQuestions": string[], "homeCareTips": string[]}

${buildPetContext(pet)}`;

  const jsonText = await callGemini([{ text: prompt }]);
  const parsed = JSON.parse(jsonText) as Partial<SymptomTriageResult>;

  return {
    urgency:
      parsed.urgency === 'urgent' || parsed.urgency === 'moderate' || parsed.urgency === 'low'
        ? parsed.urgency
        : 'moderate',
    summary: typeof parsed.summary === 'string' ? parsed.summary : 'Monitor closely and consult your vet.',
    vetQuestions: Array.isArray(parsed.vetQuestions)
      ? parsed.vetQuestions.filter((q): q is string => typeof q === 'string').slice(0, 4)
      : [],
    homeCareTips: Array.isArray(parsed.homeCareTips)
      ? parsed.homeCareTips.filter((tip): tip is string => typeof tip === 'string').slice(0, 4)
      : [],
  };
}

export async function scanHealthDocumentWithGemini(
  imageUri: string
): Promise<ScannedHealthEvent | null> {
  const base64 = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const prompt = `Extract veterinary health record details from this vaccine card, prescription, or vet receipt image.
Return strictly JSON:
{"title": string, "type": "vaccine" | "vet_visit" | "medication" | "deworming", "date": "YYYY-MM-DD", "nextDueDate": "YYYY-MM-DD or empty", "notes": string}
Use empty string if a field is not visible.`;

  const jsonText = await callGemini([
    { text: prompt },
    { inline_data: { mime_type: 'image/jpeg', data: base64 } },
  ]);

  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  const validTypes: HealthEvent['type'][] = ['vaccine', 'vet_visit', 'medication', 'deworming'];
  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;

  return {
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : undefined,
    type: validTypes.includes(parsed.type as HealthEvent['type'])
      ? (parsed.type as HealthEvent['type'])
      : undefined,
    date: typeof parsed.date === 'string' && isoRegex.test(parsed.date) ? parsed.date : undefined,
    nextDueDate:
      typeof parsed.nextDueDate === 'string' && isoRegex.test(parsed.nextDueDate)
        ? parsed.nextDueDate
        : undefined,
    notes: typeof parsed.notes === 'string' && parsed.notes.trim() ? parsed.notes.trim() : undefined,
  };
}
