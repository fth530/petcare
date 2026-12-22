import { InsurancePolicy, Pet, SavedVetClinic } from '../types/PetCare';
import { HouseholdActivity, HouseholdMember } from '../store/householdStore';
import { authHeaders, isSupabaseConfigured, supabaseUrl } from './SupabaseClient';

export interface CloudHouseholdSnapshot {
  version: 1;
  updatedAt: string;
  householdName: string;
  pets: Pet[];
  insurancePolicies: InsurancePolicy[];
  savedVetClinics: SavedVetClinic[];
  members: HouseholdMember[];
  activityFeed: HouseholdActivity[];
}

export function isCloudSyncConfigured(): boolean {
  return isSupabaseConfigured();
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 10 characters from a 32-letter alphabet ≈ 50 bits, so codes can't realistically be guessed. */
export const INVITE_CODE_LENGTH = 10;

function randomBytes(count: number): Uint8Array {
  const bytes = new Uint8Array(count);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < count; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function generateInviteCode(): string {
  const bytes = randomBytes(INVITE_CODE_LENGTH);
  let suffix = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    // 256 is a multiple of 32, so this mapping has no bias
    suffix += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `PET-${suffix}`;
}

function normaliseCode(householdCode: string): string {
  return householdCode.trim().toUpperCase();
}

/**
 * Adds the signed-in user to the household. Only members can read or update a household,
 * so this runs before every pull. Returns false when no household has that code.
 */
export async function joinCloudHousehold(householdCode: string): Promise<boolean> {
  const response = await fetch(supabaseUrl('/rest/v1/rpc/join_household'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ p_code: normaliseCode(householdCode) }),
  });
  if (!response.ok) throw new Error(`Cloud join failed (${response.status})`);
  return (await response.json()) === true;
}

/**
 * Saves the snapshot. Creates the household (with this device as its first member) if the code is
 * new; otherwise only members may overwrite it.
 */
export async function pushHouseholdSnapshot(
  householdCode: string,
  snapshot: CloudHouseholdSnapshot
): Promise<boolean> {
  const response = await fetch(supabaseUrl('/rest/v1/rpc/save_household'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({
      p_code: normaliseCode(householdCode),
      p_payload: snapshot,
      p_updated_at: snapshot.updatedAt,
    }),
  });

  if (!response.ok) {
    throw new Error(`Cloud sync push failed (${response.status})`);
  }
  if ((await response.json()) !== true) {
    throw new Error('NOT_A_MEMBER');
  }
  return true;
}

export async function pullHouseholdSnapshot(
  householdCode: string
): Promise<CloudHouseholdSnapshot | null> {
  const joined = await joinCloudHousehold(householdCode);
  if (!joined) return null;

  const code = encodeURIComponent(normaliseCode(householdCode));
  const response = await fetch(
    supabaseUrl(`/rest/v1/household_snapshots?household_code=eq.${code}&select=payload,updated_at`),
    { method: 'GET', headers: await authHeaders() }
  );

  if (!response.ok) {
    throw new Error(`Cloud sync pull failed (${response.status})`);
  }

  const rows = (await response.json()) as Array<{ payload?: CloudHouseholdSnapshot }>;
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0].payload) {
    return null;
  }
  return rows[0].payload;
}
