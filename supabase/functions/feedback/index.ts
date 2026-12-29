/* Serverfunktionen "feedback" (Supabase Edge Function, Deno).
   Tar emot { typ, text, version, enhet, bilder } från inloggade användare, sparar med användarens egna rättigheter
   (skicka_feedback i supabase/pt.sql) och mejlar en kort notis till den som utvecklar appen.

   Hemligheter (Supabase → Edge Functions → Secrets):
     RESEND_API_KEY   nyckeln till mejltjänsten
     FEEDBACK_MEJL    adressen notisen går till
   Saknas de, eller misslyckas mejlet, är feedbacken ändå sparad. Loggar aldrig innehållet eller adressen. */
import { valideraFeedback, tillatOrigin, mejl, MAX_RAW } from './regler.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
function nyckelFranLista(namn: string): string {
  try { const o = JSON.parse(env(namn) || '{}'); return o.default || Object.values(o)[0] || ''; } catch { return ''; }
}
const SB_URL = env('SUPABASE_URL');
const ANON_KEY = env('SUPABASE_ANON_KEY') || nyckelFranLista('SUPABASE_PUBLISHABLE_KEYS');

function cors(origin: string | null): Record<string, string> {
  const h: Record<string, string> = { 'Vary': 'Origin' };
  if (origin && tillatOrigin(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

async function notis(typ: 'fel' | 'ide') {
  const nyckel = env('RESEND_API_KEY').trim(), till = env('FEEDBACK_MEJL').trim();
  if (!nyckel || !till) { console.error('feedback: mejlet är inte inställt'); return; }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + nyckel, 'Content-Type': 'application/json' },
      body: JSON.stringify(mejl(typ, till)), signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error('feedback: mejltjänsten svarade', r.status);
  } catch (e) { console.error('feedback: mejlet gick inte iväg', (e as Error).name); }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (origin && !tillatOrigin(origin)) return new Response('Förbjuden adress', { status: 403 });
  const svar = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json; charset=utf-8' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return svar(405, { fel: 'fel_metod' });

  const auth = (req.headers.get('Authorization') || '').match(/^Bearer\s+(eyJ\S+)$/i);
  if (!auth) return svar(401, { fel: 'ej_inloggad' });
  const H = { apikey: ANON_KEY, Authorization: 'Bearer ' + auth[1], 'Content-Type': 'application/json' };
  try {
    const u = await fetch(`${SB_URL}/auth/v1/user`, { headers: H });
    const j = u.ok ? await u.json() : null;
    if (!j || typeof j.id !== 'string' || j.is_anonymous === true || j.role !== 'authenticated') return svar(401, { fel: 'ej_inloggad' });
  } catch { return svar(503, { fel: 'serverfel' }); }

  const raw = await req.text();
  if (raw.length > MAX_RAW) return svar(413, { fel: 'for_stort' });
  let body: unknown = null;
  try { body = JSON.parse(raw); } catch { /* underkänns nedan */ }
  const f = valideraFeedback(body);
  if (!f) return svar(400, { fel: 'ogiltigt' });

  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/skicka_feedback`, {
      method: 'POST', headers: H,
      body: JSON.stringify({ p_typ: f.typ, p_text: f.text, p_version: f.version, p_enhet: f.enhet, p_bilder: f.bilder }),
    });
    if (!r.ok) { console.error('feedback: kunde inte sparas', r.status); return svar(502, { fel: 'serverfel' }); }
    if (await r.json() === null) return svar(429, { fel: 'for_manga' });
  } catch (e) { console.error('feedback: kunde inte sparas', (e as Error).name); return svar(502, { fel: 'serverfel' }); }

  await notis(f.typ);
  return svar(200, { ok: true });
});
