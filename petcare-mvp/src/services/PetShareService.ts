import { differenceInMonths, differenceInYears, parseISO, isValid } from 'date-fns';
import { Pet } from '../types/PetCare';
import { authHeaders, isSupabaseConfigured, supabaseUrl } from './SupabaseClient';
import { secureRandomBytes, toBase64Url } from '../utils/random';
import { vaccineDueDate } from '../utils/todayItems';

/** What the owner can choose to put on a card. Contact details are off unless picked. */
export type ShareSection = 'basics' | 'vaccines' | 'medications' | 'health' | 'vet' | 'emergency';
export const SHARE_SECTIONS: ShareSection[] = ['basics', 'vaccines', 'medications', 'health', 'vet', 'emergency'];
export const DEFAULT_SHARE_SECTIONS: ShareSection[] = ['basics', 'vaccines', 'medications', 'health'];

export const SHARE_DURATIONS_HOURS = [1, 24, 24 * 7] as const;
export const MAX_SHARE_HOURS = 24 * 30;

export interface SharePayload {
  v: 1;
  createdAt: string;
  pet: {
    name: string;
    species?: Pet['type'];
    breed?: string;
    sex?: Pet['gender'];
    ageText?: string;
    weightKg?: number;
    neutered?: boolean;
    microchipId?: string;
  };
  vaccines?: Array<{ name: string; lastDone?: string; nextDue?: string }>;
  medications?: Array<{ name: string; dosage?: string; frequency: string }>;
  health?: { allergies?: string; conditions?: string };
  vet?: { name?: string; clinic?: string; phone?: string };
  emergencyContact?: string;
}

function ageText(dob?: string, now: Date = new Date()): string | undefined {
  if (!dob) return undefined;
  const d = parseISO(dob);
  if (!isValid(d)) return undefined;
  const y = differenceInYears(now, d);
  const m = differenceInMonths(now, d) % 12;
  return y > 0 ? `${y}y ${m}m` : `${differenceInMonths(now, d)}m`;
}

/** Copies only the chosen sections. Nothing else of the pet's record leaves the phone. */
export function buildSharePayload(pet: Pet, sections: ShareSection[], now: Date = new Date()): SharePayload {
  const on = new Set(sections);
  const payload: SharePayload = { v: 1, createdAt: now.toISOString(), pet: { name: pet.name } };
  if (on.has('basics')) {
    payload.pet = {
      name: pet.name, species: pet.type, breed: pet.breed || undefined, sex: pet.gender,
      ageText: ageText(pet.dateOfBirth, now), weightKg: pet.weightKg || undefined,
      neutered: pet.isNeutered, microchipId: pet.microchipId || undefined,
    };
  }
  if (on.has('vaccines')) {
    const vax = pet.healthEvents.filter((e) => e.type === 'vaccine' && e.status !== 'not_needed');
    payload.vaccines = vax
      .filter((e) => e.status !== 'planned' || vaccineDueDate(e))
      .map((e) => ({
        name: e.status === 'planned' ? e.title : (e.seriesTitle ?? e.title),
        lastDone: e.status === 'planned' ? undefined : e.date,
        nextDue: vaccineDueDate(e) ?? undefined,
      }))
      .slice(0, 40);
  }
  if (on.has('medications')) {
    payload.medications = (pet.medications ?? [])
      .filter((m) => !m.endDate || parseISO(m.endDate) >= now)
      .map((m) => ({ name: m.name, dosage: m.dosage || undefined, frequency: m.frequency }))
      .slice(0, 30);
  }
  if (on.has('health') && (pet.allergies || pet.chronicConditions)) {
    payload.health = { allergies: pet.allergies || undefined, conditions: pet.chronicConditions || undefined };
  }
  if (on.has('vet') && (pet.vet?.name || pet.vet?.clinic || pet.vet?.phone)) {
    payload.vet = { name: pet.vet.name || undefined, clinic: pet.vet.clinic || undefined, phone: pet.vet.phone || undefined };
  }
  if (on.has('emergency') && pet.emergencyContact) payload.emergencyContact = pet.emergencyContact;
  return payload;
}

/** 32 random bytes as base64url (43 characters). */
export function generateShareToken(): string {
  return toBase64Url(secureRandomBytes(32));
}

/** Web page that shows a card. The token goes after # so it never reaches a server log. */
export function shareViewerBaseUrl(): string | null {
  const url = (process.env.EXPO_PUBLIC_SHARE_VIEWER_URL ?? '').trim();
  return url.startsWith('https://') ? url.replace(/#.*$/, '') : null;
}

export function shareLink(token: string): string | null {
  const base = shareViewerBaseUrl();
  return base ? `${base}#${token}` : null;
}

export function isPetShareConfigured(): boolean {
  return isSupabaseConfigured() && shareViewerBaseUrl() !== null;
}

export type CreateShareResult = { ok: true; token: string; expiresAt: string } | { ok: false; reason: 'too_many' | 'invalid' };

export async function createPetShare(payload: SharePayload, hours: number, now: Date = new Date()): Promise<CreateShareResult> {
  const clamped = Math.min(Math.max(hours, 1), MAX_SHARE_HOURS);
  const expiresAt = new Date(now.getTime() + clamped * 3600000).toISOString();
  const token = generateShareToken();
  const response = await fetch(supabaseUrl('/rest/v1/rpc/create_pet_share'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ p_token: token, p_payload: payload, p_expires_at: expiresAt }),
  });
  if (!response.ok) throw new Error(`Share create failed (${response.status})`);
  const result = (await response.json()) as string;
  if (result === 'ok') return { ok: true, token, expiresAt };
  return { ok: false, reason: result === 'too_many' ? 'too_many' : 'invalid' };
}

export async function revokePetShare(token: string): Promise<boolean> {
  const response = await fetch(supabaseUrl('/rest/v1/rpc/revoke_pet_share'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ p_token: token }),
  });
  if (!response.ok) throw new Error(`Share revoke failed (${response.status})`);
  return (await response.json()) as boolean;
}
