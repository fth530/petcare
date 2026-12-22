import { useCallback } from 'react';
import { useTranslation } from '../i18n';
import { Pet } from '../types/PetCare';
import { useHouseholdStore } from '../store/householdStore';
import { findRecentFeeding } from '../utils/familyLog';
import { confirmAction } from '../utils/confirm';

/**
 * Asks before logging a meal when the pet was fed in the last two hours, naming who fed it when
 * the meal came from someone else in the household. Returns true when the caller may log now,
 * false when it asked (and `proceed` runs if the person confirms).
 */
export function useFeedingGuard() {
  const { t } = useTranslation();
  const memberName = useHouseholdStore((s) => s.memberName);
  return useCallback((pet: Pet, _grams: number, proceed: () => void): boolean => {
    const recent = findRecentFeeding(pet);
    if (!recent) return true;
    const by = recent.log.by && recent.log.by !== memberName ? t('doubleFeedBy').replace('{name}', recent.log.by) : '';
    const msg = t('doubleFeedMsg')
      .replace('{pet}', pet.name)
      .replace('{minutes}', String(Math.max(recent.minutesAgo, 1)))
      .replace('{grams}', String(recent.log.amountGrams))
      .replace('{by}', by);
    confirmAction({ title: t('doubleFeedTitle'), message: msg, confirmLabel: t('addAnyway'), cancelLabel: t('cancel'), onConfirm: proceed });
    return false;
  }, [t, memberName]);
}
