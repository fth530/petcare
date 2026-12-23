import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ProStatus } from '../services/PurchaseService';

/** Free plan: one pet. Pets that already exist are never locked, whatever the plan. */
export const FREE_PET_LIMIT = 1;

interface ProState {
  /** Last answer from the store. Only the purchase service writes it. */
  isPro: boolean;
  expiresAt: string | null;
  willRenew: boolean;
  checkedAt: string | null;
  setFromStore: (status: ProStatus) => void;
}

export const useProStore = create<ProState>()(
  persist(
    (set) => ({
      isPro: false,
      expiresAt: null,
      willRenew: false,
      checkedAt: null,
      setFromStore: (status) => set({ ...status, checkedAt: new Date().toISOString() }),
    }),
    { name: 'petcare-pro', storage: createJSONStorage(() => AsyncStorage) }
  )
);

/**
 * Pro as the app should treat it right now. The saved answer is only trusted until its period
 * ends, so a lapsed subscription that the store hasn't been asked about yet doesn't stay Pro.
 */
export function proActive(s: Pick<ProState, 'isPro' | 'expiresAt'>, now: Date = new Date()): boolean {
  if (!s.isPro) return false;
  if (!s.expiresAt) return true; // lifetime
  return new Date(s.expiresAt).getTime() > now.getTime();
}

/** A new pet can be added on Pro, or while the free plan's one place is still empty. */
export function canAddPet(petCount: number, isPro: boolean): boolean {
  return isPro || petCount < FREE_PET_LIMIT;
}
