import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import { PetListScreen } from '../screens/PetListScreen';
import { PetProfileScreen } from '../screens/PetProfileScreen';
import { AddEditPetScreen } from '../screens/AddEditPetScreen';
import { AddEditHealthEventScreen } from '../screens/AddEditHealthEventScreen';
import { WeightHistoryScreen } from '../screens/WeightHistoryScreen';
import { StatisticsScreen } from '../screens/StatisticsScreen';
import { GroomingScreen } from '../screens/GroomingScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { CalendarScreen } from '../screens/CalendarScreen';
import { MedicationsScreen } from '../screens/MedicationsScreen';
import { ActivityLogScreen } from '../screens/ActivityLogScreen';
import { BudgetScreen } from '../screens/BudgetScreen';
import { PhotoAlbumScreen } from '../screens/PhotoAlbumScreen';
import { PetPassportScreen } from '../screens/PetPassportScreen';
import { VetMapScreen } from '../screens/VetMapScreen';
import { InsuranceScreen } from '../screens/InsuranceScreen';
import { CareScheduleScreen } from '../screens/CareScheduleScreen';
import { NutritionScreen } from '../screens/NutritionScreen';
import { CompareScreen } from '../screens/CompareScreen';
import { AIAdviceScreen } from '../screens/AIAdviceScreen';
import { SymptomsScreen } from '../screens/SymptomsScreen';
import { ToxicGuideScreen } from '../screens/ToxicGuideScreen';
import { LostPetPosterScreen } from '../screens/LostPetPosterScreen';
import { FamilySyncScreen } from '../screens/FamilySyncScreen';
import { AccountScreen } from '../screens/AccountScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { VaccinePlanScreen } from '../screens/VaccinePlanScreen';
import { SuppliesScreen } from '../screens/SuppliesScreen';
import { FamilyLogScreen } from '../screens/FamilyLogScreen';
import { PetShareScreen } from '../screens/PetShareScreen';
import { ProScreen } from '../screens/ProScreen';
import { withAppFont } from '../theme/fonts';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { useOnboardingStore } from '../store/onboardingStore';
import { withTabBar } from './withTabBar';

const HomeTab = withTabBar(PetListScreen, 'PetList');
const FamilyLogTab = withTabBar(FamilyLogScreen, 'FamilyLog');
const SuppliesTab = withTabBar(SuppliesScreen, 'Supplies');
const SettingsTab = withTabBar(SettingsScreen, 'Settings');

export type ProReason = 'pets' | 'pdf' | 'ai' | 'scan' | 'family' | 'photos';

export type RootStackParamList = {
  Onboarding: undefined;
  PetList: undefined;
  PetProfile: { petId: string };
  AddEditPet: { petId?: string };
  AddEditHealthEvent: { petId: string; eventId?: string };
  WeightHistory: { petId: string };
  Statistics: { petId: string };
  Grooming: { petId: string };
  Settings: undefined;
  Calendar: { petId: string };
  Medications: { petId: string };
  ActivityLog: { petId: string };
  Budget: { petId: string };
  PhotoAlbum: { petId: string };
  PetPassport: { petId: string };
  VetMap: undefined;
  Insurance: undefined;
  CareSchedule: { petId: string };
  Nutrition: { petId: string };
  Compare: undefined;
  AIAdvice: { petId: string };
  Symptoms: { petId: string };
  ToxicGuide: { petId?: string };
  LostPetPoster: { petId: string };
  FamilySync: undefined;
  Account: undefined;
  VaccinePlan: { petId: string };
  Supplies: { petId?: string } | undefined;
  FamilyLog: undefined;
  PetShare: { petId: string };
  Pro: { reason?: ProReason } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const linking = {
  // petcare:// is the scheme from before the rename; old links keep working.
  prefixes: ['petvia://', 'petcare://'],
  config: {
    screens: {
      PetList: 'pets',
      PetProfile: 'pet/:petId',
      Settings: 'settings',
    },
  },
};

export const RootNavigator = () => {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const headerFont = withAppFont({ fontWeight: '600' }, language);
  const hasCompletedOnboarding = useOnboardingStore((s) => s.hasCompletedOnboarding);

  const mainScreenOptions = {
    headerStyle: { backgroundColor: colors.background },
    headerShadowVisible: false,
    headerTintColor: colors.text,
    headerTitleStyle: { fontFamily: headerFont.fontFamily, fontWeight: headerFont.fontWeight, fontSize: 19, color: colors.text },
    contentStyle: { backgroundColor: colors.background },
    animation: 'fade_from_bottom' as const,
  };

  return (
    <NavigationContainer linking={linking}>
      <Stack.Navigator>
        {!hasCompletedOnboarding ? (
          // ── Onboarding stack ───────────────────────────────────────────────
          <Stack.Screen
            name="Onboarding"
            component={OnboardingScreen}
            options={{
              headerShown: false,
              animation: 'fade',
              animationTypeForReplace: 'push',
            }}
          />
        ) : (
          // ── Main app stack ─────────────────────────────────────────────────
          <>
            <Stack.Screen
              name="PetList"
              component={HomeTab}
              options={{ ...mainScreenOptions, title: t('myPets'), headerShown: false }}
            />
            <Stack.Screen
              name="PetProfile"
              component={PetProfileScreen}
              options={{ ...mainScreenOptions, title: '' }}
            />
            <Stack.Screen
              name="AddEditPet"
              component={AddEditPetScreen}
              options={({ route }) => ({
                ...mainScreenOptions,
                title: route.params?.petId ? t('editPet') : t('addPet'),
              })}
            />
            <Stack.Screen
              name="AddEditHealthEvent"
              component={AddEditHealthEventScreen}
              options={({ route }) => ({
                ...mainScreenOptions,
                title: route.params?.eventId ? t('editEvent') : t('addHealthEvent'),
              })}
            />
            <Stack.Screen
              name="WeightHistory"
              component={WeightHistoryScreen}
              options={{ ...mainScreenOptions, title: t('weightHistory') }}
            />
            <Stack.Screen
              name="Statistics"
              component={StatisticsScreen}
              options={{ ...mainScreenOptions, title: t('statistics') }}
            />
            <Stack.Screen
              name="Grooming"
              component={GroomingScreen}
              options={{ ...mainScreenOptions, title: t('grooming') }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsTab}
              options={{ ...mainScreenOptions, title: t('settings') }}
            />
            <Stack.Screen
              name="Calendar"
              component={CalendarScreen}
              options={{ ...mainScreenOptions, title: t('healthCalendar') }}
            />
            <Stack.Screen
              name="Medications"
              component={MedicationsScreen}
              options={{ ...mainScreenOptions, title: t('medications') }}
            />
            <Stack.Screen
              name="ActivityLog"
              component={ActivityLogScreen}
              options={{ ...mainScreenOptions, title: t('activities') }}
            />
            <Stack.Screen
              name="Budget"
              component={BudgetScreen}
              options={{ ...mainScreenOptions, title: t('budget') }}
            />
            <Stack.Screen
              name="PhotoAlbum"
              component={PhotoAlbumScreen}
              options={{ ...mainScreenOptions, title: t('photos') }}
            />
            <Stack.Screen
              name="PetPassport"
              component={PetPassportScreen}
              options={{ ...mainScreenOptions, title: t('petPassport') }}
            />
            <Stack.Screen
              name="VetMap"
              component={VetMapScreen}
              options={{ ...mainScreenOptions, title: t('vetMap') }}
            />
            <Stack.Screen
              name="Insurance"
              component={InsuranceScreen}
              options={{ ...mainScreenOptions, title: t('insurance') }}
            />
            <Stack.Screen
              name="CareSchedule"
              component={CareScheduleScreen}
              options={{ ...mainScreenOptions, title: t('careSchedule') }}
            />
            <Stack.Screen
              name="Nutrition"
              component={NutritionScreen}
              options={{ ...mainScreenOptions, title: t('nutritionAnalysis') }}
            />
            <Stack.Screen
              name="Compare"
              component={CompareScreen}
              options={{ ...mainScreenOptions, title: t('compareTitle') }}
            />
            <Stack.Screen
              name="AIAdvice"
              component={AIAdviceScreen}
              options={{ ...mainScreenOptions, title: t('aiAdvice') }}
            />
            <Stack.Screen
              name="Symptoms"
              component={SymptomsScreen}
              options={{ ...mainScreenOptions, title: t('symptoms') }}
            />
            <Stack.Screen
              name="ToxicGuide"
              component={ToxicGuideScreen}
              options={{ ...mainScreenOptions, title: t('toxicGuide') }}
            />
            <Stack.Screen
              name="LostPetPoster"
              component={LostPetPosterScreen}
              options={{ ...mainScreenOptions, title: t('lostPetPoster') }}
            />
            <Stack.Screen
              name="FamilySync"
              component={FamilySyncScreen}
              options={{ ...mainScreenOptions, title: t('familySync') }}
            />
            <Stack.Screen
              name="Account"
              component={AccountScreen}
              options={{ ...mainScreenOptions, title: t('accTitle') }}
            />
            <Stack.Screen
              name="VaccinePlan"
              component={VaccinePlanScreen}
              options={{ ...mainScreenOptions, title: t('vaccinePlan') }}
            />
            <Stack.Screen
              name="Supplies"
              component={SuppliesTab}
              options={{ ...mainScreenOptions, title: t('stockTitle') }}
            />
            <Stack.Screen
              name="FamilyLog"
              component={FamilyLogTab}
              options={{ ...mainScreenOptions, title: t('familyLog') }}
            />
            <Stack.Screen
              name="PetShare"
              component={PetShareScreen}
              options={{ ...mainScreenOptions, title: t('shareCard') }}
            />
            <Stack.Screen
              name="Pro"
              component={ProScreen}
              options={{ ...mainScreenOptions, title: t('proTitle'), presentation: 'modal' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
