import { InsurancePolicy, Pet, SavedVetClinic } from '../types/PetCare';
import { HouseholdActivity, HouseholdMember } from '../store/householdStore';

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

function getSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;
  if (!url.startsWith('https://')) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL must use HTTPS.');
  }
  return { url, anonKey };
}

export function isCloudSyncConfigured(): boolean {
  try {
    return getSupabaseConfig() !== null;
  } catch {
    return false;
  }
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PET-${suffix}`;
}

export async function pushHouseholdSnapshot(
  householdCode: string,
  snapshot: CloudHouseholdSnapshot
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error('CLOUD_NOT_CONFIGURED');

  const response = await fetch(`${cfg.url}/rest/v1/household_snapshots?on_conflict=household_code`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.anonKey,
      Authorization: `Bearer ${cfg.anonKey}`,
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      household_code: householdCode.trim().toUpperCase(),
      payload: snapshot,
      updated_at: snapshot.updatedAt,
    }),
  });

  if (!response.ok) {
    throw new Error(`Cloud sync push failed (${response.status})`);
  }
  return true;
}

export async function pullHouseholdSnapshot(
  householdCode: string
): Promise<CloudHouseholdSnapshot | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error('CLOUD_NOT_CONFIGURED');

  const code = encodeURIComponent(householdCode.trim().toUpperCase());
  const response = await fetch(
    `${cfg.url}/rest/v1/household_snapshots?household_code=eq.${code}&select=payload,updated_at`,
    {
      method: 'GET',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
      },
    }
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
