import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface SettingsStore {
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
