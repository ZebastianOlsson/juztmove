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
/* net.ai: svar från serverfunktionen – objekt eller funktion (uppgift, underlag) => {status, body, raw, abort}. */
function makeOpen(browser, url) {
  return async function open({ locale = 'sv-SE', scheme = 'light', login = true, settings = {}, log = [], lib = null, local = null, ai = null, halsa = null, kost = null, hash = '' } = {}) {
    const net = { halsa, halsaWrites: [], kost, kostWrites: [], lib, libWrites: [], ai, aiCalls: [], userCalls: [], bg: [], ev: [], writes: [], quota: 0 };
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
        net.aiCalls.push({ body, auth: q.headers()['authorization'] || '' });
        { const c = net.aiCalls[net.aiCalls.length - 1], b = c.body || {}; if (b.uppgift === 'forklara' || (b.uppgift === 'bygg_pass' && b.underlag && !b.underlag.text)) net.bg.push(c); else net.userCalls.push(c) }
        const a = typeof net.ai === 'function' ? net.ai(body.uppgift, body.underlag) : net.ai;
        if (!a) return r.fulfill({ status: 500, headers: CORS, json: { fel: 'serverfel' } });
        if (a.abort) return r.abort('internetdisconnected');
        return r.fulfill({ status: a.status || 200, headers: CORS, contentType: 'application/json', body: a.raw != null ? a.raw : JSON.stringify(a.body) });
      }
      if (/\/rest\/v1\/handelser/.test(u)) { net.ev.push({ headers: q.headers(), body: JSON.parse(q.postData() || '[]') }); return r.fulfill({ status: 201, headers: CORS, body: '' }); }
      if (/\/rest\/v1\/ai_anvandning/.test(u)) return r.fulfill({ headers: CORS, json: [{ antal: net.quota }] });
      if (/\/auth\/v1\/user/.test(u)) return r.fulfill({ headers: CORS, json: USER });
      if (/\/rest\/v1\/user_docs/.test(u)) {
        if (m === 'GET' && /doc=eq\.library/.test(u)) return r.fulfill({ headers: CORS, json: net.lib ? [{ body: { lib: net.lib } }] : [] });
        if (m === 'GET' && /doc=eq\.halsa/.test(u)) return r.fulfill({ headers: CORS, json: net.halsa ? [{ body: net.halsa }] : [] });
        if (m === 'DELETE' && /doc=eq\.halsa/.test(u)) { net.halsa = null; return r.fulfill({ status: 204, headers: CORS, body: '' }); }
        if (m === 'POST') { try { const rows = JSON.parse(q.postData() || '[]'); (Array.isArray(rows) ? rows : [rows]).forEach(x => { if (x && x.doc === 'library') { net.lib = x.body.lib; net.libWrites.push(x.body.lib) } if (x && x.doc === 'halsa') { net.halsa = x.body; net.halsaWrites.push(x.body) } if (x && x.doc === 'kost') { net.kost = x.body; net.kostWrites.push(x.body) } }) } catch (e) {} }
        if (m === 'GET') return r.fulfill({ headers: CORS, json: login ? [{ doc: 'settings', body: { settings } }, ...(log.length ? [{ doc: 'log-' + log[0].date.slice(0, 7), body: { log } }] : []), ...(net.lib ? [{ doc: 'library', body: { lib: net.lib } }] : []), ...(net.halsa ? [{ doc: 'halsa', body: net.halsa }] : []), ...(net.kost ? [{ doc: 'kost', body: net.kost }] : [])] : [] });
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
module.exports = { serve, makeOpen, USER, CORS, ROOT };
