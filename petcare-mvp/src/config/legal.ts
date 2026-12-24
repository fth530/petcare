/**
 * Addresses of the owner's own legal pages, from the build settings. Each stays null until it is set,
 * so no link shows to a page that isn't live yet.
 *
 * - EXPO_PUBLIC_PRIVACY_URL: the privacy policy in English, used for every language without its own page.
 * - EXPO_PUBLIC_PRIVACY_URL_TR: the Turkish policy, used when the app is in Turkish (optional).
 * - EXPO_PUBLIC_SUPPORT_URL: the support page (optional).
 * - EXPO_PUBLIC_TERMS_URL: the owner's own terms; on iOS, Apple's standard terms are used without it.
 */
export const APPLE_STANDARD_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

const env = (v: string | undefined): string | null => {
  const s = (v ?? '').trim();
  return /^https:\/\//i.test(s) ? s : null;
};

export function privacyPolicyUrl(language: string = 'en'): string | null {
  const tr = language === 'tr' ? env(process.env.EXPO_PUBLIC_PRIVACY_URL_TR) : null;
  return tr ?? env(process.env.EXPO_PUBLIC_PRIVACY_URL);
}

export function supportUrl(): string | null {
  return env(process.env.EXPO_PUBLIC_SUPPORT_URL);
}

export function termsUrl(os: string): string | null {
  return env(process.env.EXPO_PUBLIC_TERMS_URL) ?? (os === 'ios' ? APPLE_STANDARD_EULA : null);
}
