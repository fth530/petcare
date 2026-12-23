import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { usePetStore } from '../store/petStore';
import { useSettingsStore } from '../store/settingsStore';
import { useTranslation } from '../i18n';
import {
  scheduleBirthdayReminders,
  scheduleMedicationReminders,
  scheduleVaccineReminders,
} from '../services/NotificationService';

/** Wait this long after the last change before re-planning, so typing in a form doesn't re-plan on every key. */
export const REMINDER_SYNC_DEBOUNCE_MS = 1500;

/**
 * Keeps scheduled reminders in step with the data.
 * Before this, vaccine and birthday reminders were only planned when the user flipped the switch
 * in Settings, so anything added later never got a reminder. Now every change to pets, and every
 * return to the app (which also rolls the one-off medication window forward), re-plans the reminders
 * that are switched on.
 */
export function useReminderSync(): void {
  const pets = usePetStore((s) => s.pets);
  const hasHydrated = usePetStore((s) => s.hasHydrated);
  const notifsEnabled = useSettingsStore((s) => s.notifsEnabled);
  const vaccineEnabled = useSettingsStore((s) => s.vaccineEnabled);
  const birthdayEnabled = useSettingsStore((s) => s.birthdayEnabled);
  const medicationEnabled = useSettingsStore((s) => s.medicationEnabled);
  const { language } = useTranslation();
  const [foregroundTick, setForegroundTick] = useState(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setForegroundTick((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!hasHydrated || !notifsEnabled) return;
    if (!vaccineEnabled && !birthdayEnabled && !medicationEnabled) return;
    const handle = setTimeout(() => {
      (async () => {
        if (vaccineEnabled) await scheduleVaccineReminders(pets, language);
        if (birthdayEnabled) await scheduleBirthdayReminders(pets, language);
        if (medicationEnabled) await scheduleMedicationReminders(pets, language);
      })().catch(() => {});
    }, REMINDER_SYNC_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [pets, hasHydrated, notifsEnabled, vaccineEnabled, birthdayEnabled, medicationEnabled, foregroundTick, language]);
}
