// Supabase Edge Function: tells the app whether the signed-in user has Pro, and refreshes the
// server's record of it (pro_status) from RevenueCat. Photo backup uploads check that record, so the
// app calls this just before backing up photos.
//
// Uses the REVENUECAT_SECRET_KEY secret. Without it the answer is always "not Pro".

const PRO_ENTITLEMENT = 'pro';
const PRO_CACHE_MS = 15 * 60 * 1000;
const FREE_CACHE_MS = 60 * 1000;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** The caller's user id from the access token. The gateway has already checked its signature. */
function callerId(req: Request): string | null {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: string; role?: string };
    return claims.role === 'authenticated' && typeof claims.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

async function restTable(path: string, init: RequestInit = {}): Promise<Response> {
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}`, ...(init.headers ?? {}) },
  });
}

/** True when RevenueCat says the user has the Pro entitlement right now. */
async function isPro(userId: string): Promise<boolean> {
  try {
    const cached = await restTable(`pro_status?user_id=eq.${userId}&select=is_pro,expires_at,checked_at`);
    const rows = cached.ok ? ((await cached.json()) as Array<{ is_pro: boolean; expires_at: string | null; checked_at: string }>) : [];
    const row = rows[0];
    if (row && Date.now() - Date.parse(row.checked_at) < (row.is_pro ? PRO_CACHE_MS : FREE_CACHE_MS)) {
      return row.is_pro && (!row.expires_at || Date.parse(row.expires_at) > Date.now());
    }
  } catch {
    // fall through to RevenueCat
  }
  const secret = Deno.env.get('REVENUECAT_SECRET_KEY');
  if (!secret) return false;
  try {
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      subscriber?: { entitlements?: Record<string, { expires_date?: string | null; grace_period_expires_date?: string | null }> };
    };
    const ent = data.subscriber?.entitlements?.[PRO_ENTITLEMENT];
    const until = ent ? (ent.grace_period_expires_date ?? ent.expires_date ?? null) : null;
    const pro = !!ent && (until === null || Date.parse(until) > Date.now());
    await restTable('pro_status', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ user_id: userId, is_pro: pro, expires_at: until, checked_at: new Date().toISOString() }),
    }).catch(() => {});
    return pro;
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const userId = callerId(req);
  if (!userId) return json({ error: 'not_signed_in' }, 401);
  return json({ pro: await isPro(userId) });
});
