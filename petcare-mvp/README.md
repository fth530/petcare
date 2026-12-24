# Petvia

**İlk derleme ve test rehberi (Türkçe):** [DERLEME-REHBERI.md](DERLEME-REHBERI.md) — Windows'ta Android APK, Mac olmadan TestFlight, satın alma denemesi.

A cross-platform pet-care companion built with Expo SDK 58, React Native 0.88 and TypeScript.

## Features

- **Pets:** profiles with photo, breed, weight, birthday, microchip, allergies, vet and emergency contact; compare pets side by side
- **Daily care:** food and water logging, weight history, grooming, activities, care schedule, nutrition analysis
- **Health:** vaccines and vet visits, medications with dose logging, symptoms, health calendar, pet passport and vet visit report (PDF)
- **Reminders:** feeding, vaccines, birthdays and medication dose times (local notifications)
- **Money:** budget and expenses, insurance policies
- **Safety:** toxic foods and plants guide, vet clinic finder, lost pet poster (PDF)
- **AI:** context-aware advice, symptom triage and vaccine card / receipt scanning with Gemini, plus offline smart rules when no backend is set up
- **Family sharing:** invite family members or pet sitters to a household and sync through Supabase
- **14 languages**, dark mode, onboarding

## Getting started

```bash
npm ci
npm run start    # Expo dev server
npm run ios      # iOS simulator
npm run android  # Android emulator
npm run web      # Web preview
```

Notifications, the calendar, the camera and printing need a device or simulator. Expo Go does not support local notifications, so use a development build to test reminders.

## Cloud sync and AI (optional)

Without a backend the app works fully offline: household mode stays on the device and the AI screens use built-in rules.

To turn on cloud sync and Gemini:

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
2. In **Authentication → Sign In / Providers**, turn on **Allow anonymous sign-ins**. Each install signs in anonymously, and only members of a household can read or change it.
3. Deploy the AI proxy, which keeps the Gemini key on the server:
   ```bash
   supabase secrets set GEMINI_API_KEY=your-key
   supabase functions deploy gemini-proxy
   ```
4. Run [`supabase/ai_quota.sql`](supabase/ai_quota.sql). It holds the AI allowance: 3 requests a month on the free plan, 200 a month and 30 a day on Pro, and at most 500 free requests a day across all users. Reading documents is Pro only.
5. To let the server see who has Pro, add the RevenueCat **secret** API key (`sk_...`, RevenueCat → Project settings → API keys) as the `REVENUECAT_SECRET_KEY` secret. Without it everyone gets the free allowance.
6. Optional accounts and backup: run [`supabase/accounts.sql`](supabase/accounts.sql), deploy the `pro-status` function, switch on Apple and Google under **Authentication → Sign In / Providers** and turn on **Allow manual linking**. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` for the build. Until then the sign-in buttons stay hidden.
7. Copy `.env.example` to `.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

Never put an API key in an `EXPO_PUBLIC_` variable: those values are compiled into the app and anyone can read them.

### Pet share cards

A share card gives a vet or sitter a read-only page about one pet, by link or QR code. The owner picks what goes on it, the link stops working when it expires (1 hour, 1 day or 7 days, at most 30) and can be closed at any time. The database keeps only a hash of each link's token.

1. Run the latest `supabase/schema.sql` (it adds `pet_shares` and three functions).
2. Fill in `share-viewer/config.js` with the Supabase URL and anon key, and host the `share-viewer/` folder on any static host (GitHub Pages, Netlify, Vercel). If your Supabase project uses a custom domain, add it to `connect-src` in `share-viewer/index.html`.
3. Put the hosted page's `https://` address in `EXPO_PUBLIC_SHARE_VIEWER_URL`.

`supabase/tests/pet_shares.check.mjs` checks the database rules against an in-memory Postgres; see the comment at its top.

## Project layout

```
src/
  components/   Reusable UI primitives (Button, Card, Avatar, TextInput, ProgressBar, Typography, LineChart, ErrorBoundary)
  constants/    App-wide limits
  context/      Theme (light / dark)
  i18n/         Translations for 14 languages and the useTranslation hook
  navigation/   RootNavigator (native stack)
  screens/      25 screens
  services/     Notifications, Gemini, cloud sync, PDF, export, calendar
  store/        Zustand stores persisted to AsyncStorage
  theme/        Colors, typography, spacing tokens
  types/        Domain models
  utils/        Date helpers
  __tests__/    Jest tests
supabase/
  schema.sql    Tables, row-level security and functions
  ai_quota.sql  AI allowance counters (free and Pro)
  accounts.sql  Account backups, photo backup storage, account deletion
  share_cleanup.sql  Deletes revoked and expired share cards (daily pg_cron job)
  functions/    Edge Functions (gemini-proxy, pro-status)
```

## Checks

```bash
npx tsc --noEmit   # type check
npm run lint       # ESLint
npm test           # Jest
```

The same checks run on every push and pull request (`.github/workflows/ci.yml`). `pre-commit-checks.sh` runs the type check and tests locally.

## Notes

- Dates are stored as ISO 8601 strings.
- The app starts empty, with no sample data. An untouched sample pet left by an older version is removed once saved data has loaded; one the user has added records to is kept.
- New Architecture is enabled (`newArchEnabled: true` in `app.json`).
