import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ShareSection } from '../services/PetShareService';

/** A card this phone created. The token stays here so the owner can show the QR again or revoke it. */
export interface PetShareRecord {
  token: string;
  petId: string;
  petName: string;
  sections: ShareSection[];
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
}

interface ShareStore {
  shares: PetShareRecord[];
  addShare: (share: PetShareRecord) => void;
  markRevoked: (token: string) => void;
  /** Drops cards that ended more than a week ago. */
  prune: (now?: Date) => void;
}

export const useShareStore = create<ShareStore>()(
  persist(
    (set) => ({
      shares: [],
      addShare: (share) => set((s) => ({ shares: [share, ...s.shares] })),
      markRevoked: (token) => set((s) => ({
        shares: s.shares.map((x) => (x.token === token ? { ...x, revokedAt: new Date().toISOString() } : x)),
      })),
      prune: (now = new Date()) => set((s) => ({
        shares: s.shares.filter((x) => {
          const end = x.revokedAt ?? x.expiresAt;
          return new Date(end).getTime() > now.getTime() - 7 * 86400000;
        }),
      })),
    }),
    { name: 'petcare-shares', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
