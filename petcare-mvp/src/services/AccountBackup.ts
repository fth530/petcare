import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { InsurancePolicy, Pet, SavedVetClinic, Supply } from '../types/PetCare';
import { usePetStore } from '../store/petStore';
import { authHeaders, currentAccount, supabaseUrl } from './SupabaseClient';
import { deepEqual, mergeSnapshots } from './SyncMerge';
import { localPhotoUri, photoFileName } from './PetPhotoService';
import { mapPetPictures, petPictureUris, PORTABLE_PHOTO_PREFIX } from '../utils/petPhotoRefs';

/**
 * Automatic backup for signed-in accounts (Google / Apple).
 *
 * The phone keeps working offline as before; the backup is a copy of its records in the account.
 * Each sync pulls the account's copy, merges it with the phone's records against the copy both last
 * agreed on (the same three-way merge family homes use), saves the result and applies it here.
 * The first time a phone with records meets an account with records, nothing is merged or replaced
 * until the person chooses.
 */

export interface AccountSnapshot {
  version: 1;
  updatedAt: string;
  pets: Pet[];
  insurancePolicies: InsurancePolicy[];
  savedVetClinics: SavedVetClinic[];
  supplies: Supply[];
}

interface BackupRow {
  payload: AccountSnapshot;
  updatedAt: string;
}

export type FirstSyncChoice = 'merge' | 'useAccount' | 'usePhone';

export type BackupResult =
  | { status: 'saved'; at: string }
  /** The phone and the account both have records and this phone never synced with the account. */
  | { status: 'needsChoice'; phonePets: string[]; accountPets: string[] }
  | { status: 'notSignedIn' };

const MAX_ATTEMPTS = 3;
const baseKey = (userId: string) => `petvia-account-base-${userId}`;
const lastKey = (userId: string) => `petvia-account-last-${userId}`;
const uploadedKey = (userId: string) => `petvia-photos-uploaded-${userId}`;

// ── Snapshot ↔ stores ───────────────────────────────────────────────────────

/** Kept photos are saved by file name, so the same record reads the same on every phone. */
function toPortable(uri: string): string {
  const name = photoFileName(uri);
  return name ? `${PORTABLE_PHOTO_PREFIX}${name}` : uri;
}

function fromPortable(uri: string): string {
  return uri.startsWith(PORTABLE_PHOTO_PREFIX) ? localPhotoUri(uri.slice(PORTABLE_PHOTO_PREFIX.length)) : uri;
}

export function buildAccountSnapshot(): AccountSnapshot {
  const s = usePetStore.getState();
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    pets: (s.pets ?? []).map((p) => mapPetPictures(p, toPortable)),
    insurancePolicies: s.insurancePolicies ?? [],
    savedVetClinics: s.savedVetClinics ?? [],
    supplies: s.supplies ?? [],
  };
}

export function applyAccountSnapshot(snap: AccountSnapshot): void {
  usePetStore.setState({
    pets: (snap.pets ?? []).map((p) => mapPetPictures(p, fromPortable)),
    insurancePolicies: snap.insurancePolicies ?? [],
    savedVetClinics: snap.savedVetClinics ?? [],
    supplies: snap.supplies ?? [],
  });
}

/** Records only, for comparing: ignores when the copy was made. */
const content = (s: AccountSnapshot) => ({
  pets: s.pets ?? [], insurancePolicies: s.insurancePolicies ?? [], savedVetClinics: s.savedVetClinics ?? [], supplies: s.supplies ?? [],
});

export function hasRecords(s: AccountSnapshot): boolean {
  return (s.pets?.length ?? 0) + (s.insurancePolicies?.length ?? 0) + (s.savedVetClinics?.length ?? 0) + (s.supplies?.length ?? 0) > 0;
}

// ── Server ──────────────────────────────────────────────────────────────────

async function pullBackup(): Promise<BackupRow | null> {
  const res = await fetch(supabaseUrl('/rest/v1/account_backups?select=payload,updated_at'), {
    method: 'GET',
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`BACKUP_PULL_FAILED (${res.status})`);
  const rows = (await res.json()) as Array<{ payload?: AccountSnapshot; updated_at?: string }>;
  const row = Array.isArray(rows) ? rows[0] : undefined;
  return row?.payload && row.updated_at ? { payload: row.payload, updatedAt: row.updated_at } : null;
}

async function pushBackup(snap: AccountSnapshot, expectedUpdatedAt: string | null): Promise<'ok' | 'conflict'> {
  const res = await fetch(supabaseUrl('/rest/v1/rpc/save_account_backup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ p_payload: snap, p_updated_at: snap.updatedAt, p_expected_updated_at: expectedUpdatedAt }),
  });
  if (!res.ok) throw new Error(`BACKUP_PUSH_FAILED (${res.status})`);
  const result = (await res.json()) as string;
  if (result === 'ok' || result === 'conflict') return result;
  throw new Error('BACKUP_FORBIDDEN');
}

async function loadBase(userId: string): Promise<AccountSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(baseKey(userId));
    return raw ? (JSON.parse(raw) as AccountSnapshot) : null;
  } catch {
    return null;
  }
}

async function saveBase(userId: string, snap: AccountSnapshot): Promise<void> {
  await AsyncStorage.multiSet([[baseKey(userId), JSON.stringify(snap)], [lastKey(userId), snap.updatedAt]]).catch(() => {});
}

/** When this phone last saved or read the account's backup. */
export async function lastBackupAt(userId: string): Promise<string | null> {
  return AsyncStorage.getItem(lastKey(userId)).catch(() => null);
}

/** Forgets this phone's sync state for an account (after signing out or deleting it). */
export async function forgetAccountBackupState(userId: string): Promise<void> {
  await AsyncStorage.multiRemove([baseKey(userId), lastKey(userId), uploadedKey(userId)]).catch(() => {});
}

// ── Sync ────────────────────────────────────────────────────────────────────

let running: Promise<BackupResult> | null = null;

/**
 * Backs the phone's records up to the signed-in account and brings in changes made on other phones.
 * With `choice`, settles the first meeting of a phone with records and an account with records.
 */
export function syncAccountBackup(choice?: FirstSyncChoice): Promise<BackupResult> {
  if (running && !choice) return running;
  const run = runSync(choice).finally(() => { if (running === run) running = null; });
  running = run;
  return run;
}

async function runSync(choice?: FirstSyncChoice): Promise<BackupResult> {
  const account = await currentAccount();
  if (!account || account.anonymous) return { status: 'notSignedIn' };
  const userId = account.userId;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const local = buildAccountSnapshot();
    const base = await loadBase(userId);
    const remote = await pullBackup();

    if (!remote) {
      if ((await pushBackup(local, null)) === 'ok') {
        await saveBase(userId, local);
        return { status: 'saved', at: local.updatedAt };
      }
      continue; // another phone saved first
    }

    let merged: AccountSnapshot;
    if (base) {
      merged = { ...mergeSnapshots(base, local, remote.payload), version: 1, updatedAt: new Date().toISOString() };
    } else if (!hasRecords(local) || choice === 'useAccount') {
      merged = remote.payload;
    } else if (!hasRecords(remote.payload) || choice === 'usePhone') {
      merged = local;
    } else if (choice === 'merge') {
      // No common copy yet: records from both sides are kept; where the same record differs, the account's wins.
      merged = { ...mergeSnapshots(null, local, remote.payload), version: 1, updatedAt: new Date().toISOString() };
    } else {
      return {
        status: 'needsChoice',
        phonePets: local.pets.map((p) => p.name),
        accountPets: (remote.payload.pets ?? []).map((p) => p.name),
      };
    }

    if (deepEqual(content(merged), content(remote.payload))) {
      await saveBase(userId, remote.payload);
      if (!deepEqual(content(merged), content(local))) applyAccountSnapshot(remote.payload);
      return { status: 'saved', at: remote.updatedAt };
    }

    const toSave = { ...merged, updatedAt: new Date().toISOString() };
    if ((await pushBackup(toSave, remote.updatedAt)) === 'ok') {
      await saveBase(userId, toSave);
      if (!deepEqual(content(toSave), content(local))) applyAccountSnapshot(toSave);
      return { status: 'saved', at: toSave.updatedAt };
    }
  }
  throw new Error('BACKUP_CONFLICT');
}

// ── Photos (Pro) ────────────────────────────────────────────────────────────

const objectPath = (userId: string, name: string) =>
  `/storage/v1/object/pet-photos/${encodeURIComponent(userId)}/${encodeURIComponent(name)}`;

function mimeOf(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'heic' ? 'image/heic' : 'image/jpeg';
}

/** Asks the server whether this account has Pro right now (it also refreshes the server's record). */
export async function serverHasPro(): Promise<boolean> {
  try {
    const res = await fetch(supabaseUrl('/functions/v1/pro-status'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: '{}',
    });
    if (!res.ok) return false;
    return ((await res.json()) as { pro?: unknown }).pro === true;
  } catch {
    return false;
  }
}

export interface PhotoBackupResult {
  uploaded: number;
  failed: number;
  /** False when the server doesn't see Pro, so nothing was uploaded. */
  pro: boolean;
}

/** Uploads kept photos that aren't in the account yet. Needs Pro; skipped on the web. */
export async function backUpPhotos(): Promise<PhotoBackupResult> {
  const account = await currentAccount();
  if (Platform.OS === 'web' || !account || account.anonymous) return { uploaded: 0, failed: 0, pro: false };
  if (!(await serverHasPro())) return { uploaded: 0, failed: 0, pro: false };

  const done = new Set<string>(JSON.parse((await AsyncStorage.getItem(uploadedKey(account.userId))) ?? '[]') as string[]);
  const names = [...new Set(petPictureUris(usePetStore.getState().pets).map(photoFileName).filter((n): n is string => !!n))];
  let uploaded = 0;
  let failed = 0;
  const headers = await authHeaders();
  for (const name of names) {
    if (done.has(name)) continue;
    const file = localPhotoUri(name);
    const info = await FileSystem.getInfoAsync(file).catch(() => ({ exists: false }));
    if (!info.exists) continue;
    try {
      const res = await FileSystem.uploadAsync(supabaseUrl(objectPath(account.userId, name)), file, {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: { ...headers, 'Content-Type': mimeOf(name) },
      });
      // 409 / "Duplicate": already in the account.
      if ((res.status >= 200 && res.status < 300) || res.status === 409 || /Duplicate/i.test(res.body ?? '')) {
        done.add(name);
        uploaded++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }
  await AsyncStorage.setItem(uploadedKey(account.userId), JSON.stringify([...done])).catch(() => {});
  return { uploaded, failed, pro: true };
}

/** Downloads photos the records point at that this phone doesn't have (e.g. on a new phone). */
export async function restoreMissingPhotos(): Promise<number> {
  const account = await currentAccount();
  if (Platform.OS === 'web' || !account || account.anonymous || !FileSystem.documentDirectory) return 0;
  const names = [...new Set(petPictureUris(usePetStore.getState().pets).map(photoFileName).filter((n): n is string => !!n))];
  if (names.length === 0) return 0;
  await FileSystem.makeDirectoryAsync(localPhotoUri(''), { intermediates: true }).catch(() => {});
  const headers = await authHeaders();
  let restored = 0;
  for (const name of names) {
    const file = localPhotoUri(name);
    const info = await FileSystem.getInfoAsync(file).catch(() => ({ exists: true }));
    if (info.exists) continue;
    try {
      const url = supabaseUrl(`/storage/v1/object/authenticated/pet-photos/${encodeURIComponent(account.userId)}/${encodeURIComponent(name)}`);
      const res = await FileSystem.downloadAsync(url, file, { headers });
      if (res.status === 200) restored++;
      else await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});
    } catch {
      await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});
    }
  }
  return restored;
}

/** A backed-up photo has to be at least this old before it can be removed, so a photo another phone
 * just uploaded (whose record this phone hasn't pulled yet) is never removed by mistake. */
const PRUNE_MIN_AGE_MS = 60 * 60 * 1000;

async function listAccountPhotos(userId: string): Promise<Array<{ name: string; createdAt: string | null }>> {
  const headers = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  const out: Array<{ name: string; createdAt: string | null }> = [];
  for (let offset = 0; offset < 10000; offset += 100) {
    const res = await fetch(supabaseUrl('/storage/v1/object/list/pet-photos'), {
      method: 'POST', headers, body: JSON.stringify({ prefix: userId, limit: 100, offset }),
    });
    if (!res.ok) throw new Error(`PHOTO_LIST_FAILED (${res.status})`);
    const items = (await res.json()) as Array<{ name?: string; created_at?: string | null }>;
    for (const i of items) if (i.name) out.push({ name: i.name, createdAt: i.created_at ?? null });
    if (items.length < 100) break;
  }
  return out;
}

/**
 * Removes backed-up photos that no record points at any more (a photo deleted in the app, or the
 * pet it belonged to). Runs right after a sync, so the records already include other phones' changes.
 */
export async function pruneAccountPhotos(now: number = Date.now()): Promise<number> {
  const account = await currentAccount();
  if (Platform.OS === 'web' || !account || account.anonymous) return 0;
  const referenced = new Set(petPictureUris(usePetStore.getState().pets).map(photoFileName).filter((n): n is string => !!n));
  const stale = (await listAccountPhotos(account.userId)).filter((o) =>
    !referenced.has(o.name) && (!o.createdAt || now - Date.parse(o.createdAt) > PRUNE_MIN_AGE_MS));
  if (stale.length === 0) return 0;
  const res = await fetch(supabaseUrl('/storage/v1/object/pet-photos'), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ prefixes: stale.map((o) => `${account.userId}/${o.name}`) }),
  });
  if (!res.ok) throw new Error(`PHOTO_DELETE_FAILED (${res.status})`);
  const key = uploadedKey(account.userId);
  const done = new Set<string>(JSON.parse((await AsyncStorage.getItem(key)) ?? '[]') as string[]);
  stale.forEach((o) => done.delete(o.name));
  await AsyncStorage.setItem(key, JSON.stringify([...done])).catch(() => {});
  return stale.length;
}

/** Removes every backed-up photo of the signed-in account (used before deleting the account). */
export async function deleteAccountPhotos(userId: string): Promise<void> {
  const headers = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  for (let round = 0; round < 20; round++) {
    const list = await fetch(supabaseUrl('/storage/v1/object/list/pet-photos'), {
      method: 'POST', headers, body: JSON.stringify({ prefix: userId, limit: 100, offset: 0 }),
    });
    if (!list.ok) throw new Error(`PHOTO_LIST_FAILED (${list.status})`);
    const items = (await list.json()) as Array<{ name?: string }>;
    const names = items.map((i) => i.name).filter((n): n is string => !!n);
    if (names.length === 0) return;
    const del = await fetch(supabaseUrl('/storage/v1/object/pet-photos'), {
      method: 'DELETE', headers, body: JSON.stringify({ prefixes: names.map((n) => `${userId}/${n}`) }),
    });
    if (!del.ok) throw new Error(`PHOTO_DELETE_FAILED (${del.status})`);
  }
}

/** Deletes the account: backed-up photos first, then the account and its backup on the server. */
export async function deleteAccountOnServer(userId: string): Promise<void> {
  await deleteAccountPhotos(userId);
  const res = await fetch(supabaseUrl('/rest/v1/rpc/delete_my_account'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: '{}',
  });
  if (!res.ok || (await res.json()) !== 'ok') throw new Error(`ACCOUNT_DELETE_FAILED (${res.status})`);
  await forgetAccountBackupState(userId);
}
