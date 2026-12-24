import { Platform } from 'react-native';
import {
  AccountInfo,
  AccountProvider,
  currentAccount,
  fetchEnabledProviders,
  isSupabaseConfigured,
  signInWithIdToken,
  signOutAccount,
  getSupabaseUserId,
} from './SupabaseClient';
import { linkPurchasesUser } from './PurchaseService';
import { deleteAccountOnServer, forgetAccountBackupState } from './AccountBackup';

/**
 * Optional sign-in with Google or Apple, for automatic backup.
 *
 * Buttons only show once everything a sign-in needs is in place: the client ids built into the app
 * and the provider switched on in Supabase. On iPhone, Google only shows together with Apple, as
 * App Store review asks for an equally private option next to it. Nothing shows on the web.
 */

type AppleModule = typeof import('expo-apple-authentication');
type CryptoModule = typeof import('expo-crypto');
type GoogleModule = typeof import('@react-native-google-signin/google-signin');

function load<T>(get: () => T): T | null {
  try {
    return get();
  } catch {
    return null; // the native module isn't in this build (Expo Go, tests, the web)
  }
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const apple = () => load<AppleModule>(() => require('expo-apple-authentication'));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const crypto = () => load<CryptoModule>(() => require('expo-crypto'));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const google = () => load<GoogleModule>(() => require('@react-native-google-signin/google-signin'));

const env = (v: string | undefined) => (v ?? '').trim();

function googleClientIds(): { webClientId: string; iosClientId: string } | null {
  const webClientId = env(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);
  const iosClientId = env(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  if (!webClientId) return null;
  if (Platform.OS === 'ios' && !iosClientId) return null;
  return { webClientId, iosClientId };
}

/** Sign-in options that work on this phone right now, in the order to show them. */
export async function availableProviders(): Promise<AccountProvider[]> {
  if (Platform.OS === 'web' || !isSupabaseConfigured()) return [];
  const server = await fetchEnabledProviders();
  const googleReady = server.google && !!googleClientIds() && !!google();
  if (Platform.OS === 'ios') {
    const a = apple();
    const appleReady = server.apple && !!a && (await a.isAvailableAsync().catch(() => false));
    if (!appleReady) return [];
    return googleReady ? ['apple', 'google'] : ['apple'];
  }
  return googleReady ? ['google'] : [];
}

export type SignInOutcome =
  | { status: 'signedIn'; account: AccountInfo; switched: boolean }
  | { status: 'cancelled' }
  | { status: 'failed' };

async function randomNonce(): Promise<{ raw: string; hashed: string } | null> {
  const c = crypto();
  if (!c) return null;
  const raw = Array.from(c.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  const hashed = await c.digestStringAsync(c.CryptoDigestAlgorithm.SHA256, raw);
  return { raw, hashed };
}

async function appleIdToken(): Promise<{ token: string; nonce: string } | 'cancelled' | null> {
  const a = apple();
  const nonce = await randomNonce();
  if (!a || !nonce) return null;
  try {
    const cred = await a.signInAsync({
      requestedScopes: [a.AppleAuthenticationScope.EMAIL],
      nonce: nonce.hashed,
    });
    return cred.identityToken ? { token: cred.identityToken, nonce: nonce.raw } : null;
  } catch (e) {
    return (e as { code?: string })?.code === 'ERR_REQUEST_CANCELED' ? 'cancelled' : null;
  }
}

async function googleIdToken(): Promise<{ token: string } | 'cancelled' | null> {
  const g = google();
  const ids = googleClientIds();
  if (!g || !ids) return null;
  try {
    g.GoogleSignin.configure({ webClientId: ids.webClientId, ...(ids.iosClientId ? { iosClientId: ids.iosClientId } : {}) });
    if (Platform.OS === 'android') await g.GoogleSignin.hasPlayServices();
    const res = await g.GoogleSignin.signIn();
    if (g.isSuccessResponse(res)) return res.data.idToken ? { token: res.data.idToken } : null;
    return 'cancelled';
  } catch (e) {
    return g.isErrorWithCode(e) && e.code === g.statusCodes.SIGN_IN_CANCELLED ? 'cancelled' : null;
  }
}

/** Signs in with Google or Apple and ties purchases to the account. */
export async function signInWith(provider: AccountProvider): Promise<SignInOutcome> {
  const got = provider === 'apple' ? await appleIdToken() : await googleIdToken();
  if (got === 'cancelled') return { status: 'cancelled' };
  if (!got) return { status: 'failed' };
  try {
    const nonce = 'nonce' in got && typeof got.nonce === 'string' ? got.nonce : undefined;
    const result = await signInWithIdToken(provider, got.token, nonce);
    await linkPurchasesUser(result.account.userId);
    return { status: 'signedIn', account: result.account, switched: result.status === 'switched' };
  } catch {
    return { status: 'failed' };
  }
}

async function forgetProviderSession(): Promise<void> {
  const g = google();
  if (g && googleClientIds()) await g.GoogleSignin.signOut().catch(() => {});
}

/** Signs out. This phone keeps its records; backup stops until someone signs in again. */
export async function signOut(): Promise<void> {
  const account = await currentAccount();
  await signOutAccount();
  await forgetProviderSession();
  if (account) await forgetAccountBackupState(account.userId);
  // Back to a fresh anonymous install, with purchases tied to it.
  const id = await getSupabaseUserId().catch(() => null);
  if (id) await linkPurchasesUser(id);
}

/** Deletes the account and its backup and photos on the server, then signs this phone out. */
export async function deleteAccount(): Promise<void> {
  const account = await currentAccount();
  if (!account || account.anonymous) throw new Error('NOT_SIGNED_IN');
  await deleteAccountOnServer(account.userId);
  const g = google();
  if (g && googleClientIds()) await g.GoogleSignin.revokeAccess().catch(() => {});
  await signOutAccount();
  await forgetProviderSession();
  const id = await getSupabaseUserId().catch(() => null);
  if (id) await linkPurchasesUser(id);
}
