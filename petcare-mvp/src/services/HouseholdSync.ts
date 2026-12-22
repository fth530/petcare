import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudHouseholdSnapshot, pullHouseholdRow, pushHouseholdSnapshot } from './CloudSyncService';
import { mergeSnapshots } from './SyncMerge';

/** The snapshot this device and the cloud last agreed on: the common ancestor for merging. */
interface SyncBase {
  snapshot: CloudHouseholdSnapshot;
}

const baseKey = (code: string) => `petcare-sync-base-${code.trim().toUpperCase()}`;
export const MAX_SYNC_ATTEMPTS = 3;
const ACTIVITY_LIMIT = 50;

export async function loadSyncBase(code: string): Promise<SyncBase | null> {
  try {
    const raw = await AsyncStorage.getItem(baseKey(code));
    return raw ? (JSON.parse(raw) as SyncBase) : null;
  } catch {
    return null;
  }
}

async function saveSyncBase(code: string, snapshot: CloudHouseholdSnapshot): Promise<void> {
  await AsyncStorage.setItem(baseKey(code), JSON.stringify({ snapshot })).catch(() => {});
}

export async function clearSyncBase(code: string): Promise<void> {
  await AsyncStorage.removeItem(baseKey(code)).catch(() => {});
}

export interface SyncResult {
  /** Data to apply on this device. */
  merged: CloudHouseholdSnapshot;
  /** False when the household doesn't exist in the cloud yet (and nothing was pulled). */
  remoteFound: boolean;
}

/**
 * Pulls the household, merges it with this device's data against the last agreed snapshot and,
 * when `push` is true, saves the result. If someone else saved in the meantime the save is refused
 * by the server, so this pulls and merges again (up to MAX_SYNC_ATTEMPTS times).
 */
export async function syncHousehold(
  code: string,
  local: CloudHouseholdSnapshot,
  { push }: { push: boolean }
): Promise<SyncResult> {
  for (let attempt = 0; attempt < MAX_SYNC_ATTEMPTS; attempt++) {
    const base = await loadSyncBase(code);
    const remote = await pullHouseholdRow(code);

    if (!remote) {
      if (!push) return { merged: local, remoteFound: false };
      const created = await pushHouseholdSnapshot(code, local, null);
      if (created === 'ok') {
        await saveSyncBase(code, local);
        return { merged: local, remoteFound: false };
      }
      continue; // someone created it a moment ago: pull and merge
    }

    const merged: CloudHouseholdSnapshot = {
      ...mergeSnapshots(base?.snapshot ?? null, local, remote.payload),
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    merged.activityFeed = (merged.activityFeed ?? []).slice(0, ACTIVITY_LIMIT);

    if (!push) {
      await saveSyncBase(code, remote.payload);
      return { merged, remoteFound: true };
    }

    const saved = await pushHouseholdSnapshot(code, merged, remote.updatedAt);
    if (saved === 'ok') {
      await saveSyncBase(code, merged);
      return { merged, remoteFound: true };
    }
  }
  throw new Error('SYNC_CONFLICT');
}
