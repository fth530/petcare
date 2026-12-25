# Petvia — Project Guide

# PetCare MVP — Project Guide

## Stack
- **Expo ~58** (New Architecture enabled) + **React Native 0.88** + **React 19.3**
- **TypeScript** strict mode — all files must pass `npx tsc --noEmit`
- **Zustand v5** for state + **AsyncStorage** for persistence
- **react-native-reanimated v4** for animations (native thread)
- **date-fns v4** for date formatting/parsing

## Architecture

```
src/
  components/   # Shared UI primitives (Button, Card, Avatar, ProgressBar, Typography, TextInput, AppSwitch, LineChart, ErrorBoundary; PetArt draws the pets, PetPanel is the home card)
  constants/    # Magic numbers and app-wide limits (FOOD_TARGET_GRAMS, WEIGHT_MAX_KG, etc.)
  context/      # ThemeContext (light / dark)
  i18n/         # 14 languages; useTranslation() gives t(), language, setLanguage
  navigation/   # RootNavigator — NativeStack with 25 screens
  screens/      # One file per screen
  services/     # Notifications, Gemini (via Supabase Edge Function), cloud sync, PDF, export, calendar
  store/        # petStore, householdStore, settingsStore, onboardingStore — Zustand persisted via AsyncStorage
  theme/        # colors, petTones (one pastel per pet), styling tokens; fonts.ts maps weights to Rubik
  types/        # Domain models (Pet, HealthEvent, Medication, ...)
  utils/        # dateUtils (formatLocalizedDate, formatAge)
  __tests__/    # Jest tests for store, services, components, screens and i18n
supabase/       # schema.sql (RLS) and Edge Functions
```

## Key Conventions

- All dates stored as ISO 8601 strings (`new Date().toISOString()`)
- IDs generated with `generateId()` in petStore (timestamp + random suffix)
- `hasHydrated` gate in `App.tsx`: the app starts empty (no sample data); after AsyncStorage rehydrates it only removes the old, untouched sample pet that earlier versions added
- All interactive elements must have `accessibilityLabel` and `accessibilityRole`
- New user-facing text goes in `src/i18n/translations.ts` for all 14 languages (a test checks every language has every key)
- Never put secrets in `EXPO_PUBLIC_` variables; they are compiled into the app
- Haptics calls must be fire-and-forget: `Haptics.impactAsync(...).catch(() => {})`
- `React.memo` on all shared components; `useMemo`/`useCallback` in screens for computed values

## Commands

```bash
npm test              # run Jest test suite
npm run test:coverage # run tests with coverage report
npm run lint          # ESLint (TypeScript + React + React Native rules)
npm run format        # Prettier format src/**
npx tsc --noEmit      # TypeScript type check
expo start            # start dev server
```

## Input Validation Rules

| Field        | Rule                                      |
|--------------|-------------------------------------------|
| Pet name     | Required, max 100 chars                   |
| Weight       | Optional, 0 – 1000 kg                     |
| Food amount  | Required in modal, 1 – 10000 g            |
| Dates        | YYYY-MM-DD, validated via regex + Date()  |

## Testing

Tests live in `src/__tests__/`. Run with `npm test`.

- `petStore.test.ts`: all store actions
- `components/`: Button, Avatar, TextInput
- `screens/`: one file per tested screen
- `services/`: notifications, Gemini, cloud sync, PDF, export
- `i18n/`: every language has every key, provider behaviour

CI (`.github/workflows/ci.yml`) runs `tsc --noEmit`, `npm run lint` and `npm test` on every push and pull request.

Mocks: `jest.setup.js` mocks AsyncStorage, expo-haptics, expo-image-picker, expo-notifications, react-native-reanimated, i18n and theme.
