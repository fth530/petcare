import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Minimal Supabase client (REST, no SDK) shared by cloud sync and the AI proxy.
 *
 * Every device signs in anonymously (Supabase "Anonymous Sign-Ins") and sends its own access token,
 * so row-level security can tie data to the household members who joined it. The anon key alone
 * no longer reads or writes anything.
 */

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** Unix seconds */
  expiresAt: number;
}

const SESSION_KEY = 'petcare-supabase-session';
const EXPIRY_MARGIN_SECONDS = 60;

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;
  if (!url.startsWith('https://')) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL must use HTTPS.');
  }
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  try {
    return getSupabaseConfig() !== null;
  } catch {
    return false;
  }
}

function requireConfig(): SupabaseConfig {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error('CLOUD_NOT_CONFIGURED');
  return cfg;
}

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
}

function toSession(data: AuthResponse): StoredSession {
  if (!data.access_token || !data.refresh_token) throw new Error('AUTH_FAILED');
  const expiresAt = data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600);
  return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt };
}

/** In-memory copy so each request doesn't hit storage. */
let memorySession: StoredSession | null = null;

async function readSession(): Promise<StoredSession | null> {
  if (memorySession) return memorySession;
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    return parsed?.accessToken && parsed?.refreshToken ? parsed : null;
  } catch {
    return null;
  }
}

async function writeSession(session: StoredSession): Promise<void> {
  memorySession = session;
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session)).catch(() => {});
}

export async function clearSupabaseSession(): Promise<void> {
  memorySession = null;
  await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
}

async function authRequest(cfg: SupabaseConfig, path: string, body: Record<string, unknown>): Promise<StoredSession> {
  const response = await fetch(`${cfg.url}/auth/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`AUTH_FAILED (${response.status})`);
  return toSession((await response.json()) as AuthResponse);
}

let inFlight: Promise<string> | null = null;

/** Returns a valid access token, refreshing it or signing in anonymously when needed. */
export async function getAccessToken(): Promise<string> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const cfg = requireConfig();
    const now = Math.floor(Date.now() / 1000);
    const stored = await readSession();
    if (stored && stored.expiresAt - EXPIRY_MARGIN_SECONDS > now) return stored.accessToken;

    let session: StoredSession | null = null;
    if (stored) {
      try {
        session = await authRequest(cfg, 'token?grant_type=refresh_token', { refresh_token: stored.refreshToken });
      } catch {
        session = null; // refresh token revoked or expired: start a new anonymous session
      }
    }
    if (!session) session = await authRequest(cfg, 'signup', {});
    await writeSession(session);
    return session.accessToken;
  })();
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

interface TokenClaims {
  sub?: unknown;
  email?: unknown;
  is_anonymous?: unknown;
  app_metadata?: { provider?: unknown; providers?: unknown };
}

function claimsOf(token: string): TokenClaims | null {
  const payload = token.split('.')[1];
  if (!payload || typeof atob !== 'function') return null;
  try {
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as TokenClaims;
  } catch {
    return null;
  }
}

/** Reads the user id (the token's `sub`) from an access token, or null if it can't be read. */
export function userIdFromToken(token: string): string | null {
  const claims = claimsOf(token);
  return typeof claims?.sub === 'string' ? claims.sub : null;
}

export type AccountProvider = 'google' | 'apple';

/** Who this install is signed in as: an anonymous install, or a Google / Apple account. */
export interface AccountInfo {
  userId: string;
  anonymous: boolean;
  email?: string;
  provider?: AccountProvider;
}

export function accountFromToken(token: string): AccountInfo | null {
  const claims = claimsOf(token);
  if (!claims || typeof claims.sub !== 'string') return null;
  const providers = Array.isArray(claims.app_metadata?.providers) ? (claims.app_metadata?.providers as unknown[]) : [];
  const provider = providers.includes('apple') ? 'apple' : providers.includes('google') ? 'google' : undefined;
  return {
    userId: claims.sub,
    anonymous: claims.is_anonymous === true,
    email: typeof claims.email === 'string' && claims.email ? claims.email : undefined,
    provider,
  };
}

/** The saved session's account, without signing in or refreshing. Null when there is none. */
export async function currentAccount(): Promise<AccountInfo | null> {
  const stored = await readSession();
  return stored ? accountFromToken(stored.accessToken) : null;
}

/** Which sign-in providers are switched on in the Supabase project. */
export async function fetchEnabledProviders(): Promise<Record<AccountProvider, boolean>> {
  const off = { google: false, apple: false };
  const cfg = getSupabaseConfig();
  if (!cfg) return off;
  try {
    const res = await fetch(`${cfg.url}/auth/v1/settings`, { headers: { apikey: cfg.anonKey } });
    if (!res.ok) return off;
    const data = (await res.json()) as { external?: Record<string, unknown> };
    return { google: data.external?.google === true, apple: data.external?.apple === true };
  } catch {
    return off;
  }
}

export type IdTokenSignIn =
  /** The provider was added to this install's user: same user id, everything carries on. */
  | { status: 'linked'; account: AccountInfo }
  /** That Google / Apple account already belongs to a Petvia account (another phone): now signed in to it. */
  | { status: 'switched'; account: AccountInfo; previousUserId: string | null };

/**
 * Signs in with a Google or Apple ID token. First it tries to add the identity to the current
 * (anonymous) user, which keeps the user id; if the identity already has an account, it signs in
 * to that account instead.
 */
export async function signInWithIdToken(
  provider: AccountProvider,
  idToken: string,
  nonce?: string,
): Promise<IdTokenSignIn> {
  const cfg = requireConfig();
  const previous = await currentAccount();
  const body = { provider, id_token: idToken, ...(nonce ? { nonce } : {}) };

  const current = await getAccessToken();
  const linkRes = await fetch(`${cfg.url}/auth/v1/token?grant_type=id_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: `Bearer ${current}` },
    body: JSON.stringify({ ...body, link_identity: true }),
  });
  if (linkRes.ok) {
    const session = toSession((await linkRes.json()) as AuthResponse);
    await writeSession(session);
    const account = accountFromToken(session.accessToken);
    if (!account) throw new Error('AUTH_FAILED');
    return { status: 'linked', account };
  }

  let code = '';
  try {
    const err = (await linkRes.json()) as { error_code?: string; code?: string };
    code = err.error_code ?? err.code ?? '';
  } catch {
    code = '';
  }
  if (code !== 'identity_already_exists') throw new Error(`AUTH_FAILED (${code || linkRes.status})`);

  const session = await authRequest(cfg, 'token?grant_type=id_token', body);
  await writeSession(session);
  const account = accountFromToken(session.accessToken);
  if (!account) throw new Error('AUTH_FAILED');
  return { status: 'switched', account, previousUserId: previous?.userId ?? null };
}

/** Signs this install out of its account. The next request starts a fresh anonymous session. */
export async function signOutAccount(): Promise<void> {
  const cfg = getSupabaseConfig();
  const stored = await readSession();
  if (cfg && stored) {
    await fetch(`${cfg.url}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: cfg.anonKey, Authorization: `Bearer ${stored.accessToken}` },
    }).catch(() => {});
  }
  await clearSupabaseSession();
}

/** The signed-in (anonymous) user's id, signing in first if needed. */
export async function getSupabaseUserId(): Promise<string | null> {
  return userIdFromToken(await getAccessToken());
}

/** Headers for an authenticated request as the signed-in (anonymous) user. */
export async function authHeaders(): Promise<Record<string, string>> {
  const cfg = requireConfig();
  const token = await getAccessToken();
  return { apikey: cfg.anonKey, Authorization: `Bearer ${token}` };
}

export function supabaseUrl(path: string): string {
  return `${requireConfig().url}${path}`;
}
