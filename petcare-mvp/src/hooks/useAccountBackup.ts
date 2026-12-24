import { useEffect } from 'react';
import { AppState } from 'react-native';
import { usePetStore } from '../store/petStore';
import { useAccountStore } from '../store/accountStore';
import { useProStore } from '../store/proStore';
import { currentAccount, isSupabaseConfigured } from '../services/SupabaseClient';
import { availableProviders } from '../services/AccountService';
import {
  backUpPhotos, FirstSyncChoice, lastBackupAt, pruneAccountPhotos, restoreMissingPhotos, syncAccountBackup,
} from '../services/AccountBackup';

const DEBOUNCE_MS = 8000;

/** Reads the account state and, when signed in, runs a backup. Safe to call any time. */
export async function refreshAccountAndBackup(choice?: FirstSyncChoice): Promise<void> {
  const store = useAccountStore.getState();
  const account = await currentAccount();
  store.set({ account, lastBackupAt: account ? await lastBackupAt(account.userId) : null });
  if (!account || account.anonymous) {
    store.set({ pendingChoice: null });
    return;
  }
  store.set({ syncing: true });
  try {
    const result = await syncAccountBackup(choice);
    if (result.status === 'needsChoice') {
      store.set({ pendingChoice: { phonePets: result.phonePets, accountPets: result.accountPets }, backupFailed: false });
      return;
    }
    if (result.status === 'saved') store.set({ lastBackupAt: result.at, pendingChoice: null, backupFailed: false });
    await restoreMissingPhotos().catch(() => 0);
    // A photo deleted in the app (or with its pet) leaves the cloud too, Pro or not.
    if (result.status === 'saved') await pruneAccountPhotos().catch(() => 0);
    if (useProStore.getState().isPro) await backUpPhotos().catch(() => null);
  } catch {
    // Offline or a server hiccup: the records stay on the phone and the next change tries again.
    store.set({ backupFailed: true });
  } finally {
    store.set({ syncing: false });
  }
}

/** Keeps the account backup running in the background: on launch, on return to the app and after changes. */
export function useAccountBackup(): void {
  const hydrated = usePetStore((s) => s.hasHydrated);
  useEffect(() => {
    if (!hydrated || !isSupabaseConfigured()) return;
    availableProviders().then((providers) => useAccountStore.getState().set({ providers })).catch(() => {});
    refreshAccountAndBackup().catch(() => {});

    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const s = useAccountStore.getState();
        if (s.account && !s.account.anonymous && !s.pendingChoice) refreshAccountAndBackup().catch(() => {});
      }, DEBOUNCE_MS);
    };
    const unsubscribe = usePetStore.subscribe((state, prev) => {
      if (state.pets !== prev.pets || state.supplies !== prev.supplies
        || state.insurancePolicies !== prev.insurancePolicies || state.savedVetClinics !== prev.savedVetClinics) schedule();
    });
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refreshAccountAndBackup().catch(() => {}); });
    return () => { unsubscribe(); sub.remove(); if (timer) clearTimeout(timer); };
  }, [hydrated]);
}
