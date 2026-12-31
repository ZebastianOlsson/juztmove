// Gemensam testrigg för AI-testerna: statisk server, mockad Supabase och mockad serverfunktion "ai".
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const USER = { id: '0b6c1f9e-1111-4222-8333-444455556666', email: 'testperson@example.com', role: 'authenticated' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer((q, s) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
  });
  return new Promise(r => srv.listen(0, () => r(srv)));
}
/* Svar på uppgiften pt: net.ptTyp ('logg', 'pass' eller 'mal') skickar hela texten vidare till den tolkningen, net.pt lägger till fält. */
const PT_SVAR = (net, U) => { const t = net.ptTyp, x = { andringar: [], logg: null, pass: null, mal: null, feedback: false, kan_inte: [] };
  if (t === 'logg') x.logg = { text: U.text, datum: net.ptDatum || U.datum }; else if (t) x[t] = U.text; return { body: { resultat: net.pt ? { ...x, ...net.pt } : x } } };
/* net.ai: svar från serverfunktionen – objekt eller funktion (uppgift, underlag) => {status, body, raw, abort}. */
function makeOpen(browser, url) {
  return async function open({ locale = 'sv-SE', scheme = 'light', login = true, settings = {}, log = [], lib = null, local = null, ai = null, halsa = null, kost = null, hash = '' } = {}) {
    const net = { halsa, halsaWrites: [], kost, kostWrites: [], lib, libWrites: [], ai, aiCalls: [], userCalls: [], bg: [], ev: [], writes: [], quota: 0, ptTyp: null, pt: null, ptCalls: [], texter: [], rest: [], fb: [], fbSvar: null, fbLista: [], utv: false, anv: null, anvBad: [] };
    const ctx = await browser.newContext({ locale, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme });
    await ctx.addInitScript(([sess, loc]) => {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1');
        if (sess) localStorage.setItem('rs-sb-session', JSON.stringify(sess));
        if (loc) localStorage.setItem('rs-state-v1', JSON.stringify(loc));
      }
    }, [login ? { access_token: 'eyJ.test.token', refresh_token: 'r1', expires_at: Math.floor(Date.now() / 1000) + 86400, user: USER } : null, local]);
    await ctx.route(/supabase\.co/, async r => {
      const q = r.request(), u = q.url(), m = q.method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      if (/\/functions\/v1\/ai/.test(u)) {
        const body = JSON.parse(q.postData() || '{}');
        if (body.uppgift === 'pt' && (net.ptTyp || net.pt)) { net.ptCalls.push(body); return r.fulfill({ headers: CORS, json: PT_SVAR(net, body.underlag).body }) }
        net.aiCalls.push({ body, auth: q.headers()['authorization'] || '' });
        { const c = net.aiCalls[net.aiCalls.length - 1], b = c.body || {}; if (b.uppgift === 'forklara' || (b.uppgift === 'bygg_pass' && b.underlag && !b.underlag.text)) net.bg.push(c); else net.userCalls.push(c) }
        const a = typeof net.ai === 'function' ? net.ai(body.uppgift, body.underlag) : net.ai;
        if (!a) return r.fulfill({ status: 500, headers: CORS, json: { fel: 'serverfel' } });
        if (a.abort) return r.abort('internetdisconnected');
        return r.fulfill({ status: a.status || 200, headers: CORS, contentType: 'application/json', body: a.raw != null ? a.raw : JSON.stringify(a.body) });
      }
      if (/\/functions\/v1\/feedback/.test(u)) { net.fb.push(JSON.parse(q.postData() || '{}')); const a = net.fbSvar || { status: 200, body: { ok: true } }; return a.abort ? r.abort('internetdisconnected') : r.fulfill({ status: a.status, headers: CORS, json: a.body }); }
      if (/\/rest\/v1\/(pt_texter|feedback|feedback_bild)\b/.test(u)) { net.rest.push(m + ' ' + u.replace(/^.*\/rest\/v1\//, ''));
        if (m === 'POST') net.texter.push(...JSON.parse(q.postData() || '[]')); if (m === 'DELETE' && /pt_texter/.test(u)) net.texter = [];
        if (m !== 'GET') return r.fulfill({ status: 204, headers: CORS, body: '' });
        return r.fulfill({ headers: CORS, json: /feedback_bild/.test(u) ? [{ data: '/9j/AAAA' }] : /pt_texter/.test(u) ? net.texter.map((x, i) => ({ id: 't' + i, text: x.text, skapad: new Date().toISOString() })) : net.fbLista }); }
      if (/rpc\/ar_utvecklare/.test(u)) return r.fulfill({ headers: CORS, json: net.utv });
      if (/rpc\/anvandning/.test(u)) { net.anvBad.push(JSON.parse(q.postData() || '{}')); return net.anv ? r.fulfill({ headers: CORS, json: net.anv }) : r.fulfill({ status: 400, headers: CORS, json: { message: 'inte behörig' } }); }
      if (/\/rest\/v1\/handelser/.test(u)) { net.ev.push({ headers: q.headers(), body: JSON.parse(q.postData() || '[]') }); return r.fulfill({ status: 201, headers: CORS, body: '' }); }
      if (/\/rest\/v1\/ai_anvandning/.test(u)) return r.fulfill({ headers: CORS, json: [{ antal: net.quota }] });
      if (/\/auth\/v1\/user/.test(u)) return r.fulfill({ headers: CORS, json: USER });
      if (/\/rest\/v1\/user_docs/.test(u)) {
        if (m === 'GET' && /doc=eq\.library/.test(u)) return r.fulfill({ headers: CORS, json: net.lib ? [{ body: { lib: net.lib } }] : [] });
        if (m === 'GET' && /doc=eq\.halsa/.test(u)) return r.fulfill({ headers: CORS, json: net.halsa ? [{ body: net.halsa }] : [] });
        if (m === 'DELETE' && /doc=eq\.halsa/.test(u)) { net.halsa = null; return r.fulfill({ status: 204, headers: CORS, body: '' }); }
        if (m === 'POST') { try { const rows = JSON.parse(q.postData() || '[]'); (Array.isArray(rows) ? rows : [rows]).forEach(x => { if (x && x.doc === 'settings') net.settings = x.body.settings; if (x && x.doc === 'library') { net.lib = x.body.lib; net.libWrites.push(x.body.lib) } if (x && x.doc === 'halsa') { net.halsa = x.body; net.halsaWrites.push(x.body) } if (x && x.doc === 'kost') { net.kost = x.body; net.kostWrites.push(x.body) } }) } catch (e) {} }
        if (m === 'GET') return r.fulfill({ headers: CORS, json: login ? [{ doc: 'settings', body: { settings: net.settings || settings } }, ...(log.length ? [{ doc: 'log-' + log[0].date.slice(0, 7), body: { log } }] : []), ...(net.lib ? [{ doc: 'library', body: { lib: net.lib } }] : []), ...(net.halsa ? [{ doc: 'halsa', body: net.halsa }] : []), ...(net.kost ? [{ doc: 'kost', body: net.kost }] : [])] : [] });
        net.writes.push(q.postData() || ''); return r.fulfill({ status: 201, headers: CORS, json: [] });
      }
      return r.fulfill({ headers: CORS, json: [] });
    });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', c => { if (c.type() === 'error' && !/Failed to load resource|net::ERR/.test(c.text())) errs.push('console: ' + c.text()) });
    await page.goto(url + hash); await page.waitForTimeout(700);
    return { ctx, page, net, errs };
  };
}
/* Öppnar PT-sidan (med samtycke), skriver texten och ber om förslag. */
const ptOppna = () => { S.settings.pt = S.settings.pt || { on: true, consentAt: 1 }; ptV = null; closeSheet(); go('pt') };
async function ptSkriv(page, text) { await page.evaluate(ptOppna); await page.fill('#ptTxt', text); await page.click('[data-ptfraga]') }
module.exports = { ptOppna, ptSkriv, PT_SVAR, serve, makeOpen, USER, CORS, ROOT };
