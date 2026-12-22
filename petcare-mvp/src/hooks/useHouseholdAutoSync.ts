import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { usePetStore } from '../store/petStore';
import { useHouseholdStore } from '../store/householdStore';
import { isCloudSyncConfigured } from '../services/CloudSyncService';
import { runHouseholdSync } from '../services/HouseholdSnapshot';

/** Wait after the last local change before saving, so a burst of taps becomes one save. */
export const AUTO_PUSH_DEBOUNCE_MS = 4000;
/** While the app is open, look for family members' changes this often. */
export const AUTO_PULL_INTERVAL_MS = 60000;

/**
 * Keeps a household in step without the Sync buttons: local changes are saved a few seconds after
 * they happen, and family members' changes are pulled when the app comes to the front and every
 * minute while it is open. Does nothing outside a household or without cloud settings.
 */
export function useHouseholdAutoSync(): void {
  const householdCode = useHouseholdStore((s) => s.householdCode);
  const pets = usePetStore((s) => s.pets);
  const supplies = usePetStore((s) => s.supplies);
  const hasHydrated = usePetStore((s) => s.hasHydrated);
  const busy = useRef(false);
  const lastApplied = useRef<unknown>(null);
  const enabled = Boolean(householdCode) && hasHydrated && isCloudSyncConfigured();

  const run = async (push: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await runHouseholdSync(push);
    } catch {
      // Offline or a conflict that didn't settle: the next change or pull tries again.
    } finally {
      // Remember what is on screen now, so applying the merge doesn't count as a new local change.
      const state = usePetStore.getState();
      lastApplied.current = { pets: state.pets, supplies: state.supplies };
      busy.current = false;
    }
  };

  // Save local changes.
  useEffect(() => {
    if (!enabled) return;
    const applied = lastApplied.current as { pets: unknown; supplies: unknown } | null;
    if (applied && applied.pets === pets && applied.supplies === supplies) return;
    const handle = setTimeout(() => { run(true); }, AUTO_PUSH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, pets, supplies]);

  // Pull on foreground and on a timer.
  useEffect(() => {
    if (!enabled) return;
    run(false);
    const timer = setInterval(() => { if (AppState.currentState !== 'background') run(false); }, AUTO_PULL_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') run(false); });
    return () => { clearInterval(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, householdCode]);
}
