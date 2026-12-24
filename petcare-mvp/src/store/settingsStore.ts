import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Bump when what the AI features send changes, so people are asked again. */
export const AI_CONSENT_VERSION = 1;

export interface AiConsent {
  version: number;
  /** When the person agreed (ISO). */
  at: string;
}

interface SettingsStore {
  /** Permission to send pet details to Google Gemini; null until given. */
  aiConsent: AiConsent | null;
  setAiConsent: (consent: AiConsent | null) => void;
  notifsEnabled: boolean;
  feedingEnabled: boolean;
  vaccineEnabled: boolean;
  birthdayEnabled: boolean;
  medicationEnabled: boolean;
  setNotifsEnabled: (value: boolean) => void;
  setFeedingEnabled: (value: boolean) => void;
  setVaccineEnabled: (value: boolean) => void;
  setBirthdayEnabled: (value: boolean) => void;
  setMedicationEnabled: (value: boolean) => void;
  resetNotificationSettings: () => void;
}

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      aiConsent: null,
      setAiConsent: (aiConsent) => set({ aiConsent }),
      notifsEnabled: false,
      feedingEnabled: false,
      vaccineEnabled: false,
      birthdayEnabled: false,
      medicationEnabled: false,
      setNotifsEnabled: (notifsEnabled) => set({ notifsEnabled }),
      setFeedingEnabled: (feedingEnabled) => set({ feedingEnabled }),
      setVaccineEnabled: (vaccineEnabled) => set({ vaccineEnabled }),
      setBirthdayEnabled: (birthdayEnabled) => set({ birthdayEnabled }),
      setMedicationEnabled: (medicationEnabled) => set({ medicationEnabled }),
      resetNotificationSettings: () =>
        set({
          notifsEnabled: false,
          feedingEnabled: false,
          vaccineEnabled: false,
          birthdayEnabled: false,
          medicationEnabled: false,
        }),
    }),
    {
      name: 'petcare-settings',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

/** True when the person has agreed to the current AI data notice. */
export function hasAiConsent(): boolean {
  return useSettingsStore.getState().aiConsent?.version === AI_CONSENT_VERSION;
}
