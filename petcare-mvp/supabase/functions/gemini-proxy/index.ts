// Supabase Edge Function: forwards Petvia AI requests to Gemini so the API key stays on the server.
//
// Deploy:
//   Add the GEMINI_API_KEY secret (Supabase dashboard → Edge Functions → Secrets)
//   supabase functions deploy gemini-proxy
//
// JWT verification is on (the default), so only signed-in app users (anonymous sign-in counts)
// can call it. Requests carry only `parts`; the model and settings are fixed here.
//
// Allowance (see supabase/ai_quota.sql): free users get 3 requests a month, Pro users 200 a month
// and 30 a day. Reading documents (any image or PDF part) is Pro only. Whether someone is Pro comes
// from RevenueCat, asked with the REVENUECAT_SECRET_KEY secret and remembered for 15 minutes (a
// "not Pro" answer for one minute).
// Without that secret everyone counts as free, so cost can't run away.

// gemini-3.5-flash-lite: Google's current low-cost model for new projects (text, images and PDFs
// in, text out). Gemini 2.5 is limited to accounts that already used it. Set the GEMINI_MODEL
// secret to switch models without redeploying.
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const endpointFor = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

// The app's prompts ask for JSON; this keeps the reply to the JSON alone. (Gemini 3 ignores
// temperature, so none is sent.)
const SYSTEM_INSTRUCTION =
  'Reply with valid JSON only, exactly in the shape the request describes. No prose, no Markdown code fences.';
const PRO_ENTITLEMENT = 'pro';
const PRO_CACHE_MS = 15 * 60 * 1000;
// A "not Pro" answer is kept briefly, so someone who just bought Pro gets it within a minute.
const FREE_CACHE_MS = 60 * 1000;
const MAX_BODY_BYTES = 8 * 1024 * 1024; // vaccine-card photos are sent as base64
const MAX_PARTS = 8;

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

type Part = { text?: unknown; inline_data?: { mime_type?: unknown; data?: unknown } };

function isValidPart(part: Part): boolean {
  if (typeof part !== 'object' || part === null) return false;
  if (typeof part.text === 'string') return part.text.length <= 20000;
  const inline = part.inline_data;
  return (
    !!inline &&
    typeof inline.mime_type === 'string' &&
    /^image\/(jpeg|png|webp|heic)$|^application\/pdf$/.test(inline.mime_type) &&
    typeof inline.data === 'string'
  );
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

/** Calls a database function as the service role (the only role allowed to change counters). */
async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('no service role');
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`rpc ${name} ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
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

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'not_configured' }, 503);

  const length = Number(req.headers.get('content-length') ?? '0');
  if (length > MAX_BODY_BYTES) return json({ error: 'too_large' }, 413);

  let parts: Part[];
  try {
    const body = (await req.json()) as { parts?: Part[] };
    parts = Array.isArray(body.parts) ? body.parts : [];
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  if (parts.length === 0 || parts.length > MAX_PARTS || !parts.every(isValidPart)) {
    return json({ error: 'bad_parts' }, 400);
  }

  const userId = callerId(req);
  if (!userId) return json({ error: 'not_signed_in' }, 401);
  const pro = await isPro(userId);
  const readsDocument = parts.some((p) => !!p.inline_data);
  // Document reading is off unless the DOCUMENT_AI secret is "on" (turn it on with the paid tier:
  // on the free tier Google may use what is sent, and documents can show the owner's details).
  if (readsDocument && (Deno.env.get('DOCUMENT_AI') ?? '').trim().toLowerCase() !== 'on') {
    return json({ error: 'document_ai_off' }, 403);
  }
  if (readsDocument && !pro) return json({ error: 'pro_required' }, 403);

  let quota: { ok?: boolean; reason?: string; used?: number; limit?: number };
  try {
    quota = (await rpc('consume_ai', { p_user: userId, p_pro: pro })) as typeof quota;
  } catch {
    return json({ error: 'quota_unavailable' }, 503);
  }
  if (!quota?.ok) {
    return json({ error: 'quota', reason: quota?.reason, used: quota?.used, limit: quota?.limit, pro }, 429);
  }
  const refund = () => rpc('refund_ai', { p_user: userId, p_pro: pro }).catch(() => {});

  const model = (Deno.env.get('GEMINI_MODEL') ?? '').trim() || DEFAULT_MODEL;
  let upstream: Response;
  try {
    upstream = await fetch(endpointFor(model), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts }],
      }),
    });
  } catch {
    await refund();
    return json({ error: 'upstream_unreachable' }, 502);
  }
  if (!upstream.ok) {
    // Logged for the function's logs only; the app just sees a short error code.
    console.error('gemini upstream', upstream.status, (await upstream.text()).slice(0, 500));
    await refund();
    return json({ error: 'upstream_error', status: upstream.status }, 502);
  }

  const data = (await upstream.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
  };
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();
  if (!text) {
    await refund();
    return json({ error: 'empty_response' }, 502);
  }
  return json({ text, used: quota.used, limit: quota.limit, pro });
});
