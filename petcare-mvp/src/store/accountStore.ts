import { create } from 'zustand';
import type { AccountInfo, AccountProvider } from '../services/SupabaseClient';

/** What the app knows right now about the optional account. Not saved: it is read again on launch. */
interface AccountState {
  account: AccountInfo | null;
  providers: AccountProvider[];
  lastBackupAt: string | null;
  syncing: boolean;
  /** Set when the phone and the account both have records and the person hasn't chosen yet. */
  pendingChoice: { phonePets: string[]; accountPets: string[] } | null;
  backupFailed: boolean;
  set: (patch: Partial<Omit<AccountState, 'set'>>) => void;
}

export const useAccountStore = create<AccountState>()((set) => ({
  account: null,
  providers: [],
  lastBackupAt: null,
  syncing: false,
  pendingChoice: null,
  backupFailed: false,
  set: (patch) => set(patch),
}));

/** True when signed in with Google or Apple (not an anonymous install). */
export const useSignedInAccount = () => useAccountStore((s) => (s.account && !s.account.anonymous ? s.account : null));
