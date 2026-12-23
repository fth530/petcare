import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getProStatus, initPurchases } from '../services/PurchaseService';
import { useProStore } from '../store/proStore';

/** Sets up purchases once and keeps the saved Pro state in step with the store. */
export function useProSync(): void {
  const setFromStore = useProStore((s) => s.setFromStore);
  useEffect(() => {
    if (!initPurchases(setFromStore)) return;
    const refresh = () => { getProStatus().then((st) => { if (st) setFromStore(st); }).catch(() => {}); };
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, [setFromStore]);
}

/** Whether Pro is on right now, from the store's last answer. */
export function useIsPro(): boolean {
  const isPro = useProStore((s) => s.isPro);
  const expiresAt = useProStore((s) => s.expiresAt);
  if (!isPro) return false;
  return !expiresAt || new Date(expiresAt).getTime() > Date.now();
}
