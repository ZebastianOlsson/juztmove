/* Serverfunktionen "ai" (Supabase Edge Function, Deno).
   Tar emot { uppgift, underlag, sprak? } från inloggade användare, kör en uppgift ur den fasta listan i uppgifter.ts
   mot AI-tjänsten och returnerar ett validerat JSON-svar.

   Hemligheter / miljövariabler (Supabase → Edge Functions → Secrets):
     ANTHROPIC_API_KEY  nyckeln till AI-tjänsten (krävs, ligger aldrig i klienten eller repot)
     AI_MODELL          modellnamn (krävs): den minsta modellen som klarar uppgiften
     AI_BILDMODELL      valfritt: modell för bilduppgifter (Läs in ett pass från en bild), förval AI_MODELL.
                        Behövs bara om AI_MODELL inte kan läsa bilder.
     AI_AGENTMODELL     valfritt: modell för PT:n som agent (uppgiften pt_agent), förval AI_MODELL
     AI_AGENTEFFORT     valfritt: low, medium eller high för samma uppgift, förval medium
     AI_KVOT            anrop per användare och vecka, förval 40
     AI_MAX_UNDERLAG    högsta antal tecken i underlaget, förval 4000
     AI_TIMEOUT_MS      tidsgräns för anropet till AI-tjänsten, förval 20000 (bilduppgifter minst 45000)
     AI_ORIGINS         valfritt: fler tillåtna adresser, kommaseparerade
   SUPABASE_URL, SUPABASE_ANON_KEY och SUPABASE_SERVICE_ROLE_KEY finns automatiskt i Supabase.

   Loggar aldrig underlagets innehåll. Bilder sparas eller loggas aldrig – de skickas bara vidare till AI-tjänsten. Skickar aldrig e-post, namn eller användar-id till AI-tjänsten. */
import Anthropic from 'npm:@anthropic-ai/sdk@1.18.0';
import { UPPGIFTER, arUppgift, tillatOrigin, veckaFor, innehall, arSprak, systemFor,
  AGENT_SYSTEM, AGENT_ENGELSKA, AGENT_VERKTYG, AGENT_STEG, valideraAgent, agentOgiltiga, nyttKvitto, lasKvitto } from './uppgifter.ts';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const MODELL = env('AI_MODELL').trim();
const BILDMODELL = env('AI_BILDMODELL').trim() || MODELL;
const AGENTMODELL = env('AI_AGENTMODELL').trim() || MODELL;
const AGENTEFFORT = (['low', 'medium', 'high'] as const).find(x => x === env('AI_AGENTEFFORT').trim()) ?? 'medium';
const KVOT = Math.max(1, parseInt(env('AI_KVOT', '40'), 10) || 40);
const MAX_UNDERLAG = Math.max(500, parseInt(env('AI_MAX_UNDERLAG', '4000'), 10) || 4000);
const TIMEOUT_MS = Math.max(3000, parseInt(env('AI_TIMEOUT_MS', '20000'), 10) || 20000);
const EXTRA_ORIGINS = env('AI_ORIGINS').split(',').map(s => s.trim()).filter(Boolean);
const SB_URL = env('SUPABASE_URL');
/* Största tillåtna anrop: den största uppgiftens gräns plus marginal för JSON-ramen. */
const MAX_RAW = Math.max(MAX_UNDERLAG, ...Object.values(UPPGIFTER).map(x => x.maxTecken)) + 1000;

function nyckelFranLista(namn: string): string {
  try { const o = JSON.parse(env(namn, '{}')); return o.default || Object.values(o)[0] || ''; } catch { return ''; }
}
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY') || nyckelFranLista('SUPABASE_SECRET_KEYS');
const ANON_KEY = env('SUPABASE_ANON_KEY') || nyckelFranLista('SUPABASE_PUBLISHABLE_KEYS') || SERVICE_KEY;

const ai = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 });

function cors(origin: string | null): Record<string, string> {
  const h: Record<string, string> = { 'Vary': 'Origin' };
  if (origin && tillatOrigin(origin, EXTRA_ORIGINS)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
function svar(status: number, body: unknown, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json; charset=utf-8' } });
}
const felSvar = (status: number, fel: string, origin: string | null, extra: Record<string, unknown> = {}) => svar(status, { fel, ...extra }, origin);

/* Nycklar för Supabase: en äldre JWT-nyckel skickas även som Authorization, de nyare bara som apikey. */
function sbHeaders(key: string, bearer?: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (bearer) h.Authorization = 'Bearer ' + bearer;
  else if (key.startsWith('eyJ')) h.Authorization = 'Bearer ' + key;
  return h;
}

/* Inloggad användare (inte anonym). Returnerar användarens id eller null. */
async function inloggad(req: Request): Promise<string | null> {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer\s+(\S+)$/i);
  if (!m || !m[1].startsWith('eyJ')) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: sbHeaders(ANON_KEY, m[1]) });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || typeof u.id !== 'string' || u.is_anonymous === true || u.role !== 'authenticated') return null;
    return u.id;
  } catch { return null; }
}

async function rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: sbHeaders(SERVICE_KEY), body: JSON.stringify(args) });
  if (!r.ok) throw new Error('rpc ' + fn + ' ' + r.status);
  return await r.json();
}
/* Tar ett anrop ur veckans kvot. Returnerar antal använda, eller null om kvoten är slut. */
/* En uppgift kan kosta mer än ett anrop (bilder). Räcker inte kvoten lämnas det redan tagna tillbaka. */
let KOSTNAD = 1;
async function taKvot(uid: string, vecka: string, kostnad = 1): Promise<number | null> {
  KOSTNAD = kostnad;
  let n: unknown = null;
  for (let i = 0; i < kostnad; i++) {
    n = await rpc('ai_ta_kvot', { p_user: uid, p_vecka: vecka, p_max: KVOT });
    if (typeof n !== 'number') { for (let j = 0; j < i; j++) await aterbetala1(uid, vecka); return null; }
  }
  return typeof n === 'number' ? n : null;
}
async function aterbetala1(uid: string, vecka: string) {
  try { await rpc('ai_aterbetala', { p_user: uid, p_vecka: vecka }); } catch (e) { console.error('ai: återbetalning misslyckades', (e as Error).message); }
}
async function aterbetala(uid: string, vecka: string) { for (let i = 0; i < KOSTNAD; i++) await aterbetala1(uid, vecka); }

/* Ett steg av PT:n som agent. Första steget tar ett anrop ur kvoten, resten av samma önskemål ingår.
   Appen skickar hela samtalet varje gång, och inget av det sparas eller loggas här. */
async function agentSteg(uid: string, underlag: unknown, sprak: unknown, origin: string | null): Promise<Response> {
  const u = valideraAgent(underlag);
  if (!u.ok) return felSvar(u.fel === 'for_stort' ? 413 : 400, u.fel, origin);
  const M = u.v.messages, vecka = veckaFor(new Date());
  let steg = 0, kvot: { anvant: number; max: number } | undefined;
  if (u.v.kvitto !== null) {
    const s = await lasKvitto(SERVICE_KEY, uid, u.v.kvitto, M);
    if (s === null) return felSvar(400, 'ogiltigt_underlag', origin);
    steg = s;
  } else {
    let anvant: number | null;
    try { anvant = await taKvot(uid, vecka, 1); } catch (e) { console.error('ai: kvoten kunde inte läsas', (e as Error).message); return felSvar(503, 'serverfel', origin); }
    if (anvant === null) return felSvar(429, 'kvot_slut', origin, { kvot: { anvant: KVOT, max: KVOT } });
    kvot = { anvant, max: KVOT };
  }
  const tillbaka = async () => { if (!steg) await aterbetala1(uid, vecka); };
  let msg: Anthropic.Message;
  try {
    msg = await ai.messages.create({
      model: AGENTMODELL,
      max_tokens: 4000,
      cache_control: { type: 'ephemeral' },
      system: [{ type: 'text', text: AGENT_SYSTEM + (sprak === 'en' ? AGENT_ENGELSKA : ''), cache_control: { type: 'ephemeral' } }],
      tools: AGENT_VERKTYG,
      /* Sista steget måste bli ett svar till användaren. */
      ...(steg >= AGENT_STEG - 1 ? { tool_choice: { type: 'none' as const } } : {}),
      output_config: { effort: AGENTEFFORT },
      messages: M as Anthropic.MessageParam[],
    }, { timeout: Math.max(TIMEOUT_MS, 45000), maxRetries: 1 });
  } catch (e) {
    await tillbaka();
    if (e instanceof Anthropic.APIConnectionTimeoutError) { console.error('ai: tidsgräns'); return felSvar(504, 'tidsgrans', origin); }
    console.error('ai: agenten fick fel', e instanceof Anthropic.APIError ? e.status ?? 'utan status' : (e as Error).name);
    return felSvar(502, 'serverfel', origin);
  }
  if (msg.stop_reason === 'refusal') { await tillbaka(); return felSvar(422, 'otolkbart', origin); }
  const vidare = msg.stop_reason === 'tool_use' && steg < AGENT_STEG - 1;
  if (!vidare && msg.stop_reason !== 'end_turn') { await tillbaka(); console.error('ai: agenten slutade med', msg.stop_reason); return felSvar(502, 'serverfel', origin); }
  const content = JSON.parse(JSON.stringify(msg.content));
  const kvitto = vidare ? await nyttKvitto(SERVICE_KEY, uid, steg + 1, [...M, { role: 'assistant', content }]) : null;
  return svar(200, { resultat: { content, kvitto, ogiltiga: agentOgiltiga(content) }, ...(kvot ? { kvot } : {}) }, origin);
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (origin && !tillatOrigin(origin, EXTRA_ORIGINS)) return new Response('Förbjuden adress', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return felSvar(405, 'fel_metod', origin);

  const uid = await inloggad(req);
  if (!uid) return felSvar(401, 'ej_inloggad', origin);

  const raw = await req.text();
  if (raw.length > MAX_RAW) return felSvar(413, 'for_stort', origin);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return felSvar(400, 'ogiltigt_underlag', origin); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return felSvar(400, 'ogiltigt_underlag', origin);
  const { uppgift, underlag, sprak } = body as Record<string, unknown>;
  if (Object.keys(body as object).some(k => k !== 'uppgift' && k !== 'underlag' && k !== 'sprak') || !arSprak(sprak)) return felSvar(400, 'ogiltigt_underlag', origin);
  if (!arUppgift(uppgift) && uppgift !== 'pt_agent') return felSvar(400, 'okand_uppgift', origin);
  if (!MODELL) { console.error('ai: AI_MODELL saknas'); return felSvar(503, 'serverfel', origin); }
  if (uppgift === 'pt_agent') return await agentSteg(uid, underlag, sprak, origin);
  const U = UPPGIFTER[uppgift];
  const u = U.underlag(underlag, uppgift === 'tolka_logg' ? MAX_UNDERLAG : U.maxTecken);
  if (!u.ok) return felSvar(u.fel === 'for_stort' ? 413 : 400, u.fel, origin);

  const vecka = veckaFor(new Date());
  let anvant: number | null;
  try { anvant = await taKvot(uid, vecka, U.kostnad); } catch (e) { console.error('ai: kvoten kunde inte läsas', (e as Error).message); return felSvar(503, 'serverfel', origin); }
  if (anvant === null) return felSvar(429, 'kvot_slut', origin, { kvot: { anvant: KVOT, max: KVOT } });
  const kvot = { anvant, max: KVOT };

  let msg: Anthropic.Message;
  try {
    msg = await ai.messages.create({
      model: U.bild ? BILDMODELL : MODELL,
      max_tokens: U.maxTokens,
      system: systemFor(U.system, sprak),
      output_config: { effort: 'low', format: { type: 'json_schema', schema: U.schema } },
      messages: [{ role: 'user', content: innehall(uppgift, u.v) }],
    }, { timeout: Math.max(TIMEOUT_MS, U.tid ?? (U.bild ? 45000 : 0)), maxRetries: U.tid ? 0 : 1 });
  } catch (e) {
    await aterbetala(uid, vecka);
    if (e instanceof Anthropic.APIConnectionTimeoutError) { console.error('ai: tidsgräns'); return felSvar(504, 'tidsgrans', origin); }
    if (e instanceof Anthropic.RateLimitError) { console.error('ai: AI-tjänsten begränsar anrop (429)'); return felSvar(503, 'serverfel', origin); }
    if (e instanceof Anthropic.APIError) { console.error('ai: AI-tjänsten svarade', e.status ?? 'utan status'); return felSvar(502, 'serverfel', origin); }
    console.error('ai: anropet misslyckades', (e as Error).name);
    return felSvar(502, 'serverfel', origin);
  }

  if (msg.stop_reason === 'refusal') { await aterbetala(uid, vecka); return felSvar(422, 'otolkbart', origin, { kvot: { ...kvot, anvant: kvot.anvant - U.kostnad } }); }
  if (msg.stop_reason === 'max_tokens') { await aterbetala(uid, vecka); console.error('ai: svaret blev för långt'); return felSvar(502, 'serverfel', origin); }
  const text = msg.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text ?? '';
  let data: unknown;
  try { data = JSON.parse(text); } catch { await aterbetala(uid, vecka); console.error('ai: svaret var inte JSON'); return felSvar(502, 'ogiltigt_svar', origin); }
  const v = U.svar(data, u.v);
  if (!v.ok) { await aterbetala(uid, vecka); console.error('ai: svaret följde inte schemat'); return felSvar(502, 'ogiltigt_svar', origin); }
  return svar(200, { resultat: v.v, kvot }, origin);
});
