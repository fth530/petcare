import React, { useEffect } from 'react';
import { RootNavigator } from './src/navigation/RootNavigator';
import { usePetStore } from './src/store/petStore';
import { useOnboardingStore } from './src/store/onboardingStore';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { I18nProvider, useTranslation } from './src/i18n';
import { useReminderSync } from './src/hooks/useReminderSync';
import { useHouseholdAutoSync } from './src/hooks/useHouseholdAutoSync';

function AppInner() {
  const petHasHydrated = usePetStore((state) => state.hasHydrated);
  const loadMockDataIfEmpty = usePetStore((state) => state.loadMockDataIfEmpty);
  const localizeDemoData = usePetStore((state) => state.localizeDemoData);
  const { isDark } = useTheme();
  const { t, language } = useTranslation();
  const hasCompletedOnboarding = useOnboardingStore((s) => s.hasCompletedOnboarding);
  useReminderSync();
  useHouseholdAutoSync();

  useEffect(() => {
    if (petHasHydrated) loadMockDataIfEmpty();
  }, [petHasHydrated, loadMockDataIfEmpty]);

  // Sample entries follow the app language until the user edits them.
  useEffect(() => {
    if (petHasHydrated) localizeDemoData(t);
  }, [petHasHydrated, language, t, localizeDemoData]);

  if (!hasCompletedOnboarding) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <OnboardingScreen />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <RootNavigator />
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <I18nProvider>
          <AppInner />
        </I18nProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
