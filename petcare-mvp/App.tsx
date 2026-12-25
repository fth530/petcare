import React, { useEffect } from 'react';
import { RootNavigator } from './src/navigation/RootNavigator';
import { usePetStore } from './src/store/petStore';
import { useOnboardingStore } from './src/store/onboardingStore';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { fontAssets } from './src/theme/fonts';
import { StatusBar } from 'expo-status-bar';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { I18nProvider } from './src/i18n';
import { useReminderSync } from './src/hooks/useReminderSync';
import { useHouseholdAutoSync } from './src/hooks/useHouseholdAutoSync';
import { useProSync } from './src/hooks/useProSync';
import { useAccountBackup } from './src/hooks/useAccountBackup';
import { installWebAlert } from './src/utils/webAlert';

installWebAlert();
// The splash stays up until the fonts are in, so there is no blank frame in between.
SplashScreen.preventAutoHideAsync().catch(() => {});

function AppInner() {
  const petHasHydrated = usePetStore((state) => state.hasHydrated);
  const removeUntouchedDemoPet = usePetStore((state) => state.removeUntouchedDemoPet);
  const migrateCatFoodTargets = usePetStore((state) => state.migrateCatFoodTargets);
  const { isDark } = useTheme();
  const hasCompletedOnboarding = useOnboardingStore((s) => s.hasCompletedOnboarding);
  useReminderSync();
  useHouseholdAutoSync();
  useProSync();
  useAccountBackup();

  useEffect(() => {
    // Older versions filled an empty app with a sample pet; take it away unless it was used.
    if (petHasHydrated) {
      removeUntouchedDemoPet();
      migrateCatFoodTargets();
    }
  }, [petHasHydrated, removeUntouchedDemoPet, migrateCatFoodTargets]);

  if (!hasCompletedOnboarding) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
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
  // A failed font load must not keep anyone out; the app then runs with the phone's own font.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const ready = fontsLoaded || Boolean(fontError);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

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
