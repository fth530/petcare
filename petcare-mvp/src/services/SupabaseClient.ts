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

/** Reads the user id (the token's `sub`) from an access token, or null if it can't be read. */
export function userIdFromToken(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload || typeof atob !== 'function') return null;
  try {
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as { sub?: unknown };
    return typeof claims.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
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
