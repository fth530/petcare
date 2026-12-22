// Supabase Edge Function: forwards PetCare AI requests to Gemini so the API key stays on the server.
//
// Deploy:
//   supabase secrets set GEMINI_API_KEY=your-key
//   supabase functions deploy gemini-proxy
//
// JWT verification is on (the default), so only signed-in app users (anonymous sign-in counts)
// can call it. Requests carry only `parts`; the model and settings are fixed here.

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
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

  const upstream = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
    }),
  });
  if (!upstream.ok) return json({ error: 'upstream_error', status: upstream.status }, 502);

  const data = (await upstream.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: 'empty_response' }, 502);
  return json({ text });
});
